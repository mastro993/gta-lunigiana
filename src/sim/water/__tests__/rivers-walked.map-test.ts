import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../map/index.ts"
import { assertTileWalked, type Walked } from "./walked.ts"

// Map check (pnpm test:map): every river polygon of Lunigiana in every tile it lies in;
// rivers.test.ts checks one tile's.
test("rivers: over the whole map a point in or by a river polygon answers as a walk over every edge and reach does, to the bit, at the mean flow, in a spate and in a great flood", (t) => {
  const sum: Walked = { points: 0, over: 0, flooded: 0 }
  for (const { i, j } of MAP.tiles) assertTileWalked(i, j, sum)
  t.diagnostic(JSON.stringify(sum))
  assert.ok(sum.points > 100_000, `${sum.points} points`)
})
