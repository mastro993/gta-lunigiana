import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../map/index.ts"
import { drawsByClass, vanDraws } from "./parked-class-checks.ts"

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

test("parking: over the map's spots for seed 1, vans are within 3 points of 10% of the cars on the town and village spots a van stands level on, and none parks on a countryside spot", () => {
  const { cars, vans } = vanDraws([...MAP.spawns.parked.keys()])
  assert.ok(cars > 300, `${cars} cars where a van may park`)
  const share = (100 * vans) / cars
  assert.ok(Math.abs(share - 10) <= 3, `vans: ${share.toFixed(1)}% of ${cars}`)
})
