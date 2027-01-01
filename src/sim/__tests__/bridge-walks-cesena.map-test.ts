import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { bridgeWalks, faultsOver } from "./bridge-walks.ts"

// Map check (pnpm test:map) on every road bridge of Cesena people walk (issue #478): this process picks it on its first line.
test("bridges: on Cesena everyone who crosses a road bridge, by any way on and off, either side, walks on its deck and through no railing", () => {
  const { walked, faults } = faultsOver(bridgeWalks())
  assert.ok(walked > 20, `${walked} walks`)
  assert.ok(
    faults.length === 0,
    `${faults.length} of ${walked} walks, the first of them:\n${faults.slice(0, 30).join("\n")}`,
  )
})
