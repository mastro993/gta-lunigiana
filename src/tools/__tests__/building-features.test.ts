import assert from "node:assert/strict"
import { test } from "node:test"

import type { Claim } from "../building-evidence.ts"
import { extractBuildings } from "../building-features.ts"
import type { SurveyBuilding } from "../ctr.ts"
import { fromLocal } from "../geometry.ts"
import type { Osm, Tags } from "../osm.ts"

/** An OSM extract of closed ways round squares (`x`, `y` their south-west corner) and points, ids from 1. */
const extract = (
  squares: ReadonlyArray<readonly [x: number, y: number, side: number, tags: Tags]>,
  points: ReadonlyArray<readonly [x: number, y: number, tags: Tags]> = [],
): Osm => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  const node = (id: string, x: number, y: number, tags: Tags = {}) => {
    const [lat, lon] = fromLocal(x, y)
    osm.nodes.set(id, { id, lat, lon, tags })
    return id
  }
  squares.forEach(([x, y, side, tags], k) => {
    const ring = [
      node(`${k}a`, x, y),
      node(`${k}b`, x + side, y),
      node(`${k}c`, x + side, y + side),
      node(`${k}d`, x, y + side),
    ]
    osm.ways.set(`${k + 1}`, { id: `${k + 1}`, nds: [...ring, ring[0]!], tags })
  })
  points.forEach(([x, y, tags], k) => node(`p${k}`, x, y, tags))
  return osm
}
const unit = (id: number, claim: Claim, x: number, y: number, side = 8): SurveyBuilding => ({
  id,
  claim,
  outer: [x, y, x + side, y, x + side, y + side, x, y + side],
})
/** Each building's evidence by id. */
const evidence = (osm: Osm, buildings: ReadonlyArray<SurveyBuilding> = []) => {
  const { held, beyond } = extractBuildings(osm, { buildings, roadAreas: [], mapped: [] })
  return new Map([...held, ...beyond].map((b) => [b.id, b.evidence]))
}

test("a surveyed unit reads the tags of the OSM footprint it stands in after its own claim, but a named use another unit there claims itself", () => {
  const osm = extract([
    [0, 0, 20, { building: "yes", amenity: "townhall" }],
    [40, 0, 20, { building: "church" }],
  ])
  const found = evidence(osm, [
    unit(-1, "civic", 6, 6),
    unit(-2, "worship", 41, 1),
    unit(-3, "home", 51, 11),
  ])
  assert.deepEqual(found.get(-1)?.claims, ["civic", "town-hall"])
  assert.deepEqual(found.get(-2)?.claims, ["worship"])
  assert.deepEqual(found.get(-3)?.claims, ["home"]) // a house by the church the survey maps
})

test("a point of interest is of the building that holds it, else of the nearest within 10 m; of two signs the first in the signs' order stands", () => {
  const osm = extract(
    [
      [0, 0, 10, { building: "yes" }],
      [30, 0, 10, { building: "yes", shop: "bakery" }],
      [100, 0, 10, { building: "yes" }],
    ],
    [
      [5, 5, { amenity: "police" }],
      [22, 5, { amenity: "pharmacy" }], // 12 m off the first, 8 m off the second
      [121, 5, { amenity: "bank" }], // 11 m off the third
    ],
  )
  const found = evidence(osm)
  assert.deepEqual(found.get(1), { claims: ["home", "police"] })
  assert.deepEqual(found.get(2), { claims: ["home"], sign: "pharmacy" })
  assert.deepEqual(found.get(3), { claims: ["home"] })
})

// Sarzana's Fortezza Firmafede: OSM tags its walls `historic=castle` with no building tag, round a
// dozen of the NC5's units, which stood as houses.
test("the buildings inside a castle's grounds OSM draws as no building are the castle's, those outside are not", () => {
  const osm = extract([
    [0, 0, 60, { historic: "castle" }],
    [70, 0, 10, { building: "yes" }],
  ])
  const found = evidence(osm, [unit(-1, "home", 10, 10), unit(-2, "worship", 30, 30)])
  assert.deepEqual(found.get(-1)?.claims, ["home", "castle"])
  assert.deepEqual(found.get(-2)?.claims, ["worship", "castle"]) // its chapel stays one: the survey's named use comes first
  assert.deepEqual(found.get(2)?.claims, ["home"])
})

// Regression: the NC5's greenhouse 248082_2406814, by the Fortezza Firmafede's walls, stood as a 10 m castle.
test("a greenhouse, a silo or a transformer cabin inside a castle's grounds is not the castle's", () => {
  const osm = extract([[0, 0, 60, { historic: "castle" }]])
  const structures = ["greenhouse", "silo", "substation"] as const
  const found = evidence(
    osm,
    structures.map((claim, k) => unit(-1 - k, claim, 5 + 15 * k, 10)),
  )
  assert.deepEqual(
    structures.map((_, k) => found.get(-1 - k)?.claims),
    structures.map((claim) => [claim]),
  )
})
