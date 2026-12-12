// The pinned canopy `fetch-rt <part>` writes (`canopy.ts`, ADR 0004): for each of the part's tiles,
// the pixels of its square within the region's bounds that its file lacks (NO_CANOPY), each the
// highest of its four 1 m cells of Regione Toscana's 2021 surface model (DSM_autocorrelazione_2021,
// CC BY 4.0: the elements its manifest lists under `canopy`, which `pick-lidar` writes) less the
// terrain the tile's file holds there (data/raw/rt/dtm, `dtm-tiles.ts`); a pit or anything under
// MIN_CANOPY is 0. A pixel no element covers, or whose terrain the tile does not hold, stays
// NO_CANOPY, which the build fills from the flat canopy. A pixel a file holds stays as it is, so a
// part's fetch never moves another part's trees, and a second run writes nothing. A quarter's place
// in the surface model's EPSG:7791 and the terrain's EPSG:3003 comes from exact transforms of local
// metres on a lattice every PROJ_STEP m, bilinear between, as `dtm.ts` places the map's points.
import { closeSync, openSync, readFileSync, readSync } from "node:fs"
import { join, relative } from "node:path"
import { deflateSync, inflateSync } from "node:zlib"

import { TILE } from "../sim/map/kinds.ts"
import { NO_CANOPY, PIXEL, SIDE, canopyPath, readCanopy, steps } from "./canopy.ts"
import { dsm2021Url } from "./cartoteca.ts"
import { latLonToGaussBoaga, latLonToUtm32 } from "./crs.ts"
import { ascHeader } from "./dtm-mosaic.ts"
import { CELL, type DtmTile, readTile, tilePath } from "./dtm-tiles.ts"
import { NONE } from "./fill-chain.ts"
import { fromLocal } from "./geometry.ts"
import { pool } from "./net.ts"
import { lockedSource, writeRaw } from "./raw-lock.ts"
import type { Rect } from "./region.ts"
import { fetchZip, mustFind } from "./rt-cache.ts"
import { type Raster, ascWindow } from "./terrain-sources.ts"

const ROOT = join(import.meta.dirname, "../..")
/** The least height over the terrain that is canopy, m: under it a pixel holds 0. */
const MIN_CANOPY = 1
/** Each pixel's four 1 m cells, by their centres off the pixel's, m. */
const QUARTERS = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [-0.5, 0.5],
  [0.5, 0.5],
] as const
/** Lattice step of the local → EPSG:7791 and EPSG:3003 transforms, m: bilinear between exact nodes is good to well under 1 mm. */
const PROJ_STEP = 50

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

/** Whether `held` (tile (i, j)'s file's pixels, none when it has no file) lacks a pixel of `rect`. */
export const lacksPixel = (
  i: number,
  j: number,
  rect: Rect,
  held: Uint8Array | undefined,
): boolean => {
  if (held === undefined) return true
  const [c0, r0, c1, r1] = span(i, j, rect)
  for (let r = r0; r < r1; r++)
    for (let c = c0; c < c1; c++) if (held[r * SIDE + c] === NO_CANOPY) return true
  return false
}

/**
 * Tile (i, j)'s canopy: `held` (its file's pixels, none when it has no file) with each pixel of
 * `rect` (local metres, within the tile's square) it lacks filled as the highest of its four 1 m
 * cells' `surface` less `ground` (each in m a.s.l. at a local point, NaN where it has none), 0 under
 * MIN_CANOPY; a pixel where no quarter has both stays NO_CANOPY. Returns the pixels and how many it
 * filled.
 */
export const tileCanopy = (
  i: number,
  j: number,
  rect: Rect,
  held: Uint8Array | undefined,
  surface: (x: number, y: number) => number,
  ground: (x: number, y: number) => number,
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
        const h = surface(x + dx, y + dy) - ground(x + dx, y + dy)
        if (Number.isNaN(top) || h > top) top = h
      }
      if (Number.isNaN(top)) continue
      cells[k] = top < MIN_CANOPY ? 0 : steps(top)
      added++
    }
  return { cells, added }
}

/** `to` of local points round `rect` (a 2 m margin), exact on a lattice every PROJ_STEP m from its corner, bilinear between, written to `out`. */
const projected = (rect: Rect, to: (lat: number, lon: number) => readonly [number, number]) => {
  const x0 = rect[0] - PIXEL,
    y0 = rect[1] - PIXEL,
    ni = Math.ceil((rect[2] + PIXEL - x0) / PROJ_STEP) + 1,
    nj = Math.ceil((rect[3] + PIXEL - y0) / PROJ_STEP) + 1,
    lattice = new Float64Array(2 * ni * nj)
  for (let b = 0; b < nj; b++)
    for (let a = 0; a < ni; a++)
      lattice.set(to(...fromLocal(x0 + a * PROJ_STEP, y0 + b * PROJ_STEP)), 2 * (b * ni + a))
  return (x: number, y: number, out: Float64Array) => {
    const fx = (x - x0) / PROJ_STEP,
      fy = (y - y0) / PROJ_STEP,
      a = Math.floor(fx),
      b = Math.floor(fy),
      tx = fx - a,
      ty = fy - b,
      p = 2 * (b * ni + a),
      q = p + 2 * ni
    for (let e = 0; e < 2; e++)
      out[e] =
        (lattice[p + e]! * (1 - tx) + lattice[p + 2 + e]! * tx) * (1 - ty) +
        (lattice[q + e]! * (1 - tx) + lattice[q + 2 + e]! * tx) * ty
  }
}

/** The height of the cell of the first of `rasters` (1 m, EPSG:7791) holding (e, n) with data, m; NaN where none does. */
const nearest = (rasters: ReadonlyArray<Raster>, e: number, n: number): number => {
  for (const { x0, y0, cell, cols, rows, z } of rasters) {
    const c = Math.round((e - x0) / cell),
      r = Math.round((n - y0) / cell)
    if (c < 0 || r < 0 || c >= cols || r >= rows) continue
    const v = z[r * cols + c]!
    if (!Number.isNaN(v)) return v
  }
  return Number.NaN
}

/** Tile `t`'s terrain at (e, n) in EPSG:3003, m: bilinear between its 2 m cells' centres, NaN beside a cell it does not hold. */
const terrainAt = (t: DtmTile, e: number, n: number): number => {
  const fx = (e - t.e0) / CELL,
    fy = (n - t.n0) / CELL,
    c = Math.floor(fx),
    r = Math.floor(fy)
  if (c < 0 || r < 0 || c + 1 >= t.cols || r + 1 >= t.rows) return Number.NaN
  const k = r * t.cols + c,
    tx = fx - c,
    ty = fy - r
  for (const q of [k, k + 1, k + t.cols, k + t.cols + 1]) if (t.codes[q] === NONE) return Number.NaN
  return (
    ((t.dm[k]! * (1 - tx) + t.dm[k + 1]! * tx) * (1 - ty) +
      (t.dm[k + t.cols]! * (1 - tx) + t.dm[k + t.cols + 1]! * tx) * ty) /
    10
  )
}

/** The EPSG:7791 box of an ESRI ASCII grid's cells, from its header alone (the file is not read whole). */
const gridBox = (file: string): readonly [number, number, number, number] => {
  const fd = openSync(file, "r"),
    head = Buffer.alloc(1024)
  readSync(fd, head, 0, head.length, 0)
  closeSync(fd)
  const h = ascHeader(head.toString("latin1").split("\n")),
    cell = h.cellsize!,
    x0 = h.xllcorner ?? h.xllcenter! - cell / 2,
    y0 = h.yllcorner ?? h.yllcenter! - cell / 2
  return [x0, y0, x0 + h.ncols! * cell, y0 + h.nrows! * cell]
}

/**
 * Writes the canopy of each of `tiles` (each with its square cut to the region's bounds) into its
 * file in `out` from `elements` of the 2021 surface model, less the terrain of the tile files in
 * `dtm`: a tile this fetch adds no pixel to keeps its file, and its source in the lock, as they are;
 * a file that held pixels keeps its source (`lockedSource`), this fetch's following it. The
 * elements are downloaded only when a tile's file lacks a pixel of its square (`lacksPixel`).
 */
export const fetchCanopy = async (
  tiles: ReadonlyArray<{ readonly i: number; readonly j: number; readonly rect: Rect }>,
  elements: ReadonlyArray<string>,
  dtm: string,
  out: string,
): Promise<void> => {
  const lacking = tiles.filter(({ i, j, rect }) => lacksPixel(i, j, rect, readCanopy(out, i, j)))
  console.log(`canopy: ${lacking.length} of ${tiles.length} tiles lack pixels`)
  if (lacking.length === 0) return
  const files = await pool(elements, 4, async (element) =>
    mustFind(await fetchZip(dsm2021Url(element)), "*.asc"),
  )
  const boxes = files.map(gridBox)
  const p = new Float64Array(2)
  for (const { i, j, rect } of lacking) {
    const held = readCanopy(out, i, j),
      terrain = readTile(dtm, i, j)
    // With no terrain the tile would read as unmeasured, a file of NO_CANOPY the build takes for
    // a region no source covers.
    if (terrain === undefined)
      throw new Error(
        `${tilePath(dtm, i, j)} is missing: fetch the part's terrain first (pnpm fetch-rt <part>)`,
      )
    const utm = projected(rect, latLonToUtm32),
      gb = projected(rect, latLonToGaussBoaga)
    // The surface model's windows over the tile's square: the EPSG:7791 box round its corners.
    const es: Array<number> = [],
      ns: Array<number> = []
    for (const [x, y] of [
      [rect[0] - 1, rect[1] - 1],
      [rect[2] + 1, rect[1] - 1],
      [rect[0] - 1, rect[3] + 1],
      [rect[2] + 1, rect[3] + 1],
    ] as const) {
      utm(x, y, p)
      es.push(p[0]!)
      ns.push(p[1]!)
    }
    const box = [Math.min(...es), Math.min(...ns), Math.max(...es), Math.max(...ns)] as const
    const rasters = files.flatMap((file, e) => {
      const [bx0, by0, bx1, by1] = boxes[e]!
      if (bx1 < box[0] || bx0 > box[2] || by1 < box[1] || by0 > box[3]) return []
      const raster = ascWindow(readFileSync(file), box, elements[e]!)
      return raster === undefined ? [] : [raster]
    })
    const { cells, added } = tileCanopy(
      i,
      j,
      rect,
      held,
      (x, y) => {
        utm(x, y, p)
        return nearest(rasters, p[0]!, p[1]!)
      },
      (x, y) => {
        gb(x, y, p)
        return terrainAt(terrain, p[0]!, p[1]!)
      },
    )
    console.log(`canopy ${i}_${j}: ${added} pixels added`)
    if (added === 0 && held !== undefined) continue
    const file = canopyPath(out, i, j),
      before = held === undefined ? undefined : lockedSource(file)
    const source =
      elements.length === 0
        ? "none: no element of Regione Toscana's 2021 surface model covers the part"
        : `Regione Toscana's 2021 surface model, elements ${elements.join(", ")} (${dsm2021Url("<element>")}), the highest of each 2 m pixel's four 1 m cells less the terrain of ${relative(ROOT, tilePath(dtm, i, j))}, under ${MIN_CANOPY} m none`
    writeRaw(
      file,
      Buffer.from(cells.buffer, cells.byteOffset, cells.length),
      before === undefined
        ? source
        : `${before}; then, for the ${added} pixels it lacked: ${source}`,
      (b) => deflateSync(b, { level: 9 }),
      inflateSync,
    )
  }
}
