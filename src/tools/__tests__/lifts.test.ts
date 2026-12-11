import assert from "node:assert/strict"
import { test } from "node:test"

import { fromLocal, pointInRing } from "../geometry.ts"
import {
  builtNear,
  extractLifts,
  LIFT_CUT_WIDTHS,
  liftCuts,
  liftLines,
  PYLON_SPACING,
  STATION_ROOM,
} from "../lifts.ts"
import type { Osm, Tags } from "../osm.ts"

/** A way `id` through the local points `pts` with `tags`; a point's tags (a pylon's, a station's) come third. */
type Way = readonly [id: string, pts: ReadonlyArray<readonly [number, number, Tags?]>, tags: Tags]
const osmOf = (ways: ReadonlyArray<Way>): Osm => {
  const nodes: Osm["nodes"] = new Map(),
    out: Osm["ways"] = new Map()
  for (const [id, pts, tags] of ways) {
    const nds = pts.map(([x, y, nodeTags], k) => {
      const [lat, lon] = fromLocal(x, y)
      nodes.set(`${id}:${k}`, { id: `${id}:${k}`, lat, lon, tags: nodeTags ?? {} })
      return `${id}:${k}`
    })
    out.set(id, { id, nds, tags })
  }
  return { nodes, ways: out, relations: new Map() }
}
const anywhere = { inside: () => true, built: () => false }
const PYLON = { aerialway: "pylon" }

test("a chair lift's pylons stand at its OSM pylon nodes, its stations at its ends", () => {
  const osm = osmOf([
    [
      "10",
      [
        [0, 0, { aerialway: "station" }],
        [70, 10, PYLON],
        [150, 20, PYLON],
        [260, 30, PYLON],
        [400, 40, { aerialway: "station" }],
      ],
      { aerialway: "chair_lift", name: "Fabei" },
    ],
  ])
  const [lift] = extractLifts(osm, anywhere)
  assert.equal(lift!.kind, "chair_lift")
  assert.equal(lift!.id, 10)
  assert.equal(lift!.name, "Fabei")
  assert.deepEqual(lift!.pts, [0, 0, 70, 10, 150, 20, 260, 30, 400, 40])
  assert.deepEqual(lift!.stations, [true, true])
})

test("a lift with no pylon nodes gets pylons spaced evenly along it, never farther apart than PYLON_SPACING", () => {
  const osm = osmOf([
    [
      "11",
      [
        [0, 0],
        [645, 0],
      ],
      { aerialway: "platter" },
    ],
  ])
  const [lift] = extractLifts(osm, anywhere)
  const pts = lift!.pts
  assert.ok(pts.length / 2 > 3)
  const gaps = Array.from({ length: pts.length / 2 - 1 }, (_, k) => pts[2 * k + 2]! - pts[2 * k]!)
  assert.ok(
    gaps.every((g) => g > 0 && g <= PYLON_SPACING.tow),
    gaps.join(", "),
  )
  assert.ok(Math.max(...gaps) - Math.min(...gaps) < 0.2)
  assert.equal(pts.at(-2), 645)
  // its bends are pylons too
  const bent = osmOf([
    [
      "12",
      [
        [0, 0],
        [30, 0],
        [30, 30],
      ],
      { aerialway: "platter" },
    ],
  ])
  assert.deepEqual(extractLifts(bent, anywhere)[0]!.pts, [0, 0, 30, 0, 30, 30])
})

test("a magic carpet is its two ends alone, with no pylon", () => {
  const osm = osmOf([
    [
      "13",
      [
        [0, 0],
        [20, 0],
        [75, 0],
      ],
      { aerialway: "magic_carpet" },
    ],
  ])
  assert.deepEqual(extractLifts(osm, anywhere)[0]!.pts, [0, 0, 75, 0])
})

test("every drawn aerialway kind is a lift; a zip line, a goods lift, an untyped way and a pylon way are not", () => {
  const kinds = [
    "chair_lift",
    "gondola",
    "cable_car",
    "mixed_lift",
    "drag_lift",
    "t-bar",
    "j-bar",
    "platter",
    "rope_tow",
    "magic_carpet",
  ]
  const ways: Array<Way> = [...kinds, "zip_line", "goods", "yes", "pylon"].map((aerialway, k) => [
    `${k + 1}`,
    [
      [0, 10 * k],
      [100, 10 * k],
    ],
    { aerialway },
  ])
  assert.deepEqual(
    extractLifts(osmOf(ways), anywhere).map((l) => l.kind),
    kinds,
  )
})

test("a lift with an end outside the play area is left out, and a station is not drawn where a building stands by its end", () => {
  const osm = osmOf([
    [
      "14",
      [
        [0, 0],
        [300, 0],
      ],
      { aerialway: "chair_lift" },
    ],
  ])
  assert.equal(extractLifts(osm, { inside: (x) => x < 200, built: () => false }).length, 0)
  const [lift] = extractLifts(osm, { inside: () => true, built: (x) => x > 250 })
  assert.deepEqual(lift!.stations, [true, false])
})

test("builtNear: a building's outline within the room of a point, or the point inside it", () => {
  const house = [100, 100, 110, 100, 110, 108, 100, 108]
  const built = builtNear([house])
  assert.ok(built(105, 104), "inside")
  assert.ok(built(110 + STATION_ROOM - 0.5, 104), "just within the room")
  assert.ok(!built(110 + STATION_ROOM + 0.5, 104), "just beyond it")
  assert.ok(!built(0, 0))
  // deep inside a big one, farther than the room from every wall
  assert.ok(builtNear([[0, 0, 60, 0, 60, 60, 0, 60]])(30, 30))
})

test("a lift's cut is a piste band along its drawn line, as wide as its shape's measured lane", () => {
  // a ropeway with a pylon node, a platter with none (its pylons are spaced) and a carpet, 100 m apart
  const osm = osmOf([
    [
      "20",
      [
        [0, 0],
        [150, 0, PYLON],
        [300, 0],
      ],
      { aerialway: "chair_lift" },
    ],
    [
      "21",
      [
        [0, 100],
        [300, 100],
      ],
      { aerialway: "platter" },
    ],
    [
      "22",
      [
        [0, 200],
        [75, 200],
      ],
      { aerialway: "magic_carpet" },
    ],
  ])
  const cuts = liftCuts(liftLines(osm, () => true))
  assert.equal(cuts.length, 3)
  assert.ok(cuts.every((a) => a.kind === "piste" && a.name === undefined))
  const rows = [
    [0, 0, 300, LIFT_CUT_WIDTHS.ropeway],
    [0, 100, 300, LIFT_CUT_WIDTHS.tow],
    [0, 200, 75, LIFT_CUT_WIDTHS.carpet],
  ] as const
  rows.forEach(([x, y, len, width], k) => {
    const ring = cuts[k]!.rings[0]!
    assert.ok(pointInRing(x + len / 2, y, ring), "on the line")
    assert.ok(pointInRing(x + len / 2, y + width / 2 - 0.2, ring), "inside its edge")
    assert.ok(!pointInRing(x + len / 2, y + width / 2 + 0.2, ring), "outside its edge")
    assert.ok(!pointInRing(x + len / 2, y - width / 2 - 0.2, ring), "outside its other edge")
  })
})

test("no cut is made under a lift that is not drawn (an end outside the play area)", () => {
  const osm = osmOf([
    [
      "23",
      [
        [0, 0],
        [300, 0],
      ],
      { aerialway: "chair_lift" },
    ],
  ])
  assert.deepEqual(liftCuts(liftLines(osm, (x) => x < 200)), [])
})
