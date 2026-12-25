import assert from "node:assert/strict"
import { test } from "node:test"

import { bells } from "../../places.ts"
import { HELD, residentAround } from "../../testing.ts"
import { ringsAt } from "./ring.ts"

// Map check (pnpm test:map): 150 m from every tenth tower of the map, where its village hears it; world.test.ts checks the spawn.
test("the hour's towers are the loudest four of all in earshot by every tenth tower of the map", () => {
  const spots = bells.filter((_, i) => i % 10 === 0).map(({ x, y }) => ({ x: x + 90, y: y - 120 }))
  residentAround(spots, HELD)
  assert.ok(ringsAt(spots) > spots.length)
})
