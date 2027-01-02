import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { railDeckFaults } from "./rail-decks.ts"

// Map check (pnpm test:map) on every rail bridge of Lunigiana; rail-decks-cesena.map-test.ts and rail-decks-l.map-test.ts
// load the other regions.
test("rail decks: on Lunigiana someone walking the track over a rail bridge, and a car driven along it, go over it on its deck", () => {
  const { walked, faults } = railDeckFaults(wholeMap().rail)
  assert.ok(walked > 400, `${walked} walks`)
  assert.deepEqual(faults, [], `${faults.length} of ${walked} walks:\n${faults.join("\n")}`)
})
