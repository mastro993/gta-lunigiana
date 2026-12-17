import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeVectors } from "./chunk-cut.ts"
import { checkTunnels } from "./tunnel-checks.ts"

// Map check (pnpm test:map), on Cesena: this process picks it on its first line
// (tunnels.map-test.ts checks Lunigiana).

test("Cesena: every road in a tunnel drawn at its floor, its bore under the hill along both sides, a portal or a head wall clear of every other road at every mouth the hill stands over, else a reason by geometry for none, the roads at grade round each mouth over the terrain and their painted lines over them, its chunks as a whole-map build cuts them", () => {
  // The whole region, from the Adriatic coast to Mercato Saraceno: the Secante's cut and cover and
  // the arcades of Cesena's centre, underpasses under the railways and the roads, and the hills'
  // tunnels inland. Counted on the map as built (2026-12-16). With the terrain brought under the
  // at-grade carriageways (issue #211), the hill over the bores where such a road runs over them
  // came down to it (walls 38742 -> 38662), and over the footway tunnel 984450800's mouth at
  // (16300.2, -22060.1), under the primary 25784269's carriageway 6 m from it, too low for a head
  // wall now (crowded 32 -> 31, low 110 -> 111).
  assert.deepEqual(checkTunnels(wholeVectors()), {
    tunnels: 336,
    passages: 125,
    metres: 13298,
    walls: 38662,
    mouths: 374,
    portals: 31,
    heads: 66,
    buried: 5,
    housed: 130,
    low: 111,
    crowded: 31,
  })
})
