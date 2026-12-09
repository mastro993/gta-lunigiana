import assert from "node:assert/strict"
import { test } from "node:test"

import { COAST } from "../../../tools/__tests__/coast-map.ts"
import { wholeMap } from "../../../tools/map-file.ts"
import { assertGroundAsBefore } from "./ground-checks.ts"

// Map check (pnpm test:map): Lunigiana's every road, river and road bucket, and 4,000 more points
// over the coast's nine tiles (`COAST`), whose sea is cut into a piece per tile and a seeded point
// over the whole map barely reaches; ground.test.ts checks that the answers by Monzone are the same
// whichever tiles are in memory.
test("the ground, the surface and the water read from the tiles answer as the whole map's broad phases did, to the bit, across the seams too, over the coast's sea too", () => {
  const checked = assertGroundAsBefore(wholeMap(), 63, { box: COAST, points: 4000 })
  assert.ok(checked > 100_000, `${checked} points`)
})
