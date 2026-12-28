import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { DEFAULT_HANDLING } from "../handling.ts"
import { laneOf, lanePoint, roadOf, steepestClimb, trackSide } from "../lanes.ts"
import { groundZ, roadLevel } from "../map/ground.ts"
import { graph, laneOffset, MAP } from "../map/index.ts"
import { drive } from "../testing.ts"
import { LANE_CLASS_SPECS, type LaneClass, VEHICLES } from "../vehicles.ts"
import { assertOnePiece, climbOf, driven, hasLane, sideOf, tooSteep } from "./lane-climbs.ts"

/** How many of a class's steepest lanes its model is started on, how long it has, in steps, and how far it gets at least, m. */
const STARTS = 20
const FRAMES = 60 * 10
const AWAY = 5
/** The ground within this of a road's own surface is that surface, m: where roads meet, theirs blend. */
const ITS_OWN = 0.05

/**
 * Where `cls`'s model, stopped on each of the STARTS steepest lanes left to its class, at its steepest point, does not get AWAY m off
 * in FRAMES steps at full throttle on the map's ground (default handling, dry asphalt), one line each. A lane whose road's surface
 * another road's blends into under the model or on its way is left out: its step there is the junction's, not the lane's climb.
 */
const stalls = (cls: LaneClass): Array<string> => {
  const { model } = LANE_CLASS_SPECS[cls],
    { length, width } = VEHICLES[model]
  const starts = graph.trafficEdges
    .filter((edge) => driven(cls)(edge) && graph.edgeLength(edge) > 2)
    .flatMap((edge) =>
      (roadOf(edge).oneway === true ? [true] : [false, true]).map((forward) => ({
        edge,
        forward,
        side: sideOf(cls, edge, forward),
        ...climbOf(cls, edge, forward),
      })),
    )
    .sort((a, b) => b.climb - a.climb)
  const lines: Array<string> = []
  let tried = 0
  for (const { edge, forward, side, climb, along } of starts) {
    if (tried === STARTS) break
    const road = graph.edgeRoad(edge),
      lane = laneOf(edge, forward),
      from = lanePoint(lane, along, side),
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

test("lanes: on Lunigiana a truck, a bus, a tractor and an Ape stopped on the steepest lanes left to them move off uphill", () => {
  assert.deepEqual((["truck", "bus", "tractor", "ape"] as const).flatMap(stalls), [])
})

// Regression: a truck stalled on Via Montata di Sarzanello (22.2%), an Ape on Strada Comunale di Baccana (23.6%), and a truck on
// Via del Parmignola, whose centre line climbs 13% but whose lane one way crosses ground that stands over the road (22%).
test("lanes: neither a truck on Via Montata di Sarzanello or Via del Parmignola nor an Ape on Strada Comunale di Baccana has a lane where it stalled", () => {
  for (const [cls, name] of [
    ["truck", "Via Montata di Sarzanello"],
    ["truck", "Via del Parmignola"],
    ["ape", "Strada Comunale di Baccana"],
  ] as const) {
    const steep = graph.trafficEdges.filter(
      (edge) =>
        MAP.roads[graph.edgeRoad(edge)]!.name === name &&
        [false, true].some(
          (forward) =>
            steepestClimb(cls, edge, forward, laneOffset(roadOf(edge))).climb >
            LANE_CLASS_SPECS[cls].climb,
        ),
    )
    assert.ok(steep.length > 0, `${name} climbs past what the ${cls} starts on`)
    for (const edge of steep)
      for (const forward of [true, false])
        assert.ok(!hasLane(cls, edge, forward), `a ${cls} lane on edge ${edge} of ${name}`)
  }
})

// Regression: the bake read the climb on both sides of Via Dogana, one way (OSM way 1369653058), and the side nothing drives,
// 21% where the ground stands over it, took the truck's lane from the legal one, under 5%.
test("lanes: the side of a one-way road nothing drives takes no lane from the legal one", () => {
  const edges = graph.trafficEdges.filter((edge) => roadOf(edge).id === 1369653058),
    nominal = (edge: number, forward: boolean) =>
      steepestClimb("truck", edge, forward, laneOffset(roadOf(edge))).climb
  const crossed = edges.filter((edge) => nominal(edge, false) > LANE_CLASS_SPECS.truck.climb)
  assert.ok(crossed.length > 0 && crossed.every((edge) => roadOf(edge).oneway === true))
  for (const edge of crossed) {
    const side = laneOffset(roadOf(edge)),
      either = [false, true].map(
        (forward) =>
          steepestClimb("truck", edge, forward, trackSide(edge, forward, [side, side])).climb,
      )
    assert.ok(Math.max(...either) < 0.05, `${either.join(", ")} on edge ${edge}'s legal lane`)
  }
})
