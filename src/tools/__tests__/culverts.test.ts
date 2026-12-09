import assert from "node:assert/strict"
import { test } from "node:test"

import { extractCulverts } from "../culverts.ts"
import { extractWater } from "../features.ts"
import type { V } from "../geometry.ts"
import { osmOf, whole } from "./osm-fixture.ts"

// Regression: the Torrente Teglia runs under Pontremoli's ridge in a culvert OSM maps as its own way
// (tunnel=culvert), which `extractWater` drops. The catchments burned the stream's two ends, the
// upstream one a pit 100 m deep: the priority flood filled the whole valley to the ridge's sill, 380 m,
// and D8 ran the Teglia's 26 km2 across the lake into its tributary's trench, which read them as its
// own at its mouth (issue #24). The culverts the build drops are burned in the catchments, so the
// water goes on through them.
test("extractCulverts: the culverts extractWater drops under ground 10 m over their upstream end, but those `open` says run in the open", () => {
  const osm = osmOf([
    { waterway: "stream", tunnel: "culvert" },
    { waterway: "stream", tunnel: "culvert", name: "Canale di Campiglia" },
    { waterway: "stream" },
    { waterway: "river", tunnel: "culvert", name: "Fiume" },
    { waterway: "stream", tunnel: "culvert", name: "Rio" },
  ])
  const open = (pts: ReadonlyArray<V>) => pts[0]!.y > 5 && pts[0]!.y < 15
  // The ground rises 20 m along every way but the river's (y 30), and 9 m along the Rio's (y 40): an
  // embankment, not a hill.
  const ground = (x: number, y: number) => {
    const way = Math.round(y / 10)
    return way === 3 ? 0 : x > 25 ? (way === 4 ? 9 : 20) : 0
  }
  const culverts = extractCulverts(osm, ground, open, [(pts) => [{ pts: [...pts], from: 0 }]])
  assert.deepEqual(
    culverts.map((c) => [c.id, c.kind]),
    [[1, "stream"]],
  )
  assert.deepEqual(
    extractWater(osm, () => 0, whole, open).map((w) => w.id),
    [2, 3],
  )
})
