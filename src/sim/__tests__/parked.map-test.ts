import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../map/index.ts"
import { drawsByClass } from "./parked-class-checks.ts"

// Map check (pnpm test:map): check 10 over every parked spot of the map; parked.test.ts checks the
// draws by Monzone, too few for the shares.
test("parking: over the map's spots for seed 1, each car's share of the parked cars is within 3 points of the car shares among the cars that stand level on each spot, and none parks where its class does not", () => {
  const { n, got, expected } = drawsByClass(MAP.spawns.parked.keys())
  assert.ok(n > 500, `${n} cars`)
  for (const [car, count] of got) {
    const share = (100 * count) / n,
      wanted = (100 * expected.get(car)!) / n
    assert.ok(
      Math.abs(share - wanted) <= 3,
      `${car}: ${share.toFixed(1)}% of ${n}, ${wanted.toFixed(1)}% wanted`,
    )
  }
})
