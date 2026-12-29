// Map check (pnpm test:map) on every built map, Lunigiana, Cesena and the L (location-levels.ts):
// the road the HUD names in every named road tunnel, on every named bridge's deck and under it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { builtTestMaps } from "../../tools/__tests__/test-maps.ts"
import { readWholeMap, wholeMap } from "../../tools/map-file.ts"
import { deckFaults, tunnelFaults } from "./location-levels.ts"

test("in every named road tunnel the HUD names its road, on every named bridge's deck the bridge's, and never a deck to someone under it, on Lunigiana, Cesena and the L", (t) => {
  const maps = [
    ["Lunigiana", wholeMap()] as const,
    ["Cesena", wholeMap("cesena")] as const,
    ...builtTestMaps(t).map(([name, url]) => [name, readWholeMap(url)] as const),
  ]
  const faults = maps.flatMap(([name, map]) =>
    [...tunnelFaults(map), ...deckFaults(map)].map((f) => `${name}: ${f}`),
  )
  assert.deepEqual(faults, [], `${faults.length} roads misnamed:\n${faults.join("\n")}`)
})
