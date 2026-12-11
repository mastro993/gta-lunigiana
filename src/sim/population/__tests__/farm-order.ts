// What `farms.test.ts` (the farms round Monzone station) and `farms.map-test.ts` (every farm) share: `farmsNear`, which reads
// the farms of the tiles its cells reach, answers as one grid over the whole list of farms does (`staticGrid`, as the sim had
// before the farms went into the tiles): the same farms, centres included, in the same order.
import assert from "node:assert/strict"

import { staticGrid } from "../../collide.ts"
import { ANCHOR } from "../../map/index.ts"
import { type Farm, farmsNear } from "../farms.ts"

/** The cell of the farms' grid, m (`FARM_CELL` in farms.ts). */
const CELL = 64

/**
 * Asserts that `farmsNear` of `r` m round each of `at` answers as a grid over `all` (every farm of the map, or every one of a
 * region round `at`, each with its centre, in the whole map's order) does. Returns how many farms the answers hold.
 */
export const assertFarmOrder = (
  all: ReadonlyArray<Farm>,
  at: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  r: number,
): number => {
  const grid = staticGrid(
    all.length,
    (k) => [all[k]!.x, all[k]!.y, all[k]!.x, all[k]!.y],
    CELL,
    ANCHOR,
  )
  let held = 0
  for (const { x, y } of at) {
    const expected: Array<Farm> = []
    grid(x - r, y - r, x + r, y + r, (k) => {
      const f = all[k]!
      if ((f.x - x) ** 2 + (f.y - y) ** 2 <= r * r) expected.push(f)
    })
    assert.deepEqual(farmsNear(x, y, r), expected, `farms within ${r} m of ${x}, ${y}`)
    held += expected.length
  }
  return held
}
