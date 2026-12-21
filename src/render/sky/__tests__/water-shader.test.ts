import assert from "node:assert/strict"
import { test } from "node:test"

import { seaShare } from "../water-shader.ts"

test("seaShare: river water the sea holds up takes the sea's look by how far it holds it, none to 0.5 m (the plain's ditches), whole from 1.2 m (the Magra, its bed 1.0–3.2 m under the sea), with no step between", () => {
  for (const hold of [0, 0.07, 0.3, 0.5]) assert.equal(seaShare(hold), 0, `${hold} m`)
  for (const hold of [1.2, 1.3, 3.23]) assert.equal(seaShare(hold), 1, `${hold} m`)
  let last = 0,
    steepest = 0
  for (let mm = 0; mm <= 1500; mm++) {
    const share = seaShare(mm / 1000)
    assert.ok(share >= last, `growing at ${mm} mm`)
    steepest = Math.max(steepest, share - last)
    last = share
  }
  assert.ok(steepest < 0.0025, `at most ${steepest.toFixed(4)} a millimetre`)
})
