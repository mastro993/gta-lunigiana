// Every road at grade of every built region (Lunigiana, Cesena and the test regions): no terrain
// stands more than TOLERANCE over its profile inside its carriageway. The game reads the terrain's
// mesh under every wheel and never lets a road dip under it (`roadZ` in ground-model.ts), so a
// bank's corner node left in the blend beside a narrow road lifts one side of the vehicle on it:
// Via Canossa's 5 m carriageway near (−15615, 14412) stood 0.18–0.41 m under the terrain 1–2 m
// off its centreline and overturned a tractor at 4 m/s, and the SR445's 7 m one near (−311, 3772)
// and (−414, 3862) up to 0.46 m over it (issue #211).
import assert from "node:assert/strict"
import { test } from "node:test"

import { latticeGround } from "../../../tools/build-ground.ts"
import { REGIONS } from "./regions.ts"
import { type Lift, liftsOver, TOLERANCE } from "./road-lifts.ts"

/**
 * The roads where one side of the carriageway still stands over the other by more than TOLERANCE
 * (issue #211), by region and OSM id, and the most (m) each may: the farm tracks, service
 * roads and a few unclassified ones of Lunigiana and Cesena the bank cap does not reach, where the terrain tilts across the
 * carriageway by a neighbour's claim (another track's or road's core) or by the road's own
 * other leg, within 2 m of the line. The test fails when one is fixed, to drop it from here, and
 * when one rises past its bound.
 */
const KNOWN: Readonly<Record<string, Readonly<Record<number, number>>>> = {
  lunigiana: {
    85957127: 0.6,
    75134254: 0.45,
    169449682: 0.4,
    230906659: 0.4,
    93721118: 0.4,
    34625970: 0.4,
    226916337: 0.35,
    85526655: 0.35,
  },
  cesena: { 386523128: 0.4, 241613748: 0.35, 767334018: 0.35 },
}

for (const [region, read, skip] of REGIONS)
  test(
    `road edges: on ${region}, no terrain stands more than ${TOLERANCE} m over a road's profile inside its carriageway, but for the known limits`,
    { skip },
    () => {
      const map = read()
      const terrain = latticeGround(map.heightmap, (n) => map.heightmap.data[n]!).terrainZ
      const lifts = liftsOver(map.roads, map.rail, map.water, terrain)
      const known = KNOWN[region] ?? {}
      const line = (l: Lift) =>
        `${l.road.cls} ${l.road.id} (${l.road.w} m) +${l.by.toFixed(2)} m at ${l.x.toFixed(0)}, ${l.y.toFixed(0)}`
      const lines = lifts
        .filter((l) => l.by > (known[l.road.id] ?? 0))
        .toSorted((a, b) => b.by - a.by)
        .slice(0, 50)
        .map(line)
      assert.deepEqual(
        lines,
        [],
        `${lifts.length} roads have terrain over their profile, or one known past its bound; the worst:\n${lines.join("\n")}`,
      )
      const fixed = Object.keys(known).filter((id) => !lifts.some((l) => String(l.road.id) === id))
      assert.deepEqual(
        fixed,
        [],
        `these roads have no terrain over their profile now: drop them from KNOWN`,
      )
    },
  )
