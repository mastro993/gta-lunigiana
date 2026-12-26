import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { assertEverySearched } from "./searched.ts"

// Map check (pnpm test:map): every chunk of Lunigiana a river polygon's water is drawn in;
// water.test.ts checks a few.
test("poolWater: over the whole map a river polygon's water is drawn, to the bit, as a search of every reach of it gives it at each node", () => {
  const sum = assertEverySearched(wholeMap().areas)
  console.log(sum)
  assert.ok(sum.chunks > 1_000 && sum.ties > 0, JSON.stringify(sum))
})
