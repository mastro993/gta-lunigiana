import assert from "node:assert/strict"
import { test } from "node:test"

import { bridgeWalks, faultsOver } from "./bridge-walks.ts"

// Map check (pnpm test:map) on every road bridge of Lunigiana people walk (issue #478); bridge-walks-cesena.map-test.ts loads
// Cesena. Regression: people walked 0.8 m past the carriageway's edge, outside the railings and past the deck as drawn.
test("bridges: on Lunigiana everyone who crosses a road bridge, by any way on and off, either side, walks on its deck and through no railing", () => {
  const { walked, faults } = faultsOver(bridgeWalks())
  assert.ok(walked > 3000, `${walked} walks`)
  assert.ok(
    faults.length === 0,
    `${faults.length} of ${walked} walks, the first of them:\n${faults.slice(0, 30).join("\n")}`,
  )
})
