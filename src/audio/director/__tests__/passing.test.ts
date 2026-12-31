import assert from "node:assert/strict"
import { test } from "node:test"

import { EASE } from "../occluder.ts"
import { makePassing } from "../passing.ts"

const OPEN = { loss: 2, cutoff: 16000 },
  HIDDEN = { loss: 10, cutoff: 1000 }

test("a source passing a mouth runs on from what it was heard to lose, and over the ease to what its way takes now, in and out", () => {
  const passing = makePassing()
  assert.deepEqual(passing.ease("car:1", "out", OPEN, 0), OPEN)
  passing.next()
  assert.deepEqual(passing.ease("car:1", "in", HIDDEN, 1), OPEN, "from what it lost before")
  assert.deepEqual(passing.ease("car:1", "in", HIDDEN, 1), OPEN, "its other voices too")
  passing.next()
  const half = passing.ease("car:1", "in", HIDDEN, 1 + EASE / 2)
  assert.ok(Math.abs(half.loss - 6) < 1e-9 && Math.abs(half.cutoff - 4000) < 1e-6)
  passing.next()
  // Back out halfway through the ease: on from there.
  assert.deepEqual(passing.ease("car:1", "out", OPEN, 1 + EASE / 2).loss.toFixed(9), "6.000000000")
  passing.next()
  assert.deepEqual(passing.ease("car:1", "out", OPEN, 1 + 2 * EASE), OPEN, "and there")
})

test("a source not heard in the frame before is heard as it is at once", () => {
  const passing = makePassing()
  passing.ease("car:1", "out", OPEN, 0)
  passing.next()
  assert.deepEqual(passing.ease("car:2", "in", HIDDEN, 0.02), HIDDEN)
  passing.next()
  assert.deepEqual(passing.ease("car:1", "in", HIDDEN, 0.04), HIDDEN)
})
