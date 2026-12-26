import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { chunkTiles } from "../chunk-tiles.ts"
import { checkWithin, MOST_MEASURED, mostMeasured, spotsEvery } from "./chunk-tile-checks.ts"

// Map check (pnpm test:map), on Cesena: this process picks it on its first line
// (chunk-tiles.map-test.ts checks Lunigiana's).

test("Cesena: a view finds the chunks in its reach that measuring every chunk finds, in the same order, and measures few", () => {
  const plan = chunkTiles()
  checkWithin(plan, spotsEvery(3000))
  const most = mostMeasured(plan, spotsEvery(1000))
  assert.ok(most <= MOST_MEASURED, `${most} chunks measured`)
})
