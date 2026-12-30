import assert from "node:assert/strict"
import { test } from "node:test"

import { extractCityWalls } from "../city-walls.ts"
import type { Tags } from "../osm.ts"
import { osmOf, whole } from "./osm-fixture.ts"

test("extractCityWalls: a city wall takes OSM's height or the default; an archaeological site's outline and other barriers are none", () => {
  const walls = extractCityWalls(
    osmOf([
      { barrier: "city_wall", height: "6" },
      { barrier: "city_wall" },
      { barrier: "city_wall", height: "unknown" },
      { barrier: "city_wall", historic: "archaeological_site" },
      { barrier: "wall", height: "2" },
    ]),
    whole,
  )
  assert.deepEqual(walls, [
    { kind: "city_wall", height: 6, pts: [0, 0, 50, 0] },
    { kind: "city_wall", height: 4, pts: [0, 10, 50, 10] },
    { kind: "city_wall", height: 4, pts: [0, 20, 50, 20] },
  ])
})

test("extractCityWalls: a gate, a sally port or an entrance on the wall opens it 1.2 m either side; any other node leaves it whole", () => {
  const openedBy = (tags: Tags) => {
    const osm = osmOf([{ barrier: "city_wall" }]),
      end = osm.nodes.get("0:1")!
    osm.nodes.set("0:1", { ...end, tags })
    return extractCityWalls(osm, whole)[0]!.pts
  }
  for (const tags of [
    { barrier: "gate" },
    { barrier: "sally_port" },
    { entrance: "main" },
    { historic: "city_gate" },
  ] as ReadonlyArray<Tags>) {
    // It ends at the last free 0.25 m sample, rounded to 0.1 m.
    const gap = 50 - openedBy(tags).at(-2)!
    assert.ok(gap >= 1.2 && gap <= 1.2 + 0.3 + 1e-9, `${JSON.stringify(tags)} opens ${gap} m`)
  }
  assert.deepEqual(openedBy({ highway: "street_lamp" }), [0, 0, 50, 0])
})
