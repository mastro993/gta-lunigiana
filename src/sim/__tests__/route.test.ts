import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { edgeIndex, midpointOf } from "../edges.ts"
import { bankOn, fitLanes, fitRun, laneOf } from "../lanes.ts"
import { allNodes } from "../map/__tests__/graph-at.ts"
import { roadLevel } from "../map/ground.ts"
import { graph, laneOffset } from "../map/index.ts"
import {
  allowsModel,
  cruiseFor,
  distanceToEdge,
  isTrafficEdge,
  isWalkEdge,
  laneSide,
  roadOf,
  trafficIndex,
  walkIndex,
} from "../route.ts"
import { LANE_CLASS_SPECS, VEHICLES } from "../vehicles.ts"
import {
  assertDeadEnds,
  assertLanesClear,
  assertNearest,
  assertViewsAsAlone,
} from "./route-checks.ts"
import { RURAL } from "./spots.ts"

// route.map-test.ts (pnpm test:map) checks every node, lane and edge of the map; these, those by Monzone.
/** Monzone station. */
const STATION = { x: -493.8, y: 436.9 }
const REACH = 800
const near = (p: { readonly x: number; readonly y: number }) =>
  Ops.hypot(p.x - STATION.x, p.y - STATION.y) < REACH

test("cruiseFor: AI traffic cruises at its road's speed, a tractor at most its 8 m/s", () => {
  for (const [cls, panda, tractor] of [
    ["primary", 16, 8],
    ["tertiary", 12, 8],
    ["unclassified", 9, 8],
    ["residential", 7, 7],
  ] as const) {
    const edge = graph.trafficEdges.find((e) => roadOf(e).cls === cls)
    assert.ok(edge !== undefined, cls)
    assert.deepEqual(
      [
        cruiseFor(roadOf(edge), "panda"),
        cruiseFor(roadOf(edge), "van"),
        cruiseFor(roadOf(edge), "tractor"),
      ],
      [panda, panda, tractor],
      cls,
    )
  }
})

test("laneSide: a tractor keeps half a metre nearer the centre than a Panda, its body never over the centre line and 0.1 m clear of it", () => {
  const sr445 = trafficIndex.nearest(RURAL.x, RURAL.y),
    narrow = graph.trafficEdges.find(
      (e) =>
        roadOf(e).w === 5 &&
        allowsModel(e, "tractor") &&
        laneSide({ edge: e, forward: true }, "panda") === 1.45,
    )
  assert.ok(narrow !== undefined, "a 5 m road a tractor may drive")
  const sides = (edge: number) =>
    [laneSide({ edge, forward: true }, "panda"), laneSide({ edge, forward: true }, "tractor")].map(
      (side) => Math.round(side * 1000) / 1000,
    )
  assert.deepEqual(sides(sr445), [1.95, 1.45], "the SR445, 7 m wide")
  assert.deepEqual(
    sides(narrow),
    [1.45, 1.075],
    "a 5 m road: its 1.95 m body from 0.1 m off the centre line out",
  )
})

test("isTrafficEdge and isWalkEdge: exactly the traffic and walk edges, by Monzone", () => {
  const traffic = new Set(graph.trafficEdges),
    walk = new Set(graph.walkEdges)
  // Within 1.5 km, so that the tracks east of the station off both networks are in.
  const edges = allNodes().flatMap((n, i) =>
    Ops.hypot(n.x - STATION.x, n.y - STATION.y) < 1500 ? graph.edgesAt(i) : [],
  )
  // Every mix: the motor roads and tunnels carry traffic alone, the paths walkers alone, and the
  // tracks cut off from both networks neither.
  for (const [inTraffic, inWalk] of [
    [true, true],
    [true, false],
    [false, true],
    [false, false],
  ])
    assert.ok(
      edges.some((e) => traffic.has(e) === inTraffic && walk.has(e) === inWalk),
      `an edge with traffic ${inTraffic} and walk ${inWalk}`,
    )
  assert.deepEqual(
    edges.filter((e) => isTrafficEdge(e) !== traffic.has(e) || isWalkEdge(e) !== walk.has(e)),
    [],
  )
  assert.ok(!isTrafficEdge(graph.edgeCount) && !isWalkEdge(graph.edgeCount))
})

test("dead ends: driving into a dead-end node is flagged, driving out of it is not, by Monzone", () => {
  const nodes = allNodes().flatMap((n, i) => (near(n) ? [i] : []))
  assert.ok(assertDeadEnds(nodes) > 5)
})

// Regression: lanes a quarter of the road right of centre ran through houses that crowd the road (traffic wedged for minutes).
test("lanes: every lane AI traffic may drive by Monzone keeps its body out of the walls", () => {
  const lanes = assertLanesClear([...trafficIndex.around(STATION.x, STATION.y, [0, REACH])])
  for (const [model, count] of Object.entries(lanes))
    assert.ok(count > 50, `${model}: ${count} lanes`)
})

// Regression: in walled single-file lanes AI cars met head-on, or turned into a corner they could not take, and wedged for good.
test("lanes: AI traffic keeps off lanes where the walls leave no room to pass an oncoming car", () => {
  const allEdges = edgeIndex(Array.from({ length: graph.edgeCount }, (_, e) => e))
  // Where cars wedged: Gragnola's alley between the houses by the Lucido, Via Bezzecca in Terma, Via Carlo del Prete in Fazzano.
  for (const [x, y] of [
    [-1774, 3335],
    [-1525, 652],
    [428, 2029],
  ] as const) {
    // The alley's own edge, of every road's: one whose walls come within a metre of its line the build leaves out of the
    // traffic altogether.
    const edge = allEdges.nearest(x, y)
    assert.ok(distanceToEdge(edge, x, y) < 2, `no road at ${x},${y}`)
    if (!isTrafficEdge(edge)) continue
    for (const model of ["panda", "ape", "carabinieri"] as const)
      assert.ok(
        !allowsModel(edge, model),
        `${model} on ${roadOf(edge).name ?? roadOf(edge).id} at ${x},${y}`,
      )
  }
  // Monzone's, by the station: Fivizzano's Via Cesare Battisti narrows to single file between its houses.
  const battisti = graph.trafficEdges.filter(
    (e) => roadOf(e).name === "Via Cesare Battisti" && near(midpointOf(e)),
  )
  assert.ok(battisti.length > 10, `${battisti.length} edges of Via Cesare Battisti`)
  assert.ok(
    battisti.every((e) => allowsModel(e, "panda")),
    "two cars pass on Via Cesare Battisti",
  )
})

/** Half the longest graph edge and some spare, m: the build cuts edges to at most 25 m (25.1 m on the 0.1 m grid). */
const HALF_EDGE = 13

test("edgeIndex.nearest: the nearest edge by brute force (first on a tie), by Monzone", () => {
  for (const index of [trafficIndex, walkIndex]) {
    // A 10 x 8 lattice over Monzone and every 7th edge's midpoint there.
    const points = Array.from({ length: 80 }, (_, k) => ({
      x: STATION.x - REACH + (2 * REACH * (k % 10)) / 9,
      y: STATION.y - REACH + (2 * REACH * Math.floor(k / 10)) / 7,
    }))
    const there = [...index.around(STATION.x, STATION.y, [0, REACH])]
    for (let k = 0; k < there.length; k += 7) points.push(midpointOf(there[k]!))
    assert.ok(points.length > 100, `${points.length} points`)
    // Brute force over the edges round each point: an edge nearer than the answer has its midpoint
    // within the answer's distance plus HALF_EDGE. The edge lists ascend, so sorted is their order.
    for (const p of points) {
      const d = distanceToEdge(index.nearest(p.x, p.y), p.x, p.y)
      assertNearest(
        index,
        [...index.around(p.x, p.y, [0, d + HALF_EDGE])].sort((a, b) => a - b),
        [p],
      )
    }
  }
})

// Regression: the grid counted from its edges' lowest corner, so the Sarzana part's edges, 10 km
// south-west, reordered the 64 traffic edges round Monzone from the third on: Populate picked
// another one with the same draw, and every draw on the shared Rng after it fell otherwise.
test("edgeIndex.around by Monzone hands the same edges in the same order over the whole network as over it less every edge 5 km off", () => {
  const off = (e: number) => {
    const { x, y } = midpointOf(e)
    return Math.max(Math.abs(x - STATION.x), Math.abs(y - STATION.y)) > 5000
  }
  for (const edges of [graph.trafficEdges, graph.walkEdges]) {
    const near = edges.filter((e) => !off(e))
    assert.ok(near.length < edges.length, "edges 5 km off")
    const whole = [...edgeIndex(edges).around(STATION.x, STATION.y, [0, REACH])],
      alone = [...edgeIndex(near).around(STATION.x, STATION.y, [0, REACH])]
    assert.ok(whole.length > 100, `${whole.length} edges round the station`)
    assert.deepEqual(whole, alone)
  }
})

test("the traffic, walk and pasture views of the one grid of every edge answer nearest and around as an index of their edges alone does, in its order, by Monzone", () => {
  // A 12 x 10 lattice over Monzone, and every 5th walk edge's midpoint there.
  const points = Array.from({ length: 120 }, (_, k) => ({
    x: STATION.x - REACH + (2 * REACH * (k % 12)) / 11,
    y: STATION.y - REACH + (2 * REACH * Math.floor(k / 12)) / 9,
  }))
  for (const e of graph.walkEdges.filter((_, k) => k % 5 === 0))
    if (near(midpointOf(e))) points.push(midpointOf(e))
  assert.ok(points.length > 150, `${points.length} points`)
  assert.ok(assertViewsAsAlone(points) > 500, "bands that hold edges")
})

// lane-climbs.map-test.ts checks every lane of the map.
test("fitRun: a run of the traffic edges is the two halves of it, one after the other, every edge's lanes the same", () => {
  // A run of 80,000 holds two or three of Lunigiana's edges.
  const [first, second] = [fitRun(40_000, 80_000), fitRun(40_001, 80_000)],
    whole = fitRun(20_000, 40_000)
  assert.ok(first.edges.length > 0 && second.edges.length > 0)
  assert.deepEqual([...first.edges, ...second.edges], [...whole.edges])
  assert.deepEqual([...first.sides, ...second.sides], [...whole.sides])
})

test("fitLanes: by Monzone the trucks and the Apes get no lane on an edge that climbs past what they start on from end to end, and lanes on the gentle ones", () => {
  const climbs = [...trafficIndex.around(STATION.x, STATION.y, [0, REACH])]
    .filter((edge) => graph.edgeLength(edge) > 5)
    .map((edge) => {
      const { x, y, dx, dy, length } = laneOf(edge, true),
        at = (along: number) => roadLevel(graph.edgeRoad(edge), x + dx * along, y + dy * along)!
      return { edge, climb: Math.abs(at(length) - at(0)) / length }
    })
  for (const cls of ["truck", "ape"] as const) {
    const limit = LANE_CLASS_SPECS[cls].climb,
      fits = (edge: number) => fitLanes(cls, edge).every((side) => side >= 0),
      steep = climbs.filter(({ climb }) => climb > limit),
      gentle = climbs.filter(({ climb }) => climb < limit / 3)
    assert.ok(steep.length >= 5, `${cls}: ${steep.length} steep edges`)
    assert.deepEqual(
      steep.filter(({ edge }) => fits(edge)),
      [],
      `${cls}: a lane past ${limit}`,
    )
    const kept = gentle.filter(({ edge }) => fits(edge)).length
    assert.ok(kept > gentle.length / 2, `${cls}: ${kept} of ${gentle.length} gentle edges`)
  }
})

/** The middle of the level road under a bridge by Monzone whose edge a bank stands up to 1 m over. */
const BANKED = { x: -1250.6, y: 1991.9 }

// Regression: closed to trucks for the bank, the road took every truck lane round Monzone, which hangs on it; moved in for a car alone to
// pass, two trucks met head-on there and stayed.
test("lanes: a bank at the road's edge moves a truck's and a bus's lanes in, as far as they still pass each other, and closes no road", () => {
  const edge = trafficIndex.nearest(BANKED.x, BANKED.y),
    nominal = laneOffset(roadOf(edge)),
    { truck, bus } = VEHICLES
  assert.ok(
    [false, true].every((forward) => bankOn("truck", edge, forward, nominal).share > 1),
    "a bank over both its edges",
  )
  const lanes = [
    { sides: fitLanes("truck", edge), width: truck.width },
    { sides: fitLanes("bus", edge), width: bus.width },
  ]
  for (const { sides } of lanes)
    assert.ok(Math.max(...sides) < nominal, `lanes ${sides.join(", ")} m, moved off neither bank`)
  for (const back of lanes)
    for (const on of lanes) {
      const gap = back.sides[0] + on.sides[1] - (back.width + on.width) / 2
      assert.ok(gap >= 0.15, `two pass ${gap.toFixed(2)} m apart`)
    }
  assert.ok(allowsModel(edge, "truck"), "a truck's lane in the map")
})
