import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { DEFAULT_HANDLING } from "../handling.ts"
import { bankOn, fitLanes, laneOf, lanePoint, roadOf, steepestClimb } from "../lanes.ts"
import { groundZ, roadLevel } from "../map/ground.ts"
import { graph, MAP } from "../map/index.ts"
import { trafficIndex } from "../route.ts"
import { drive } from "../testing.ts"
import { LANE_CLASS_SPECS, type LaneClass, VEHICLES } from "../vehicles.ts"
import { assertOnePiece, driven, hasLane, sideOf, tooSteep } from "./lane-climbs.ts"

/** How many of a class's steepest lanes its model is started on, how long it has, in steps, and how far it gets at least, m. */
const STARTS = 20
const FRAMES = 60 * 15
const AWAY = 5
/** The ground within this of a road's own surface is that surface, m: where roads meet, theirs blend. */
const ITS_OWN = 0.05

/**
 * Where `cls`'s model, stopped on its lane where each of the STARTS steepest edges left to its class climbs most, headed uphill, does
 * not get AWAY m off in FRAMES steps at full throttle on the map's ground (default handling, dry asphalt), one line each. An edge whose
 * road's surface another road's blends into under the model or on its way is left out: its step there is the junction's, not the lane's
 * climb. So is the wrong way up a one-way road.
 */
const stalls = (cls: LaneClass): Array<string> => {
  const { model } = LANE_CLASS_SPECS[cls],
    { length, width } = VEHICLES[model]
  const starts = graph.trafficEdges
    .filter((edge) => driven(cls)(edge) && graph.edgeLength(edge) > 2)
    .map((edge) => ({ edge, ...steepestClimb(cls, edge) }))
    .filter(({ edge, forward }) => forward || roadOf(edge).oneway !== true)
    .sort((a, b) => b.climb - a.climb)
  const lines: Array<string> = []
  let tried = 0
  for (const { edge, climb, along, forward } of starts) {
    if (tried === STARTS) break
    const road = graph.edgeRoad(edge),
      lane = laneOf(edge, forward),
      from = lanePoint(lane, along, sideOf(cls, edge, forward)),
      z = roadLevel(road, from.x, from.y)!
    const ground = (x: number, y: number, near = z) =>
      groundZ(from.x + lane.dx * x - lane.dy * y, from.y + lane.dy * x + lane.dx * y, near)
    let own = true
    for (let x = -length / 2; own && x <= length / 2 + AWAY; x += 0.25)
      for (const y of [-width / 2, 0, width / 2]) {
        const level = roadLevel(
          road,
          from.x + lane.dx * x - lane.dy * y,
          from.y + lane.dy * x + lane.dx * y,
        )
        own &&= level !== undefined && Math.abs(ground(x, y, level) - level) < ITS_OWN
      }
    if (!own) continue
    tried++
    const { pose } = drive(model, FRAMES, () => ({ throttle: 1, steer: 0, handbrake: false }), {
      handling: DEFAULT_HANDLING,
      ground,
    })
    const away = Ops.hypot(pose.x, pose.y)
    if (away < AWAY)
      lines.push(
        `${model} on edge ${edge} of road ${MAP.roads[road]!.id} at (${from.x.toFixed(1)}, ${from.y.toFixed(1)}), ${(100 * climb).toFixed(1)}%: ${away.toFixed(1)} m`,
      )
  }
  assert.equal(tried, STARTS, `${cls}: ${tried} lanes tried`)
  return lines
}

// Map checks (pnpm test:map) on every lane of Lunigiana (issue #270); lane-climbs-cesena.map-test.ts checks Cesena's.
test("lanes: on Lunigiana no lane climbs steeper than its class starts on from rest, and each class's network is one piece, the trucks' and the buses' all loops", () => {
  assert.deepEqual(tooSteep(), [])
  assertOnePiece()
})

// Regression: a bus stalled at the foot of a flat shelf 8–11 m out of the SR445's tunnel 552592651, up to 0.8 m over the road's climb,
// which the mouth's grid claim held (`mouthClaim` in src/tools/grid-claims.ts).
test("lanes: on Lunigiana a truck, a bus, a tractor and an Ape stopped on the steepest lanes left to them move off uphill", () => {
  // Known limit: the ground bumps by under 5 cm on this lane, 19.8%, and the bump stops the Ape from rest. It must still
  // stall, so a fix drops it from here.
  const known = "of road 46126986 "
  const stalled = (["truck", "bus", "tractor", "ape"] as const).flatMap(stalls)
  assert.deepEqual(
    stalled.filter((line) => !(line.startsWith("ape ") && line.includes(known))),
    [],
  )
  assert.equal(stalled.length, 1, `an Ape moves off ${known}now: take it off the list`)
})

// Regression: a truck stalled on Via Montata di Sarzanello (22.2%) and an Ape on Strada Comunale di Baccana (23.6%).
test("lanes: neither a truck on Via Montata di Sarzanello nor an Ape on Strada Comunale di Baccana has a lane where it stalled", () => {
  for (const [cls, name] of [
    ["truck", "Via Montata di Sarzanello"],
    ["ape", "Strada Comunale di Baccana"],
  ] as const) {
    const steep = graph.trafficEdges.filter(
      (edge) =>
        MAP.roads[graph.edgeRoad(edge)]!.name === name &&
        steepestClimb(cls, edge).climb > LANE_CLASS_SPECS[cls].climb,
    )
    assert.ok(steep.length > 0, `${name} climbs past what the ${cls} starts on`)
    for (const edge of steep)
      for (const forward of [true, false])
        assert.ok(!hasLane(cls, edge, forward), `a ${cls} lane on edge ${edge} of ${name}`)
  }
})

// Regression: a bank stands over the edge of the lane on these roads, by Pontremoli on the SS62 and by Sarzana: a truck
// or a bus stopped with a front wheel on it did not move off again.
test("lanes: a truck and a bus stopped where a bank stands over the edge of their road move off", () => {
  const stuck = [
    [-14241.3, 13033.5],
    [-14245.5, 13046],
    [-14249.2, 13057.9],
    [-15644.6, -6154.1],
  ].flatMap(([x, y]) => {
    const edge = trafficIndex.nearest(x!, y!),
      road = graph.edgeRoad(edge)
    return (["truck", "bus"] as const).flatMap((cls) =>
      [false, true].flatMap((forward) => {
        const side = fitLanes(cls, edge)[forward ? 1 : 0],
          lane = laneOf(edge, forward),
          from = lanePoint(lane, bankOn(cls, edge, forward, side).along, side),
          z = roadLevel(road, from.x, from.y)!
        const { pose } = drive(
          LANE_CLASS_SPECS[cls].model,
          FRAMES,
          () => ({ throttle: 1, steer: 0, handbrake: false }),
          {
            handling: DEFAULT_HANDLING,
            ground: (u, v, near = z) =>
              groundZ(from.x + lane.dx * u - lane.dy * v, from.y + lane.dy * u + lane.dx * v, near),
          },
        )
        const away = Ops.hypot(pose.x, pose.y)
        return away < AWAY ? [`${cls} at (${x}, ${y}): ${away.toFixed(1)} m`] : []
      }),
    )
  })
  assert.deepEqual(stuck, [])
})
