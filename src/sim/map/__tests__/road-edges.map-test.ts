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
 * The roads whose edge still has terrain over it (issue #211), by region and OSM id, each with
 * where: both still stand, 0.5–0.65 m over the carriageway on a flat bench, past what the build's
 * claims cover; the test fails when one is fixed, to drop it from here.
 */
const KNOWN: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  lunigiana: {
    34625970:
      "residential, a bench at 1193 m near (−28819, 24199): a node 0.65 m over its north edge",
    85957127:
      "track near (−14000, 7102): a node 1.1 m over the plateau its road leaves, 0.5 m over its edge",
  },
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
        .filter((l) => known[l.road.id] === undefined)
        .toSorted((a, b) => b.by - a.by)
        .slice(0, 50)
        .map(line)
      assert.deepEqual(
        lines,
        [],
        `${lifts.length} roads have terrain over their profile; the worst:\n${lines.join("\n")}`,
      )
      const fixed = Object.keys(known).filter((id) => !lifts.some((l) => String(l.road.id) === id))
      assert.deepEqual(
        fixed,
        [],
        `these roads have no terrain over their profile now: drop them from KNOWN`,
      )
    },
  )
