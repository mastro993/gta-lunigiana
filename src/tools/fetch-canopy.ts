// The pinned canopy the fetches write (`canopy.ts`, ADR 0004): for each of the part's tiles,
// the pixels of its square within the region's bounds that its file lacks (NO_CANOPY), each the
// highest of its four 1 m cells' height over the ground from the first step of the chain that
// measures it (`canopy-sources.ts`). Cesena's (`fetch-rer`) is CHMv2 alone. Lunigiana's (`fetch-rt
// <part>`) is Regione Toscana's 2021 surface model, then its LiDAR sheets of
// 2010–12 the manifest lists under `canopyLidar`, then CHMv2; a pit or anything under MIN_CANOPY is
// 0. Until `pick-canopy` has written `canopyLidar`, the chain stops after the 2021 surface model, and
// a pixel it leaves stays NO_CANOPY, which the build fills from the flat canopy. A pixel a file
// holds stays as it is, so a part's fetch never moves another part's trees, and a second run
// writes nothing.
import { deflateSync, inflateSync } from "node:zlib"

import { TILE } from "../sim/map/kinds.ts"
import type { CanopyStep } from "./canopy-sources.ts"
import { NO_CANOPY, PIXEL, SIDE, canopyPath, readCanopy, steps } from "./canopy.ts"
import { tileCut } from "./dtm-tiles.ts"
import { lockedSource, writeRaw } from "./raw-lock.ts"
import { type Rect, type Region, tilesOf } from "./region.ts"

/**
 * The least height over the terrain that is canopy, m: under it a pixel holds 0. It is the lowest tree's,
 * an olive's (`OLIVE_MIN` in trees.ts): what stands lower carries none, and the zeros pack smaller.
 * Lunigiana's pinned files, older than this bound, hold heights from 1 m.
 */
const MIN_CANOPY = 1.5
/** Each pixel's four 1 m cells, by their centres off the pixel's, m. */
const QUARTERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
] as const

/** A tile and its square cut to the region's bounds: the pixels a part's fetch fills. */
interface CanopyTile {
  readonly i: number
  readonly j: number
  readonly rect: Rect
}

/** The tiles `rects` meet, each with its square cut to `bounds`; none for a tile wholly past them. */
export const canopyTiles = (
  rects: ReadonlyArray<Rect>,
  bounds: Region["bounds"],
): Array<CanopyTile> =>
  tilesOf(rects).flatMap(({ i, j }) => {
    const rect = tileCut(i, j, bounds)
    return rect === undefined ? [] : [{ i, j, rect }]
  })

/** The pixels of `rect` (local metres, within tile (i, j)'s square) as [c0, r0, c1, r1], the ends excluded. */
const span = (i: number, j: number, rect: Rect) => {
  const x0 = TILE * i,
    y0 = TILE * j
  return [
    Math.floor((rect[0] - x0) / PIXEL),
    Math.floor((rect[1] - y0) / PIXEL),
    Math.ceil((rect[2] - x0) / PIXEL),
    Math.ceil((rect[3] - y0) / PIXEL),
  ] as const
}

/** The pixels of `rect` that `held` (tile (i, j)'s file's pixels, none when it has no file) lacks: 1 each, 0 elsewhere. */
export const lackingPixels = (
  i: number,
  j: number,
  rect: Rect,
  held: Uint8Array | undefined,
): Uint8Array => {
  const out = new Uint8Array(SIDE * SIDE),
    [c0, r0, c1, r1] = span(i, j, rect)
  for (let r = r0; r < r1; r++)
    for (let c = c0; c < c1; c++)
      if (held === undefined || held[r * SIDE + c] === NO_CANOPY) out[r * SIDE + c] = 1
  return out
}

/**
 * Tile (i, j)'s canopy: `held` (its file's pixels, none when it has no file) with each pixel of
 * `rect` (local metres, within the tile's square) it lacks filled as the highest `height` (m over
 * the ground at a local point, NaN where there is none) of its four 1 m cells, 0 under MIN_CANOPY;
 * a pixel where no quarter has one stays NO_CANOPY. Returns the pixels and how many it filled.
 */
export const tileCanopy = (
  i: number,
  j: number,
  rect: Rect,
  held: Uint8Array | undefined,
  height: (x: number, y: number) => number,
): { readonly cells: Uint8Array; readonly added: number } => {
  const cells = held === undefined ? new Uint8Array(SIDE * SIDE).fill(NO_CANOPY) : held.slice()
  const x0 = TILE * i,
    y0 = TILE * j,
    [c0, r0, c1, r1] = span(i, j, rect)
  let added = 0
  for (let r = r0; r < r1; r++)
    for (let c = c0; c < c1; c++) {
      const k = r * SIDE + c
      if (cells[k] !== NO_CANOPY) continue
      const x = x0 + PIXEL * c + PIXEL / 2,
        y = y0 + PIXEL * r + PIXEL / 2
      let top = Number.NaN
      for (const [dx, dy] of QUARTERS) {
        const h = height(x + dx, y + dy)
        if (Number.isNaN(top) || h > top) top = h
      }
      if (Number.isNaN(top)) continue
      cells[k] = top < MIN_CANOPY ? 0 : steps(top)
      added++
    }
  return { cells, added }
}

/** The lock's source for a file no step of the chain added a pixel to. */
const NO_SOURCE = "none: no step of the canopy's chain measured the tile's square"

/**
 * Writes the canopy of each of `tiles` into its file in `out` through `chain`, each step filling
 * the pixels the steps before it left: a tile this fetch adds no pixel to keeps its file, and its
 * source in the lock, as they are; a file that held pixels keeps its source (`lockedSource`), each
 * step's following it, and one no step had reached takes the first step's in place of NO_SOURCE.
 * A step reads a tile only when the tile lacks a pixel (`lackingPixels`). Returns how many tiles
 * still lack one.
 */
export const fetchCanopy = async (
  tiles: ReadonlyArray<CanopyTile>,
  chain: ReadonlyArray<CanopyStep>,
  out: string,
): Promise<number> => {
  const lacks = (i: number, j: number, rect: Rect, held: Uint8Array | undefined) =>
    lackingPixels(i, j, rect, held).includes(1)
  const lacking = tiles.filter(({ i, j, rect }) => lacks(i, j, rect, readCanopy(out, i, j)))
  console.log(`canopy: ${lacking.length} of ${tiles.length} tiles lack pixels`)
  let left = 0
  for (const { i, j, rect } of lacking) {
    const file = canopyPath(out, i, j),
      held = readCanopy(out, i, j),
      known = held === undefined ? undefined : lockedSource(file)
    let cells = held,
      added = 0,
      source = known === NO_SOURCE ? undefined : known
    for (const step of chain) {
      if (!lacks(i, j, rect, cells)) break
      const read = await step.read(i, j, rect)
      const next = tileCanopy(i, j, rect, cells, read.height)
      cells = next.cells
      added += next.added
      if (next.added === 0) continue
      console.log(`canopy ${i}_${j}: ${next.added} pixels from ${step.name}`)
      const text = `${read.source}, under ${MIN_CANOPY} m none`
      source =
        source === undefined
          ? text
          : `${source}; then, for the ${next.added} pixels it lacked: ${text}`
    }
    if (lacks(i, j, rect, cells)) left++
    if (added === 0 && held !== undefined) continue
    // With no step adding a pixel, the tile still gets its file: the reader takes a fetched tile
    // with none for one never fetched.
    const bytes = cells ?? new Uint8Array(SIDE * SIDE).fill(NO_CANOPY)
    writeRaw(
      file,
      Buffer.from(bytes.buffer, bytes.byteOffset, bytes.length),
      source ?? NO_SOURCE,
      (b) => deflateSync(b, { level: 9 }),
      inflateSync,
    )
  }
  return left
}
