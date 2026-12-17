// Every road at grade of every built region (Lunigiana, Cesena and the test regions): no terrain
// stands more than ROUNDING over its profile inside its carriageway. The game reads the terrain's
// mesh under every wheel and never lets a road dip under it (`roadZ` in ground-model.ts), so a
// bank's corner node left in the blend beside a narrow road lifts one side of the vehicle on it:
// Via Canossa's 5 m carriageway near (−15615, 14412) stood 0.18–0.41 m under the terrain 1–2 m
// off its centreline and overturned a tractor at 4 m/s, and the SR445's 7 m one near (−311, 3772)
// and (−414, 3862) up to 0.46 m over it (issue #211).
import assert from "node:assert/strict"
import { test } from "node:test"

import { latticeGround } from "../../../tools/build-ground.ts"
import { REGIONS } from "./regions.ts"
import { liftsOver, ROUNDING } from "./road-lifts.ts"

for (const [region, read, skip] of REGIONS)
  test(
    `road edges: on ${region}, no terrain stands more than ${ROUNDING} m over a road's profile inside its carriageway`,
    { skip },
    () => {
      const map = read()
      const terrain = latticeGround(map.heightmap, (n) => map.heightmap.data[n]!).terrainZ
      const lifts = liftsOver(map.roads, terrain)
      const lines = lifts
        .toSorted((a, b) => b.by - a.by)
        .slice(0, 50)
        .map(
          (l) =>
            `${l.road.cls} ${l.road.id} (${l.road.w} m) +${l.by.toFixed(2)} m at ${l.x.toFixed(0)}, ${l.y.toFixed(0)}`,
        )
      assert.deepEqual(
        lines,
        [],
        `${lifts.length} roads have terrain over their profile; the worst:\n${lines.join("\n")}`,
      )
    },
  )
