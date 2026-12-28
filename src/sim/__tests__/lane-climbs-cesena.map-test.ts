import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { assertOnePiece, tooSteep } from "./lane-climbs.ts"

// Map checks (pnpm test:map) on every lane of Cesena (issue #270): this process picks it on its first line.
test("lanes: on Cesena no lane climbs steeper than its class starts on from rest, and each class's network is one piece, the trucks' and the buses' all loops", () => {
  assert.deepEqual(tooSteep(), [])
  assertOnePiece()
})
