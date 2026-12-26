import assert from "node:assert/strict"
import { test } from "node:test"

import { coarseHeightAt } from "../../sim/map/coarse.ts"
import { ROAD_LIFT } from "../../sim/map/ground.ts"
import { MAP, type Road } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, nodeAt } from "../../sim/map/tiles.ts"
import { farTerrainY, groundY, terrainResident, terrainY, yOf } from "../ground.ts"
import { residentAround, vectorsAround } from "../testing.ts"
import { approachTo, assertBridgesCarry } from "./bridges.ts"

const hm = MAP.heightmap
/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }
/** The roads of the tiles within 2 km of it, in the map's order. */
const ROADS = vectorsAround([STATION], 2000).roads.items

test("terrainY hits the heightmap nodes (row 0 = south) and stays planar inside a triangle", () => {
  for (const [i, j] of [
    [0, 0],
    [10, 3],
    [200, 100],
    [479, 347],
    [300, 340],
  ] as const) {
    assert.ok(
      Math.abs(terrainY(hm.x0 + i * hm.cell, hm.y0 + j * hm.cell) - yOf(nodeAt(i, j) / 10)) < 1e-6,
    )
  }
  // South-east triangle of cell (100, 100): the centroid is the mean of its corners.
  const x = hm.x0 + 100 * hm.cell,
    y = hm.y0 + 100 * hm.cell,
    node = (i: number, j: number) => yOf(nodeAt(i, j) / 10)
  const mean = (node(100, 100) + node(101, 100) + node(101, 101)) / 3
  assert.ok(Math.abs(terrainY(x + (2 / 3) * hm.cell, y + (1 / 3) * hm.cell) - mean) < 1e-6)
})

test("farTerrainY is terrainY where the terrain is in memory and the coarse grid's height where not, even in a cell whose east nodes lie in a tile out", () => {
  // The last cell west of the x = 0 seam, by Monzone's station: its east nodes are tile 0_0's.
  const x = -1,
    y = 500
  residentAround([{ x, y }], 200)
  assert.equal(farTerrainY(x, y), terrainY(x, y))
  assert.equal(farTerrainY(100, y), terrainY(100, y))
  setTileSource(undefined)
  dropTile("0_0")
  try {
    assert.equal(terrainResident(-5, y), true, "a cell all in tile -1_0")
    assert.equal(farTerrainY(-5, y), terrainY(-5, y))
    assert.equal(terrainResident(x, y), false)
    assert.throws(() => terrainY(x, y), /map tile 0_0 not loaded/)
    assert.equal(farTerrainY(x, y), yOf(coarseHeightAt(x, y)))
    assert.equal(farTerrainY(100, y), yOf(coarseHeightAt(100, y)))
  } finally {
    setTileSource(tileFromDisk)
  }
})

test("groundY stands on a bridge deck from above and on the river bank from below", () => {
  const bridge = ROADS.find((r) => r.bridge === true && r.cls === "tertiary")!
  const x = (bridge.pts[0]! + bridge.pts[2]!) / 2,
    y = (bridge.pts[1]! + bridge.pts[3]!) / 2
  const deck = yOf((bridge.z[0]! + bridge.z[1]!) / 2) + ROAD_LIFT.tertiary
  assert.ok(
    Math.abs(groundY(x, y) - deck) < 0.5,
    "no previous height: the highest surface, the deck",
  )
  assert.ok(Math.abs(groundY(x, y, deck - 0.2) - deck) < 0.5, "already on the deck: stays there")
  assert.equal(
    groundY(x, y, terrainY(x, y)),
    terrainY(x, y),
    "under the bridge: stays on the ground",
  )
  assert.ok(deck - terrainY(x, y) > 2)
})

test("groundY stands on an at-grade road when arriving from the terrain beside it", () => {
  const road = ROADS.find((r) => r.bridge !== true && r.tunnel !== true && r.cls === "tertiary")!
  const x = (road.pts[0]! + road.pts[2]!) / 2,
    y = (road.pts[1]! + road.pts[3]!) / 2
  assert.ok(groundY(x, y) > terrainY(x, y), "the road surface floats above the terrain")
  assert.equal(groundY(x, y, terrainY(x, y)), groundY(x, y))
  assert.equal(
    groundY(-388.6, 429.6, terrainY(-388.6, 429.6)),
    groundY(-388.6, 429.6),
    "the reviewer's sunk player",
  )
})

// The Cisa part's y reaches 35 km, past 32.8 km where the buckets' key once aliased (buckets.test.ts
// pins the key): the SS62 at the Passo della Cisa still reads its own roads.
test("groundY on the SS62 at the Passo della Cisa (y 34.4 km) is the road surface, above the terrain", () => {
  const PASS = { x: -16117, y: 34427 }
  const { roads } = vectorsAround([PASS], 100)
  const near = roads.items.filter(
    (r) =>
      r.ref === "SS62" &&
      r.pts.some(
        (_, k) => k % 2 === 0 && Math.hypot(r.pts[k]! - PASS.x, r.pts[k + 1]! - PASS.y) < 100,
      ),
  )
  assert.ok(near.length >= 3, `${near.length} SS62 pieces by the pass`)
  let read = 0
  for (const r of near)
    for (let k = 0; k + 3 < r.pts.length; k += 2) {
      const x = (r.pts[k]! + r.pts[k + 2]!) / 2,
        y = (r.pts[k + 1]! + r.pts[k + 3]!) / 2
      if (Math.hypot(x - PASS.x, y - PASS.y) > 100) continue
      const surface = yOf((r.z[k / 2]! + r.z[k / 2 + 1]!) / 2) + ROAD_LIFT.primary
      assert.ok(
        Math.abs(groundY(x, y) - surface) < 0.5,
        `SS62 ${r.id} at (${x.toFixed(1)}, ${y.toFixed(1)}): ${groundY(x, y).toFixed(2)}, not its surface ${surface.toFixed(2)}`,
      )
      assert.ok(groundY(x, y) > terrainY(x, y), "the surface floats above the terrain")
      read++
    }
  assert.ok(read >= 10, `${read} segments read`)
})

// Regression: on the steep little bridge on Via Provinciale near Colognola (OSM 810591030) the gully below stayed
// nearer than the climbing deck, so the car (and walkers) dropped 1.9 m under it (ground.map-test.ts crosses every bridge
// of the map).
test("a car's wheels and a walker crossing every drivable bridge within 2 km of Monzone, Colognola's among them, both ways, from 12 m before it, stay on the deck", () => {
  const near = ROADS.filter(
    (r) => r.bridge === true && Math.hypot(r.pts[0]! - STATION.x, r.pts[1]! - STATION.y) < 2000,
  )
  assert.ok(
    near.some((r) => r.id === 810591030),
    "the bridge near Colognola",
  )
  const passes = assertBridgesCarry(near, ROADS)
  assert.ok(passes >= 10, `${passes} passes`)
})

/** A residential road, or a bridge of one, along `line`'s [x, y, z] points. */
const residential = (
  id: number,
  line: ReadonlyArray<readonly [number, number, number]>,
  bridge = false,
): Road => ({
  id,
  cls: "residential",
  surface: "asphalt",
  w: 5,
  oneway: false,
  bridge,
  pts: line.flatMap(([x, y]) => [x, y]),
  z: line.map(([, , z]) => z),
})

// Regression (issue #248): the check set out onto a stub deck's dead end over the ground, where nothing comes from.
test("a bridge is crossed from the ends a drivable road reaches, at any angle or partway along it, and from no other", () => {
  // A deck by the station that the built map lacks, 30 m over the ground, so that each pass made fails.
  const { x, y } = STATION,
    z = coarseHeightAt(x, y) + 30
  const deck = residential(
    1,
    [
      [x, y, z],
      [x + 10, y, z],
    ],
    true,
  )
  const passesWith = (...others: ReadonlyArray<Road>): ReadonlyArray<string> => {
    try {
      assert.equal(assertBridgesCarry([deck], [deck, ...others]), 0)
      return []
    } catch (error) {
      assert.ok(error instanceof assert.AssertionError)
      return (error.actual as ReadonlyArray<string>).map((line) => line.slice(0, 13))
    }
  }
  const path = {
    ...residential(2, [
      [x - 20, y, z],
      [x, y, z],
    ]),
    cls: "path",
  }
  assert.deepEqual(passesWith(), [], "a dead end each side")
  assert.deepEqual(passesWith(path), [], "a path is no drivable road")
  const at60 = residential(2, [
    [x - 10, y - 10 * Math.sqrt(3), z],
    [x, y, z],
  ])
  assert.deepEqual(passesWith(at60), ["road 1 a -> b"], "a road at 60° to its a end")
  const across = residential(2, [
    [x + 10, y - 20, z],
    [x + 10, y + 20, z],
  ])
  assert.deepEqual(
    passesWith(across),
    ["road 1 b -> a"],
    "a road across its b end, no vertex there",
  )
})

test("approachTo sets out along the road that reaches the deck's end, the one most in line, and straight on past that road's end", () => {
  const deck = residential(
    1,
    [
      [0, 0, 5],
      [10, 0, 5],
    ],
    true,
  )
  const from = (...roads: ReadonlyArray<Road>) => {
    const approach = approachTo([deck, ...roads], deck, 0, 0, 5, 1, 0)
    return (
      approach && {
        id: approach.road.id,
        run: approach.run.map((p) => p.map((v) => Math.round(v * 10) / 10)),
      }
    )
  }
  assert.equal(from(), undefined)
  // 53° off the deck's line, climbing 0.1 m a metre to it.
  const sharp = residential(2, [
    [0, 0, 5],
    [-12, 16, 3],
  ])
  assert.deepEqual(from(sharp), {
    id: 2,
    run: [
      [-7.2, 9.6, 3.8],
      [0, 0, 5],
    ],
  })
  const inLine = residential(3, [
    [-20, 0, 5],
    [0, 0, 5],
  ])
  assert.deepEqual(from(sharp, inLine), {
    id: 3,
    run: [
      [-12, 0, 5],
      [0, 0, 5],
    ],
  })
  // Partway along a road, at a vertex of it or between two.
  const vertex = residential(4, [
    [4, -20, 5],
    [0, 0, 5],
    [-8, 20, 5],
  ])
  assert.equal(from(vertex)?.id, 4)
  assert.ok(from(vertex)!.run[0]![1]! > 0, "the arm turning less onto the deck")
  const between = residential(5, [
    [8, -20, 5],
    [-8, 20, 5],
  ])
  assert.ok(from(between)!.run[0]![1]! > 0, "the arm turning less onto the deck")
  // A ring closed at the deck's end leads both ways round.
  const ring = residential(8, [
    [0, 0, 5],
    [0, 20, 5],
    [-20, 20, 5],
    [0, 0, 5],
  ])
  assert.ok(from(ring)!.run[0]![0]! < 0, "the arm turning less onto the deck, its last segment")
  // Past the first road's end only a road in line leads on.
  const short = residential(6, [
    [0, 0, 5],
    [-5, 0, 5],
  ])
  const turn = residential(7, [
    [-5, 0, 5],
    [-5, 20, 9],
  ])
  assert.deepEqual(from(short, turn), {
    id: 6,
    run: [
      [-12, 0, 5],
      [-5, 0, 5],
      [0, 0, 5],
    ],
  })
})
