import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { DEFAULT_HANDLING } from "../handling.ts"
import { laneOf, lanePoint, steepestClimb } from "../lanes.ts"
import { groundZ, roadLevel } from "../map/ground.ts"
import { graph, MAP } from "../map/index.ts"
import { drive } from "../testing.ts"
import { LANE_CLASS_SPECS, type LaneClass } from "../vehicles.ts"
import { assertOnePiece, driven, hasLane, tooSteep } from "./lane-climbs.ts"

/** How many of a class's steepest lanes its model is started on, how long it has, in steps, and how far it gets at least, m. */
const STARTS = 20
const FRAMES = 60 * 10
const AWAY = 5

/**
 * Where `cls`'s model, stopped headed uphill on the middle of each of the STARTS steepest edges left to its class, does not get AWAY m
 * off in FRAMES steps at full throttle on the map's ground (default handling, dry asphalt), one line each.
 */
const stalls = (cls: LaneClass): Array<string> => {
  const { model } = LANE_CLASS_SPECS[cls]
  return graph.trafficEdges
    .filter((edge) => driven(cls)(edge) && graph.edgeLength(edge) > 2)
    .map((edge) => ({ edge, climb: steepestClimb(cls, edge) }))
    .sort((a, b) => b.climb - a.climb)
    .slice(0, STARTS)
    .flatMap(({ edge, climb }) => {
      const road = graph.edgeRoad(edge),
        ab = laneOf(edge, true),
        up = roadLevel(road, ab.x, ab.y)!,
        end = lanePoint(ab, ab.length, 0),
        lane = laneOf(edge, roadLevel(road, end.x, end.y)! >= up),
        from = lanePoint(lane, lane.length / 2, 0),
        z = roadLevel(road, from.x, from.y)!
      const { pose } = drive(model, FRAMES, () => ({ throttle: 1, steer: 0, handbrake: false }), {
        handling: DEFAULT_HANDLING,
        ground: (x, y, near = z) =>
          groundZ(from.x + lane.dx * x - lane.dy * y, from.y + lane.dy * x + lane.dx * y, near),
      })
      const away = Ops.hypot(pose.x, pose.y)
      return away >= AWAY
        ? []
        : [
            `${model} on edge ${edge} of road ${MAP.roads[road]!.id} at (${from.x.toFixed(1)}, ${from.y.toFixed(1)}), ${(100 * climb).toFixed(1)}%: ${away.toFixed(1)} m`,
          ]
    })
}

// Map checks (pnpm test:map) on every lane of Lunigiana (issue #270); lane-climbs-cesena.map-test.ts checks Cesena's.
test("lanes: on Lunigiana no lane climbs steeper than its class starts on from rest, and each class's network is one piece, the trucks' and the buses' all loops", () => {
  assert.deepEqual(tooSteep(), [])
  assertOnePiece()
})

test("lanes: on Lunigiana a truck, a bus, a tractor and an Ape stopped on the steepest lanes left to them move off uphill", () => {
  for (const cls of ["truck", "bus", "tractor", "ape"] as const) assert.deepEqual(stalls(cls), [])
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
        steepestClimb(cls, edge) > LANE_CLASS_SPECS[cls].climb,
    )
    assert.ok(steep.length > 0, `${name} climbs past what the ${cls} starts on`)
    for (const edge of steep)
      for (const forward of [true, false])
        assert.ok(!hasLane(cls, edge, forward), `a ${cls} lane on edge ${edge} of ${name}`)
  }
})
