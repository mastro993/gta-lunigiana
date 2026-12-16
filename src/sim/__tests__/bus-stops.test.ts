import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { OVERSHOOT, stopAhead, stopFor } from "../bus-stops.ts"
import { laneOf, lanePoint, type Step } from "../lanes.ts"
import { graph, MAP } from "../map/index.ts"
import {
  allowsClass,
  distanceToEdge,
  endNode,
  roadOf,
  trafficIndex,
  trafficOptions,
} from "../route.ts"

/** A stop on a lane, as a bus finds it: which of `MAP.busStops` and how far down the lane, m. */
interface Found {
  readonly id: number
  readonly step: Step
  readonly along: number
}

/** Every stop each lane a bus drives holds, found by `stopAhead` from the lane's start, one after another. */
const FOUND = (() => {
  const found: Array<Found> = []
  for (const edge of graph.trafficEdges) {
    if (!allowsClass(edge, "bus")) continue
    for (const forward of [true, false]) {
      const step: Step = { edge, forward },
        length = laneOf(edge, forward).length
      // within this lane alone: the next one's start lies past the reach
      for (let along = 0, stop = stopAhead(step, step, 0, length - 1e-6); stop !== undefined;) {
        found.push({ id: stop.id, step, along: along + stop.gap })
        along += stop.gap + OVERSHOOT + 0.01
        stop = stopAhead(step, step, along, length - along - 1e-6)
      }
    }
  }
  return found
})()

/** The stops on their own lanes, not those listed on the lanes on from a lane's end. */
const OWN = FOUND.filter((f) => f.along >= 0)

test("bus stops: nearly every OSM stop within 25 m of a bus's edge serves the lane that has it on the right, or both from the carriageway's middle, all over the map, its twins merged", () => {
  const ids = new Set(OWN.map((f) => f.id))
  const busEdges = trafficIndex.where((edge) => allowsClass(edge, "bus"))
  const near = MAP.busStops.filter(({ x, y }) =>
    [...busEdges.around(x, y, [0, 45])].some((edge) => distanceToEdge(edge, x, y) <= 25),
  ).length
  assert.ok(ids.size >= 0.9 * near, `${ids.size} of the ${near} stops by a bus's edge serve it`)
  const lanesOf = new Map<number, number>()
  for (const { id, step, along } of OWN) {
    const stop = MAP.busStops[id]!,
      lane = laneOf(step.edge, step.forward),
      on = lanePoint(lane, along, 0)
    assert.ok(
      Ops.hypot(stop.x - on.x, stop.y - on.y) <= 25.01,
      `stop ${id} is ${Ops.hypot(stop.x - on.x, stop.y - on.y).toFixed(1)} m from its lane`,
    )
    if (roadOf(step.edge).oneway !== true) {
      const right = (stop.x - lane.x) * lane.rx + (stop.y - lane.y) * lane.ry
      assert.ok(
        right >= -1,
        `stop ${id} stands ${(-right).toFixed(1)} m left of the lane it serves`,
      )
    }
    lanesOf.set(id, (lanesOf.get(id) ?? 0) + 1)
  }
  for (const [id, lanes] of lanesOf) assert.ok(lanes <= 2, `stop ${id} serves ${lanes} lanes`)
})

test("bus stops: two stops on one lane stand at least 12 m apart, a stop drawn twice merged", () => {
  const byLane = Map.groupBy(OWN, (f) => `${f.step.edge}:${f.step.forward}`)
  for (const stops of byLane.values())
    for (let k = 1; k < stops.length; k++)
      assert.ok(
        stops[k]!.along - stops[k - 1]!.along >= 12 - 1e-9,
        `stops ${stops[k - 1]!.id} and ${stops[k]!.id}`,
      )
})

/** A stop at least 10 m down its lane and 10 m short of its end, the way into that lane from another one a bus drives, and one more on before it. */
const STOP = (() => {
  for (const f of OWN) {
    const lane = laneOf(f.step.edge, f.step.forward)
    if (f.along < 10 || f.along > lane.length - 10) continue
    const node = f.step.forward ? graph.edgeA(f.step.edge) : graph.edgeB(f.step.edge)
    // a lane into the stop's whose only way on is the stop's, and that holds no stop itself
    const into = (to: Step, at: number): Step | undefined =>
      graph
        .edgesAt(at)
        .filter((e) => e !== to.edge && allowsClass(e, "bus"))
        .map((e) => ({ edge: e, forward: graph.edgeB(e) === at }))
        .find((from) => {
          const on = trafficOptions(endNode(from.edge, from.forward), from.edge, "bus")
          return (
            on.length === 1 &&
            on[0]!.edge === to.edge &&
            on[0]!.forward === to.forward &&
            stopAhead(from, to, 0, laneOf(from.edge, from.forward).length - 1e-6) === undefined
          )
        })
    const before = into(f.step, node)
    if (before === undefined) continue
    const earlier = into(
      before,
      before.forward ? graph.edgeA(before.edge) : graph.edgeB(before.edge),
    )
    if (earlier !== undefined) return { ...f, before, earlier }
  }
  throw new Error("no stop with two lanes into it that hold none")
})()

test("stopAhead: a bus sees the stop ahead on its lane, on the next one and on from there, passes it by more than 2 m, and not past its reach", () => {
  const { id, step, along, before, earlier } = STOP,
    next = trafficOptions(endNode(step.edge, step.forward), step.edge, "bus")[0]!
  assert.deepEqual(stopAhead(step, next, along - 5, 50), { id, gap: 5 })
  assert.equal(stopAhead(step, next, along + 1.9, 50)?.id, id, "1.9 m past it still")
  assert.notEqual(stopAhead(step, next, along + OVERSHOOT + 0.1, 50)?.id, id, "2.1 m past it")
  assert.notEqual(stopAhead(step, next, along - 5, 4)?.id, id, "past its reach")
  const short = laneOf(before.edge, before.forward).length
  const fromBefore = stopAhead(before, step, 0, 200)
  assert.equal(fromBefore?.id, id, "on the next lane")
  assert.ok(Math.abs(fromBefore.gap - (short + along)) < 1e-9)
  const fromEarlier = stopAhead(earlier, before, 0, 300)
  assert.equal(fromEarlier?.id, id, "on from the next lane, the way on the only one")
  assert.ok(
    Math.abs(fromEarlier.gap - (laneOf(earlier.edge, earlier.forward).length + short + along)) <
      1e-9,
  )
})

test("stopFor: a bus passes by the stop it stood at while that is the nearest, then forgets it and stops there again when it comes round", () => {
  const at = { id: 3, gap: -1 },
    next = { id: 7, gap: 40 }
  assert.deepEqual(stopFor({ id: 3, gap: 5 }, -1), { stop: { id: 3, gap: 5 }, served: -1 })
  assert.deepEqual(stopFor(at, 3), { stop: undefined, served: 3 }, "pulling away from it")
  assert.deepEqual(stopFor(next, 3), { stop: next, served: -1 }, "past it, the next")
  assert.deepEqual(stopFor(undefined, 3), { stop: undefined, served: -1 }, "past it, none in reach")
  assert.deepEqual(
    stopFor({ id: 3, gap: 30 }, -1),
    { stop: { id: 3, gap: 30 }, served: -1 },
    "round again",
  )
})
