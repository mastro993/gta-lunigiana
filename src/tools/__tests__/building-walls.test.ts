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
test("frontsOn: a front on a path with no name stands on the street the path runs beside, round its corners too; not on one across it or out of reach", () => {
  const house = box(0, 0, 10, 8),
    path = (pts: ReadonlyArray<readonly [number, number]>, id = 2) =>
      road(pts, { id, cls: "path", w: 2 }),
    sidewalk = path([
      [-50, -3],
      [50, -3],
    ]),
    // A street along y, Via Roma unless `over` says otherwise.
    along = (y: number, over?: Partial<RoadF>) =>
      road(
        [
          [-50, y],
          [50, y],
        ],
        over ?? { name: "Via Roma" },
      ),
    streetOf = (roads: ReadonlyArray<RoadF>) => frontsOn(roads)(house, [])?.street
  const front = frontsOn([sidewalk, along(-9)])(house, [])
  assert.deepEqual([front?.edge, front?.road, front?.street?.name], [0, sidewalk, "Via Roma"])
  // A sidewalk turning the street's corner where the front faces it, its leg across the street drawn
  // first: as one way, as a ring that closes there, and as two ways that meet there.
  const corners = [
    [
      path([
        [5, -50],
        [5, -3],
        [-50, -3],
      ]),
    ],
    [
      path([
        [5, -3],
        [5, -50],
        [-50, -50],
        [-50, -3],
        [5, -3],
      ]),
    ],
    [
      path([
        [5, -50],
        [5, -3],
      ]),
      path(
        [
          [5, -3],
          [-50, -3],
        ],
        3,
      ),
    ],
  ]
  for (const corner of corners) assert.equal(streetOf([...corner, along(-9)])?.name, "Via Roma")
  // A street with no name is the sidewalk's street too, a home behind one on a main road on it; but a
  // named street within reach outranks it, as beyond a lane or a car park's aisle along the sidewalk.
  assert.equal(streetOf([sidewalk, along(-9, { cls: "tertiary" })])?.cls, "tertiary")
  assert.equal(streetOf([sidewalk, along(-5, { cls: "service" }), along(-11)])?.name, "Via Roma")
  assert.equal(streetOf([sidewalk]), undefined)
  assert.equal(streetOf([sidewalk, along(-16)]), undefined)
  // A street across the path's end, as at a crossing.
  const across = road(
    [
      [16, -50],
      [16, 50],
    ],
    { name: "Via Roma" },
  )
  assert.equal(streetOf([sidewalk, across]), undefined)
  // A named path is its own street, but a trail number given as its name is no name.
  assert.equal(streetOf([{ ...sidewalk, name: "Via Buca" }, along(-9)])?.name, "Via Buca")
  for (const code of ["291", "37B", "V1"])
    assert.equal(streetOf([{ ...sidewalk, name: code }, along(-9)])?.name, "Via Roma")
  // A road that is not a path is its own street, named or not.
  assert.equal(streetOf([along(-3)])?.name, "Via Roma")
  const lane: RoadF = { ...sidewalk, cls: "service" }
  assert.equal(streetOf([lane, along(-9)]), lane)
})
