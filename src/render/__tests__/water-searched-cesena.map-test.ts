import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { assertEverySearched } from "./searched.ts"

// Map check (pnpm test:map), on Cesena, whose Savio reaches its map's edge: this process picks it on
// its first line (water-searched.map-test.ts checks Lunigiana).
test("poolWater, Cesena: over the whole map a river polygon's water is drawn, to the bit, as a search of every reach of it gives it at each node", () => {
  const sum = assertEverySearched(wholeMap("cesena").areas)
  console.log(sum)
  assert.ok(sum.chunks > 500 && sum.ties > 0, JSON.stringify(sum))
})
