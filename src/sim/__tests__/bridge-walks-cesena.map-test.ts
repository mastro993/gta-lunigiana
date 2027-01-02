import "../map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { bridgeWalks, faultsOver } from "./bridge-walks.ts"

// Map check (pnpm test:map) on every road bridge of Cesena people walk (issue #478): this process picks it on its first line.
/** The bridges (OSM ways) where a walk still goes wrong, as on Lunigiana (bridge-walks.map-test.ts): 27 of 2,250 walks. */
const KNOWN = [
  23027973, 24777295, 28947066, 53724717, 60181858, 70261855, 130211759, 137735210, 219300473,
  302987938, 376828844, 659692759, 1286936073, 1433520840,
]

test("bridges: on Cesena whoever crosses a road bridge, by any way on and off, either side, walks on its deck and through no railing, but at the known limits", () => {
  const { walked, faults, ways, stopped } = faultsOver(bridgeWalks())
  assert.ok(walked > 2000, `${walked} walks`)
  assert.deepEqual(ways, KNOWN, `${faults.length} of ${walked} walks:\n${faults.join("\n")}`)
  // 226 walks, 371 before.
  assert.ok(stopped.length < 250, `${stopped.length} walks stopped`)
})
