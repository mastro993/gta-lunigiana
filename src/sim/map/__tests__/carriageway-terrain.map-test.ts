import assert from "node:assert/strict"
import { test } from "node:test"

// Inside every at-grade road's carriageway on every built region (Lunigiana, Cesena and the test
// regions), the terrain stands over the road's level by no more than its rounding: every wheel reads
// the terrain there, since an at-grade road never dips under it (`roadZ` in ground-model.ts), and a
// vehicle with one side on a lump rides up onto it. Cored at max(w / 2 + 2.3, 3) m alone, each cell
// the carriageway's edge crossed kept its outer corner in the blend back to the terrain, on a bank
// well over the road: Via Canossa's ground stood 0.4 m over its centreline 2 m out, and a tractor on
// its lane overturned there at 4 m/s as at 8 (issue #211).
import { Ops } from "@typeonce/ritmo-math"

import { wholeMap } from "../../../tools/map-file.ts"
import { segDist2 } from "../../collide.ts"
import { atGradeRoad, type Rise, terrainOverCarriageways } from "./carriageway-terrain.ts"
import { REGIONS } from "./regions.ts"

/**
 * How far the terrain may stand over a road's level, m: the build brings the mesh under each road
 * as it ships, then rounds each node it lowered to the decimetre the grid ships in, 0.05 m at most
 * (`lidCarriageways` in src/tools/carriageway-lid.ts), and a millimetre for the arithmetic.
 */
const OVER = 0.051

const line = (r: Rise) =>
  `${r.cls} ${r.id} (w ${r.w}): ${r.rise.toFixed(2)} m over at ${r.x.toFixed(1)},${r.y.toFixed(1)}`

for (const [region, read, skip] of REGIONS)
  test(
    `carriageway terrain: on ${region}, no terrain stands more than ${OVER} m over an at-grade road's level inside its carriageway`,
    { skip },
    () => {
      assert.deepEqual(terrainOverCarriageways(read(), OVER).map(line), [])
    },
  )

/** The issue's places on Lunigiana: a name, a point on the road and its class. */
const PLACES = [
  ["Via Canossa", -15615, 14412, "unclassified"],
  ["the SR445", -311, 3772, "primary"],
  ["the SR445's bend", -414, 3862, "primary"],
] as const

test("carriageway terrain: on lunigiana, the terrain stands no higher than the road across Via Canossa and the SR445's bend, where it overturned vehicles", () => {
  const map = wholeMap()
  for (const [name, x, y, cls] of PLACES) {
    assert.ok(
      map.roads.some(
        (r) =>
          atGradeRoad(r) &&
          r.cls === cls &&
          r.z.some((_, i) =>
            i + 1 < r.z.length
              ? segDist2(
                  x,
                  y,
                  r.pts[2 * i]!,
                  r.pts[2 * i + 1]!,
                  r.pts[2 * i + 2]!,
                  r.pts[2 * i + 3]!,
                ).d2 <=
                (r.w / 2) ** 2
              : false,
          ),
      ),
      `no ${cls} road at grade holds ${name}'s point`,
    )
    assert.deepEqual(
      terrainOverCarriageways(map, OVER, (px, py) => Ops.hypot(px - x, py - y) < 20).map(line),
      [],
      name,
    )
  }
})
