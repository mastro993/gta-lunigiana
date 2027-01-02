import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../tools/map-file.ts"
import { railDeckFaults } from "./rail-decks.ts"

// Map check (pnpm test:map) on every rail bridge of Cesena: this process picks it on its first line.
test("rail decks: on Cesena someone walking the track over a rail bridge, and a car driven along it, go over it on its deck", () => {
  const { walked, faults } = railDeckFaults(wholeMap("cesena").rail)
  assert.ok(walked > 60, `${walked} walks`)
  assert.deepEqual(faults, [], `${faults.length} of ${walked} walks:\n${faults.join("\n")}`)
})
