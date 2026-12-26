/**
 * The terrain read against a height: the marches that ask only whether a line stands over the ground
 * (a sight line, the shadow box's rays) read the exact terrain where it may reach that high, and a
 * block's ceiling where it cannot. A ceiling is worked out from its tile alone on the first march over
 * its block, and goes with its tile.
 *
 * @module render/terrain-ceiling
 */
import { coarseHeightAt } from "../sim/map/coarse.ts"
import { MAP } from "../sim/map/index.ts"
import { TILE, tileKey } from "../sim/map/kinds.ts"
import { derived, isListed, isResidentAt, placeAt, residentTile } from "../sim/map/tiles.ts"
import { farTerrainY, yOf } from "./ground.ts"

const { cell, cols, rows, x0, y0 } = MAP.heightmap,
  coarse = MAP.coarse.cell
/** Side of a block, m, and in terrain cells: 25 × 25 blocks to a tile. */
const BLOCK = 80,
  CELLS = BLOCK / cell
/** Blocks, and terrain cells, along a tile's side. */
const SIDE = TILE / BLOCK,
  N = TILE / cell
/** The terrain lattice's first and last nodes, in cells from the origin: past them the terrain is their own (the apron). */
const FIRST = { i: Math.round(x0 / cell), j: Math.round(y0 / cell) },
  LAST = { i: FIRST.i + cols - 1, j: FIRST.j + rows - 1 }
/** Stands for a ceiling not worked out yet. */
const UNKNOWN = -32768

/** Each tile's ceilings, decimetres, by row then column of its blocks (`ceilingOf`). */
const ceilingsOf = derived(() => new Int16Array(SIDE * SIDE).fill(UNKNOWN))

/**
 * A height (decimetres a.s.l.) `farTerrainY` stays under all over block (bx, by), counted from the
 * origin, of tile (ti, tj), in memory: a decimetre over its highest terrain node and the highest
 * coarse node round it, which the block's last row or column falls back to while the next tile is out.
 */
const ceilingOf = (ti: number, tj: number, bx: number, by: number): number => {
  const { heights } = residentTile(tileKey(ti, tj))!.data
  const col = (b: number) => Math.min(LAST.i, Math.max(FIRST.i, b * CELLS)) - ti * N,
    row = (b: number) => Math.min(LAST.j, Math.max(FIRST.j, b * CELLS)) - tj * N
  let high = -Infinity
  for (let j = row(by); j <= row(by + 1); j++)
    for (let i = col(bx); i <= col(bx + 1); i++) high = Math.max(high, heights[j * (N + 1) + i]!)
  for (let j = Math.floor((by * BLOCK) / coarse); j * coarse < (by + 1) * BLOCK + coarse; j++)
    for (let i = Math.floor((bx * BLOCK) / coarse); i * coarse < (bx + 1) * BLOCK + coarse; i++)
      high = Math.max(high, 10 * coarseHeightAt(i * coarse, j * coarse))
  return Math.ceil(high) + 1
}

/** The block the last read fell in and its ceiling, render y: a march reads some 20–40 points of a block in a row. True whichever tiles are in memory since. */
const last = { bx: Number.NaN, by: Number.NaN, y: Number.POSITIVE_INFINITY }

/**
 * The terrain at (x, y) for telling whether it stands over render height `h`: `farTerrainY`'s height
 * where it may, else a height under `h` that it stays under. So `terrainAgainst(x, y, h) > h` is
 * `farTerrainY(x, y) > h`, and `h > terrainAgainst(x, y, h)` is `h > farTerrainY(x, y)`.
 */
export const terrainAgainst = (x: number, y: number, h: number): number => {
  const bx = Math.floor(x / BLOCK),
    by = Math.floor(y / BLOCK)
  if (bx !== last.bx || by !== last.by) {
    const ti = Math.floor(bx / SIDE),
      tj = Math.floor(by / SIDE)
    ;[last.bx, last.by, last.y] = [bx, by, Number.POSITIVE_INFINITY]
    // The block's middle: a point on its edge can round into the next tile.
    const mx = (bx + 0.5) * BLOCK,
      my = (by + 0.5) * BLOCK
    // Off the listed tiles (a notch, past the map) and where the tile is out, the terrain is read as ever.
    if (isListed(ti, tj) && isResidentAt(mx, my)) {
      const ceilings = ceilingsOf(placeAt(mx, my)),
        k = (by - tj * SIDE) * SIDE + bx - ti * SIDE
      if (ceilings[k] === UNKNOWN) ceilings[k] = ceilingOf(ti, tj, bx, by)
      last.y = yOf(ceilings[k]! / 10)
    }
  }
  return last.y < h ? last.y : farTerrainY(x, y)
}
