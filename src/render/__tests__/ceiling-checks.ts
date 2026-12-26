/**
 * The terrain ceilings' check over a whole map (`terrain-ceiling.map-test.ts`,
 * `terrain-ceiling-cesena.map-test.ts`).
 *
 * @module render/__tests__/ceiling-checks
 */
import assert from "node:assert/strict"

import { coarseHeightAt } from "../../sim/map/coarse.ts"
import { MAP } from "../../sim/map/index.ts"
import { TILE } from "../../sim/map/kinds.ts"
import { dropTile, residentTile } from "../../sim/map/tiles.ts"
import { yOf } from "../ground.ts"
import { terrainAgainst } from "../terrain-ceiling.ts"
import { residentAround } from "../testing.ts"

/**
 * Checks the ceiling of every block of the map (`terrainAgainst` asked from far over it) against
 * every terrain node on the block, its edges' included, and along the tile's last row and column
 * against the coarse grid, which stands in there while the next tile is out. Returns how many blocks.
 */
export const assertCeilingsHold = (): number => {
  const { cell } = MAP.heightmap,
    side = TILE / cell,
    { minX, minY, maxX, maxY } = MAP.bounds
  let blocks = 0
  for (const { i, j } of MAP.tiles) {
    residentAround([{ x: TILE * (i + 0.5), y: TILE * (j + 0.5) }], 1)
    const { heights } = residentTile(`${i}_${j}`)!.data,
      ceilings = new Map<number, number>(),
      ceilingAt = (bx: number, by: number) => {
        const key = 100 * by + bx,
          known = ceilings.get(key)
        if (known !== undefined) return known
        const y = terrainAgainst(TILE * i + 80 * bx + 40, TILE * j + 80 * by + 40, 1e6)
        ceilings.set(key, y)
        return y
      }
    for (let row = 0; row <= side; row++)
      for (let col = 0; col <= side; col++) {
        const x = TILE * i + cell * col,
          y = TILE * j + cell * row
        if (x < minX || x > maxX || y < minY || y > maxY) continue
        const height = yOf(heights[row * (side + 1) + col]! / 10)
        // The blocks the node lies on: up to four where it is a corner.
        for (const bx of new Set([Math.floor((col - 1) / 20), Math.floor(col / 20)]))
          for (const by of new Set([Math.floor((row - 1) / 20), Math.floor(row / 20)]))
            if (bx >= 0 && by >= 0 && bx < 25 && by < 25 && ceilingAt(bx, by) <= height)
              assert.fail(
                `tile ${i}_${j}: ${height} m at (${x}, ${y}), ceiling ${ceilingAt(bx, by)}`,
              )
      }
    for (let along = 1; along < TILE; along += 2)
      for (const [dx, dy] of [
        [TILE - 2, along],
        [along, TILE - 2],
      ] as const) {
        const x = TILE * i + dx,
          y = TILE * j + dy,
          height = yOf(coarseHeightAt(x, y)),
          ceiling = ceilingAt(Math.floor(dx / 80), Math.floor(dy / 80))
        if (ceiling <= height)
          assert.fail(`tile ${i}_${j}: coarse ${height} m at (${x}, ${y}), ceiling ${ceiling}`)
      }
    blocks += ceilings.size
    dropTile(`${i}_${j}`)
  }
  return blocks
}
