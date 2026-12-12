import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../map/index.ts"
import { assertParksByClass } from "./parked-class-checks.ts"

// Map check (pnpm test:map): every parked spot of the map; parked-class.test.ts checks those by Monzone.
test("every model, or a Panda in its place, parks upright on every parked spot of the map where its lane class's level bit says it does", () => {
  assert.ok(assertParksByClass(MAP.spawns.parked) > 0)
})
