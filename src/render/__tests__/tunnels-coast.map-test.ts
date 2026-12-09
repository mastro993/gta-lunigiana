import assert from "node:assert/strict"
import { test } from "node:test"

import { COAST_SPOTS, inCoast } from "../../tools/__tests__/coast-map.ts"
import { vectorsAround } from "../testing.ts"
import { checkTunnels } from "./tunnel-checks.ts"

// Map check (pnpm test:map), on the shipped map's coast (`COAST`, tools/__tests__/coast-map.ts): the
// roads, buildings and rivers of its nine tiles, the tunnels lying wholly 100 m in from its edge
// (the chunks a whole build is compared with reach 60 m round each, and the window ends there). It
// was the coast test region's until it retired with part 5 (#21). The underpass under the A12 by
// the east edge has a head wall at its north mouth and none at its south one, where the road out
// turns 43° and climbs across the wall's side ("crowded"); the footway under Via Togliatti at Luni
// lies under ground too low for one at both ends. Of the 11 tunnels, 5 lie in the test region's box
// (206359950, 757275375, 800759016, 816880273, 816881112: its sixth is not within the inset) and 6
// beyond it: three tracks of 25–28 m (204103253, 204103382, 204103645) between (−10902, −10265) and
// (−10430, −10630) and three footway passages of 4, 14 and 30 m round (−9012, −10955) (1574024310,
// 1574024311, 1574024313), each drawn at its floor with its mouths' head walls clear of every road
// (the 4 more mouths take the 4 more heads).

test("the coast: every road in a tunnel drawn at its floor, its bore under the hill along both sides, a portal or a head wall clear of every other road at every mouth the hill stands over, else a reason by geometry for none, the roads at grade round each mouth over the terrain and their painted lines over them, its chunks as a whole-map build cuts them", () => {
  assert.deepEqual(
    checkTunnels(vectorsAround(COAST_SPOTS, 999), (x, y) => inCoast({ x, y }, 100)),
    {
      tunnels: 11,
      passages: 7,
      metres: 177,
      // 389 samples of the bores' walls (226 on the 6 of the retired test region: the profiles' bounds
      // across a crossing's carriageway and at a deck's ends and the paths' approaches moved a
      // bore's bend sample there, 225 -> 226).
      walls: 389,
      mouths: 8,
      portals: 0,
      heads: 5,
      buried: 0,
      housed: 0,
      low: 2,
      crowded: 1,
    },
  )
})
