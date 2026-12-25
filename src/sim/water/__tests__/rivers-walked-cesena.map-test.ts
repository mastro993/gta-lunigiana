import "../../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../map/index.ts"
import { assertTileWalked, type Walked } from "./walked.ts"

// Map check (pnpm test:map), on Cesena, whose Savio is 12 polygons: this process picks it on its
// first line (rivers-walked.map-test.ts checks Lunigiana).
test("Cesena: over the whole map a point in or by a river polygon answers as a walk over every edge and reach does, to the bit, at the mean flow, in a spate and in a great flood", (t) => {
  const sum: Walked = { points: 0, over: 0, flooded: 0 }
  for (const { i, j } of MAP.tiles) assertTileWalked(i, j, sum)
  t.diagnostic(JSON.stringify(sum))
  assert.ok(sum.points > 100_000, `${sum.points} points`)
})
