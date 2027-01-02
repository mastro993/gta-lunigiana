import assert from "node:assert/strict"
import { test } from "node:test"

import { bridgeWalks, faultsOver } from "./bridge-walks.ts"

// Map check (pnpm test:map) on every road bridge of Lunigiana people walk (issue #478); bridge-walks-cesena.map-test.ts loads
// Cesena. Regression: people walked 0.8 m past the carriageway's edge, outside the railings and past the deck as drawn.
/**
 * The bridges (OSM ways) where a walk still goes wrong (docs/gameplay/footing.md, Onto a deck beside its end): 42 of 3,788 walks. In 27
 * the ground beside the bridge's end passes under its deck, in 9 they step off a wall or a bank beside the road before it. On 198285518
 * three come off the track 1484303635 by its verge, which crosses the 2 m of railing between the track and the deck's end: they always
 * did, unseen while the map held no wall there (issue #488). Nearly all the others did when people kept to the verge too, when 556
 * walks went under a deck and 316 fell.
 */
const KNOWN = [
  87527666, 96833332, 198285518, 285979342, 288112542, 301036802, 311360416, 373091392, 373093624,
  373319164, 373542890, 378584336, 552150113, 552592647, 637503464, 688918994, 725782649, 798008328,
  798008332, 814283875, 814808208, 896633509, 928481023, 977549487, 977549556, 1022228595,
  1060217200,
]

test("bridges: on Lunigiana whoever crosses a road bridge, by any way on and off, either side, walks on its deck and through no railing, but at the known limits", () => {
  const { walked, faults, ways, stopped } = faultsOver(bridgeWalks())
  assert.ok(walked > 3000, `${walked} walks`)
  assert.deepEqual(ways, KNOWN, `${faults.length} of ${walked} walks:\n${faults.join("\n")}`)
  // A wall beside the road stops them, where in the game they turn back: 469 walks, 868 before.
  assert.ok(stopped.length < 500, `${stopped.length} walks stopped`)
})
