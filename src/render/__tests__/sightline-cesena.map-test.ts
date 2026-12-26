import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { assertSightEverywhere } from "./sight-checks.ts"

// Map check (pnpm test:map), on Cesena: this process picks it on its first line (sightline.map-test.ts reads Lunigiana).

test("Cesena: on every tile a sight line meets what a look round each of its steps does", () => {
  const met = assertSightEverywhere()
  assert.ok(met.open > 0 && met.other > 0, JSON.stringify(met))
})
