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
  // tunnels inland. Counted on the map as built (2026-12-16).
  assert.deepEqual(checkTunnels(wholeVectors()), {
    tunnels: 336,
    passages: 125,
    metres: 13298,
    // The bank cap (issue #211) lowers the terrain beside the roads at grade round the mouths: 38742 -> 38049 wall triangles.
    walls: 38049,
    mouths: 374,
    portals: 31,
    heads: 66,
    buried: 5,
    housed: 130,
    low: 110,
    crowded: 32,
  })
})
