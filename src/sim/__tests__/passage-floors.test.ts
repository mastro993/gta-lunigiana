import assert from "node:assert/strict"
import { test } from "node:test"

import { roadsNear } from "../map/__tests__/vectors-near.ts"
import { passageFalls } from "./passage-floors.ts"

// Regression: a building passage's floor holds its street's level past its house too, and in Gragnola the floor of 700763260
// stood 5 m over the stream's bank beside Via Borgo Lucido's bridge, where a walker fleeing along it stepped off its side (seed 1's
// fill, population.long-test.ts). passage-floors.map-test.ts walks every passage of the map.
test("passage floors: in Gragnola someone walking off a building passage's floor never falls a level", () => {
  const falls = passageFalls(roadsNear(-1812, 3317, 200))
  assert.deepEqual(falls, [], `${falls.length} passages let a walker fall:\n${falls.join("\n")}`)
})
