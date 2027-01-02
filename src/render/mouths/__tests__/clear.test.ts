import assert from "node:assert/strict"
import { test } from "node:test"

import { outOfMouth } from "../clear.ts"

// Regression: a curve's first segment alone carried on out of its mouth, and the next, a metre on, stood in the portal's way.
test("a road carries on out of a mouth as far as it leads out, from either of its ends, and no road into the hill does", () => {
  const out = [0, 0, 2, 0.1, 4, 0.4, 6, 1, 5, 3]
  assert.deepEqual([...outOfMouth(out, 0, 0, 1, 0)], [0, 1, 2], "until it turns back")
  const back = [6, 1, 4, 0.4, 2, 0.1, 0, 0]
  assert.deepEqual(outOfMouth(back, 0, 0, 1, 0), new Set([0, 1, 2]))
  assert.equal(outOfMouth(out, 0, 0, -1, 0).size, 0)
  assert.equal(outOfMouth(out, 9, 9, 1, 0).size, 0, "a road elsewhere")
})
