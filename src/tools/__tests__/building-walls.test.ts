import assert from "node:assert/strict"
import { test } from "node:test"

import { frontsOn, sharedWalls } from "../building-walls.ts"
import type { RoadF } from "../features.ts"

/** A box's outline, counter-clockwise from its south-west corner: edges 0 south, 1 east, 2 north, 3 west. */
const box = (x: number, y: number, w: number, d: number) => [x, y, x + w, y, x + w, y + d, x, y + d]
const road = (pts: ReadonlyArray<readonly [number, number]>, over: Partial<RoadF> = {}): RoadF => ({
  id: 1,
  cls: "residential",
  w: 5,
  surface: "asphalt",
  private: false,
  pts: pts.map(([x, y]) => ({ x, y })),
  ...over,
})

test("sharedWalls: the edges a neighbour covers half of, up to 0.3 m off, and the length each pair shares", () => {
  const [wide, narrow, apart, corner] = sharedWalls([
    { id: 1, outer: box(0, 0, 10, 10) },
    { id: 2, outer: box(10.2, 0, 6, 4) }, // 4 m of the first's 10 m east wall
    { id: 3, outer: box(0, 10.5, 10, 5) }, // half a metre off the first's north wall
    { id: 4, outer: box(-5, -5, 5, 5) }, // touches the first at a corner
  ])
  assert.deepEqual(wide, { edges: [], with: new Map([[2, 4]]) }) // it keeps the windows of its longer wall
  assert.deepEqual(narrow, { edges: [3], with: new Map([[1, 4]]) })
  assert.deepEqual(apart, { edges: [], with: new Map() })
  assert.deepEqual(corner, { edges: [], with: new Map() })
})

test("sharedWalls: two neighbours cover a wall together; pieces of one footprint are one building; a house in another's court shares the court's wall", () => {
  const [long] = sharedWalls([
    { id: 1, outer: box(0, 0, 10, 8) },
    { id: 2, outer: box(0, 8, 4, 4) },
    { id: 3, outer: box(4, 8, 4, 4) },
  ])
  assert.deepEqual(long!.edges, [2])
  const cut = sharedWalls([
    { id: 1, outer: box(0, 0, 10, 8) },
    { id: 1, outer: box(10, 0, 10, 8) },
  ])
  assert.deepEqual(
    cut.map((s) => s.edges),
    [[], []],
  )
  // The hole winds clockwise, as the build's do.
  const [, inner] = sharedWalls([
    { id: 1, outer: box(0, 0, 20, 20), holes: [[5, 5, 5, 15, 15, 15, 15, 5]] },
    { id: 2, outer: box(5, 5, 4, 4) },
  ])
  assert.deepEqual(inner!.edges, [0, 3])
})

test("frontsOn: the unshared edge facing the nearest road within 30 m; none on a bore, a motorway or a road farther off", () => {
  const south = road([
      [-50, -6],
      [50, -6],
    ]),
    east = road([
      [30, -50],
      [30, 50],
    ]),
    house = box(0, 0, 10, 8)
  const front = frontsOn([south, east])(house, []),
    back = frontsOn([south, east])(house, [0])
  assert.deepEqual([front?.edge, front?.road], [0, south])
  assert.deepEqual([back?.edge, back?.road], [1, east])
  assert.equal(frontsOn([south])(house, [0]), undefined)
  assert.equal(frontsOn([{ ...south, tunnel: true }])(house, []), undefined)
  assert.equal(frontsOn([{ ...south, cls: "motorway" }])(house, []), undefined)
  assert.equal(
    frontsOn([
      road([
        [-50, -31],
        [50, -31],
      ]),
    ])(house, []),
    undefined,
  )
})

test("frontsOn: of the walls along the nearest road, a step of a metre apart or less, the longest", () => {
  // South walls 3 m at y 0 and 7 m at y 0.5, over a road along y −6.
  const stepped = [0, 0, 3, 0, 3, 0.5, 10, 0.5, 10, 8, 0, 8]
  const south = road([
    [-50, -6],
    [50, -6],
  ])
  assert.equal(frontsOn([south])(stepped, [])?.edge, 2)
})

// Regression: once a path kept OSM's name alone (#376), the homes facing Sarzana's sidewalks along
// Viale della Pace and Cesena's cycleway along Viale Giovanni Bovio stood on no named street, and 23
// lost their shop fronts; Cesena's 185181630 faces its sidewalk's corner by Via Niccolò Machiavelli.
test("frontsOn: a front on an unnamed path stands on the named street the path runs beside; not on one across it or out of reach", () => {
  const house = box(0, 0, 10, 8),
    sidewalk = road(
      [
        [-50, -3],
        [50, -3],
      ],
      { id: 2, cls: "path", w: 2 },
    ),
    along = (y: number) =>
      road(
        [
          [-50, y],
          [50, y],
        ],
        { name: "Via Roma" },
      )
  const front = frontsOn([sidewalk, along(-9)])(house, [])
  assert.deepEqual([front?.edge, front?.road, front?.street], [0, sidewalk, "Via Roma"])
  // A sidewalk turning the street's corner where the front faces it, its leg across the street drawn first.
  const corner = road(
    [
      [5, -50],
      [5, -3],
      [-50, -3],
    ],
    { id: 2, cls: "path", w: 2 },
  )
  assert.equal(frontsOn([corner, along(-9)])(house, [])?.street, "Via Roma")
  assert.equal(frontsOn([sidewalk])(house, [])?.street, undefined)
  assert.equal(frontsOn([sidewalk, along(-16)])(house, [])?.street, undefined)
  // A street across the path's end, as at a crossing.
  const across = road(
    [
      [16, -50],
      [16, 50],
    ],
    { name: "Via Roma" },
  )
  assert.equal(frontsOn([sidewalk, across])(house, [])?.street, undefined)
  // A named path and a named road are their own streets; an unnamed road beside one is not a path.
  assert.equal(
    frontsOn([{ ...sidewalk, name: "Via Buca" }, along(-9)])(house, [])?.street,
    "Via Buca",
  )
  assert.equal(frontsOn([along(-3)])(house, [])?.street, "Via Roma")
  assert.equal(frontsOn([{ ...sidewalk, cls: "service" }, along(-9)])(house, [])?.street, undefined)
})
