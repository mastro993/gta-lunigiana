/**
 * Which slot of the box of tiles each listed tile has, which slots are unlisted (an L-shaped map's
 * notch) and the listed tiles round each, and the keys of the tiles a lookup over a box reads
 * (`tilesOver`): a pure function of the listed tiles and the heightmap's cell, so the browser host
 * can name the tiles round the start from the global file's line, before the map is decoded.
 * `./tiles.ts` is its one user of the rest.
 *
 * @module map/tile-index
 */
import { TILE, tileKey, tilesRound } from "./kinds.ts"

/** The index over `tiles`, the listed ones, of a map whose heightmap has `cell` m cells. */
export const tileIndex = (
  tiles: ReadonlyArray<{ readonly i: number; readonly j: number }>,
  cell: number,
) => {
  /** Cells along a tile's side. */
  const n = TILE / cell
  /** The box of tile indices round the listed tiles. */
  const range = {
    i0: Math.min(...tiles.map(({ i }) => i)),
    i1: Math.max(...tiles.map(({ i }) => i)),
    j0: Math.min(...tiles.map(({ j }) => j)),
    j1: Math.max(...tiles.map(({ j }) => j)),
  }
  const across = range.i1 - range.i0 + 1
  const slots = across * (range.j1 - range.j0 + 1)

  /** The slot of tile (i, j) in the tables below, or -1 off the listed range. */
  const slotOf = (i: number, j: number): number =>
    i < range.i0 || i > range.i1 || j < range.j0 || j > range.j1
      ? -1
      : (j - range.j0) * across + i - range.i0
  /** The tile in slot `s`, and its key. */
  const iOf = (s: number) => range.i0 + (s % across),
    jOf = (s: number) => range.j0 + Math.floor(s / across),
    keyOf = (s: number) => tileKey(iOf(s), jOf(s))
  const listed = new Uint8Array(slots)
  for (const { i, j } of tiles) listed[slotOf(i, j)] = 1

  /** Whether tile (i, j) is listed: on the map, with a file (an L-shaped map's notch is not). */
  const isListed = (i: number, j: number): boolean => listed[slotOf(i, j)] === 1

  /**
   * Per unlisted slot of the range, the listed tiles a lookup there reads, in key order: those of the
   * nearest ring of tiles round it that holds any (`tilesRound`: its listed neighbours, in an L's
   * notch). Empty for a listed slot.
   */
  const around: ReadonlyArray<ReadonlyArray<number>> = Array.from({ length: slots }, (_, s) =>
    listed[s] === 1 ? [] : tilesRound(iOf(s), jOf(s), isListed).map(([i, j]) => slotOf(i, j)),
  )

  /** The tile index holding the cell or node `m` lattice steps from the origin, clamped to `lo`..`hi` (a last node on a seam is the lower tile's border). */
  const indexOf = (m: number, lo: number, hi: number) =>
    Math.min(hi, Math.max(lo, Math.floor(m / n)))

  /**
   * The slots of the tiles a lookup over the box reads, in key order: the listed tiles overlapping
   * it, and for an unlisted one the listed tiles round it (`around`).
   */
  const slotsOver = (minX: number, minY: number, maxX: number, maxY: number): Array<number> => {
    const read: Array<number> = []
    const i0 = indexOf(minX / cell, range.i0, range.i1),
      i1 = indexOf(maxX / cell, range.i0, range.i1),
      j0 = indexOf(minY / cell, range.j0, range.j1),
      j1 = indexOf(maxY / cell, range.j0, range.j1)
    let notch = false
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const s = slotOf(i, j)
        if (listed[s] === 1) read.push(s)
        else {
          notch = true
          read.push(...around[s]!)
        }
      }
    return notch ? [...new Set(read)].sort((a, b) => a - b) : read
  }

  /** The keys of the tiles a lookup over the box reads, in key order (the host's residency checks use it): `slotsOver`' slots' keys. */
  const tilesOver = (minX: number, minY: number, maxX: number, maxY: number): Array<string> =>
    slotsOver(minX, minY, maxX, maxY).map(keyOf)

  return {
    range,
    across,
    slots,
    slotOf,
    iOf,
    jOf,
    listed,
    around,
    isListed,
    indexOf,
    slotsOver,
    tilesOver,
  }
}
