import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { FIRE_CELL } from "../../sim/wildfire.ts"
import { heardFires } from "../wildfires.ts"

test("the burning cells of one patch are heard as one fire, from a place that stays as it spreads; those out or not yet alight are silent", () => {
  const { x, y } = MAP.spawns.player,
    i = 4 * Math.floor(x / FIRE_CELL / 4),
    j = 4 * Math.floor(y / FIRE_CELL / 4)
  const cell = (di: number, lit = 0, out = 600) => ({ i: i + di, j, lit, out, left: 9 })
  const [one, ...none] = heardFires({ burning: [cell(0)], burnt: [] }, 10)
  assert.equal(none.length, 0)
  assert.equal(one!.cells, 1)
  const two = heardFires(
    { burning: [cell(0), cell(3), cell(1, 20), cell(2, 0, 10), cell(4)], burnt: [] },
    10,
  )
  assert.deepEqual(two[0], { ...one, cells: 2 })
  assert.equal(two.length, 2)
})
