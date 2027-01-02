import assert from "node:assert/strict"
import { test } from "node:test"

import { bridgeWalks, faultsOver } from "./bridge-walks.ts"

// Map check (pnpm test:map) on every road bridge of Lunigiana people walk (issue #478); bridge-walks-cesena.map-test.ts loads
// Cesena. Regression: people walked 0.8 m past the carriageway's edge, outside the railings and past the deck as drawn.
/**
 * The bridges (OSM ways) where a walk still goes wrong (docs/gameplay/footing.md, Onto a deck beside its end): 45 of 3,788 walks. In 26
 * the ground beside the bridge's end passes under its deck, in 13 they step off a wall or a bank beside the road before it. On 198285518
 * three come off the track 1484303635 by its verge, which crosses the 2 m of railing between the track and the deck's end: they always
 * did, unseen while the map held no wall there (issue #488). Nearly all the others did when people kept to the verge too, when 556
 * walks went under a deck and 316 fell. On 85995759 at Pontremoli one walks off the road's verge onto the deck of the rail bridge
 * 85995805, which OSM draws 4.2 m from the middle of the 9 m road and which is on the road's level at its north end, and comes down
 * 2.0 m where the road has fallen away under it: a rail deck was no ground before.
 */
const KNOWN = [
  85995759, 87527666, 145099429, 145149015, 198285518, 285979342, 288112542, 301036802, 311360416,
  373093624, 373319164, 378584336, 552150113, 637503464, 653819475, 688918994, 689547596, 725782649,
  726184385, 797140381, 798008328, 798008332, 813936636, 814283875, 814808208, 977549487, 977549556,
  1064101884, 1110738108, 1147454165,
]

test("bridges: on Lunigiana whoever crosses a road bridge, by any way on and off, either side, walks on its deck and through no railing, but at the known limits", () => {
  const { walked, faults, ways, stopped } = faultsOver(bridgeWalks())
  assert.ok(walked > 3000, `${walked} walks`)
  assert.deepEqual(ways, KNOWN, `${faults.length} of ${walked} walks:\n${faults.join("\n")}`)
  // A wall beside the road stops them, where in the game they turn back: 469 walks, 868 before.
  assert.ok(stopped.length < 500, `${stopped.length} walks stopped`)
})
