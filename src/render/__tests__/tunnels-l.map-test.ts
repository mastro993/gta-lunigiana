import assert from "node:assert/strict"
import { test } from "node:test"

import { useDiskMap } from "../../sim/map/source.ts"
import { skipUnbuilt, TEST_MAPS } from "../../tools/__tests__/test-maps.ts"

// Map check (pnpm test:map), on the L test region (`lunigiana-l`): this process loads it from
// test-maps/ (`pnpm maps` builds it); without the build the check is skipped, but in CI, which
// builds it, a missing build fails.
const [NAME, URL_L] = TEST_MAPS.find(([name]) => name === "the L")!
const skip = skipUnbuilt(NAME, URL_L)
if (skip === false) useDiskMap(URL_L)
const chunkCut = skip === false ? await import("./chunk-cut.ts") : undefined
const checks = skip === false ? await import("./tunnel-checks.ts") : undefined

test(
  "the L: every road in a tunnel drawn at its floor, its bore under the hill along both sides, a portal or a head wall clear of every other road at every mouth the hill stands over, else a reason by geometry for none, the roads at grade round each mouth over the terrain and their painted lines over them, its chunks as a whole-map build cuts them",
  { skip },
  () => {
    const whole = chunkCut!.wholeVectors()
    checks!.checkTunnelChunks(whole)
    assert.deepEqual(checks!.checkTunnels(whole), {
      tunnels: 7,
      passages: 1,
      metres: 194,
      // The profiles' bounds across a crossing's carriageway and at a deck's ends (road-levels.ts)
      // and the motorways' grade fitted unrelaxed (ROAD_PASSES) moved the bores' bend samples (+1);
      // Equi Terme's footway underpass 1133296350 now rises to its approach 1306844336 at 264.2 m (it
      // ended 1.7 m under it, at 262.9) (+4). 650 -> 655 wall triangles. A mouth holding at its floor
      // the corners behind it of the cells its approach's carriageway runs in (issue #20) cuts the
      // bores' walls where the ground over their first metres is lower: 645. The terrain brought
      // under the at-grade carriageways (issue #211) lowers the hill over a bore where such a road
      // runs over it: 643. The railway's bends laid as curves move the ground over its bores: 640.
      // So do the roads': 636.
      // The walls rise to ROOF over the road, meet at the mitre of each bend and are cut where the floor goes level (bores.ts): 671.
      walls: 671,
      mouths: 12,
      portals: 3,
      heads: 0,
      buried: 0,
      housed: 1,
      low: 8,
      crowded: 0,
    })
  },
)
