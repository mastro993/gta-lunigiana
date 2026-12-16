// The pinned canopy (ADR 0004): the height of what grows over the terrain on the 2 m pixels of each
// 2 km map tile of Lunigiana's frame, which the tree scatter reads (`trees.ts`). One file a tile,
// data/raw/rt/canopy/<i>_<j>.bin, that `fetch-rt <part>` writes (`fetch-canopy.ts`): the deflate of
// SIDE × SIDE bytes, row 0 south, each row west to east, pixel (c, r) the square from
// (TILE i + 2c, TILE j + 2r) to 2 m north-east of it in local metres, holding its height in half
// metres (`steps`, 0 to 127 m) or NO_CANOPY where no source measured it. The tiles' squares lie on
// even metres, so these pixels are those of any lattice anchored on even metres: every region's
// anchor (`trees.ts`).
import { existsSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { inflateSync } from "node:zlib"

import type { PixelBlock } from "../sim/collide.ts"
import { TILE } from "../sim/map/kinds.ts"
import { PARTS, type Region, tilesOf } from "./region.ts"

/** A canopy pixel's side, m. */
export const PIXEL = 2
/** Pixels along a tile's side. */
export const SIDE = TILE / PIXEL
/** A pixel no canopy source measured: the scatter fills it from the flat canopy. */
export const NO_CANOPY = 255

/** `m` metres in the canopy's half-metre steps, rounded down, so no pixel stands taller than measured; 127 m at most. */
export const steps = (m: number): number => Math.min(NO_CANOPY - 1, Math.floor(2 * m))

/** Where the pinned canopy lives, from the repository root. */
export const CANOPY_DIR = "data/raw/rt/canopy"

/** Tile (i, j)'s file in `dir`. */
export const canopyPath = (dir: string, i: number, j: number): string => join(dir, `${i}_${j}.bin`)

/** Tile (i, j)'s pinned canopy from `dir`, SIDE × SIDE steps; undefined when it has no file. */
export const readCanopy = (dir: string, i: number, j: number): Uint8Array | undefined => {
  const path = canopyPath(dir, i, j)
  if (!existsSync(path)) return undefined
  const cells = inflateSync(readFileSync(path))
  if (cells.length !== SIDE * SIDE)
    throw new Error(`${path}: ${cells.length} bytes, not the ${SIDE} × ${SIDE} pixels of a tile`)
  return new Uint8Array(cells.buffer, cells.byteOffset, cells.length)
}

/** The pinned canopy over a block of 2 m pixels counted from a region's anchor, in steps, NO_CANOPY where none is pinned. */
export type CanopySource = (block: PixelBlock) => Uint8Array

/** No pinned canopy anywhere: a region in a frame no canopy source covers (Cesena's). */
export const noCanopy: CanopySource = ({ cols, rows }) =>
  new Uint8Array(cols * rows).fill(NO_CANOPY)

/** How many tiles' canopies a reader keeps decoded: a window's and its eight neighbours'. */
const KEPT = 9

/**
 * The pinned canopy of `dir` on the pixels from `anchor` (even metres), each tile's file decoded
 * when a block first meets it. Every tile of `fetched` has a file once its part's `fetch-rt` has
 * run, so a block meeting one without throws, naming it; any other tile holds no canopy.
 */
export const canopyReader = (
  dir: string,
  { x: ax, y: ay }: Region["anchor"],
  fetched: ReadonlyArray<{ readonly i: number; readonly j: number }>,
): CanopySource => {
  if (ax % PIXEL !== 0 || ay % PIXEL !== 0)
    throw new Error(`the anchor (${ax}, ${ay}) is off the canopy's ${PIXEL} m pixels`)
  const due = new Set(fetched.map(({ i, j }) => `${i}_${j}`)),
    kept = new Map<string, Uint8Array | undefined>()
  const tile = (i: number, j: number) => {
    const key = `${i}_${j}`
    if (kept.has(key)) return kept.get(key)
    const cells = readCanopy(dir, i, j)
    if (cells === undefined && due.has(key))
      throw new Error(`${canopyPath(dir, i, j)} is missing: run pnpm fetch-rt <part> canopy`)
    if (kept.size === KEPT) kept.delete(kept.keys().next().value!)
    kept.set(key, cells)
    return cells
  }
  return ({ c0, r0, cols, rows }) => {
    const out = new Uint8Array(cols * rows).fill(NO_CANOPY)
    const x0 = ax + PIXEL * c0,
      y0 = ay + PIXEL * r0
    for (let j = Math.floor(y0 / TILE); j * TILE < y0 + PIXEL * rows; j++)
      for (let i = Math.floor(x0 / TILE); i * TILE < x0 + PIXEL * cols; i++) {
        const cells = tile(i, j)
        if (cells === undefined) continue
        // The block's pixel over the tile's first one, and the columns they share.
        const dc = (TILE * i - x0) / PIXEL,
          dr = (TILE * j - y0) / PIXEL,
          a0 = Math.max(0, dc),
          a1 = Math.min(cols, dc + SIDE)
        for (let r = Math.max(0, dr); r < Math.min(rows, dr + SIDE); r++)
          out.set(
            cells.subarray((r - dr) * SIDE + a0 - dc, (r - dr) * SIDE + a1 - dc),
            r * cols + a0,
          )
      }
    return out
  }
}

/** The tiles a Lunigiana part's fetch writes a canopy for: those of every part's rectangles. */
const FETCHED = tilesOf(PARTS.flatMap((p) => p.rects))

/** The pinned canopy `region` reads: Lunigiana's files for a region in its frame (its test regions too), none in any other. */
export const canopyOf = (region: Pick<Region, "id" | "anchor">): CanopySource =>
  region.id === "lunigiana"
    ? canopyReader(join(import.meta.dirname, "../..", CANOPY_DIR), region.anchor, FETCHED)
    : noCanopy
