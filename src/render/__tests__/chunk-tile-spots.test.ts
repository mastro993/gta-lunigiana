import assert from "node:assert/strict"
import { test } from "node:test"

import { assertSliceFiles } from "../../tools/__tests__/slices.ts"
import { SPOT_SLICES, SPOTS, spotsOf } from "./chunk-tile-spots.ts"

test("every spot of the chunk tiles map check is one slice's, and each slice has its file", () => {
  const slices = Array.from({ length: SPOT_SLICES }, (_, index) => spotsOf(index))
  assert.equal(slices.flat().length, SPOTS.length)
  assert.deepEqual(new Set(slices.flat()), new Set(SPOTS))
  assertSliceFiles(import.meta.dirname, "chunk-tiles", SPOT_SLICES)
})
