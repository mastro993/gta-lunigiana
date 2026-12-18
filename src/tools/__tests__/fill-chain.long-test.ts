import assert from "node:assert/strict"
import { test } from "node:test"

import { fillStep } from "../fill-chain.ts"
import { holed, tenMetre } from "./fill-cases.ts"
import { largestStep } from "./seam-steps.ts"

test("a 5 km hole fills with no step over 0.1 m", () => {
  const m = holed(5200, 5000)
  fillStep(m, tenMetre())
  const { step } = largestStep(m.cols, m.rows, m.dm, m.src)
  assert.ok(step <= 1, `step ${step / 10} m`)
})
