import assert from "node:assert/strict"
import { test } from "node:test"

import { chanceOf } from "../wildfire.ts"

test("the chance of catching is the fitted model's: 0.58 on level grass in still air, more up a slope and downwind, less upwind", () => {
  assert.ok(Math.abs(chanceOf(1, 0, 0, 0) - 0.58) < 1e-9)
  // 20 % up is 11.3°: e^(0.078 × 11.3) = 2.4.
  assert.ok(Math.abs(chanceOf(0.3, 0, 0, 0.2) / chanceOf(0.3, 0, 0, 0) - 2.42) < 0.02)
  assert.ok(chanceOf(0.5, 5, 1, 0) > chanceOf(0.5, 0, 0, 0))
  assert.ok(chanceOf(0.5, 5, -1, 0) < 0.5 * chanceOf(0.5, 0, 0, 0))
})
