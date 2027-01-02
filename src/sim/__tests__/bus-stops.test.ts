import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { OVERSHOOT, stopAhead, stopFor } from "../bus-stops.ts"
import { laneOf, type Step } from "../lanes.ts"
import { graph, MAP } from "../map/index.ts"
import { allowsClass, distanceToEdge, endNode, trafficIndex, trafficOptions } from "../route.ts"
import { checkApart, checkServes, FOSDINOVO, ownStops, PALLERONE } from "./bus-stops-found.ts"

/** The bus lanes within `radius` m of `spot`, found by geometry. */
const edgesAround = (spot: { readonly x: number; readonly y: number }, radius: number) => [
  ...trafficIndex.where((edge) => allowsClass(edge, "bus")).around(spot.x, spot.y, [0, radius]),
]

/** Fosdinovo's bus lanes within 600 m: the stops of its district hold twins drawn twice. */
const SAMPLE = edgesAround(FOSDINOVO, 600)
const OWN = ownStops(SAMPLE)
/** The stops of the sample far enough in for their snap edge to lie in it (SNAP 25 m + half the longest edge 20 m), and within 25 m of its lanes. */
const INNER = MAP.busStops
  .map((stop, id) => ({ ...stop, id }))
  .filter(
    (stop) =>
      Ops.hypot(stop.x - FOSDINOVO.x, stop.y - FOSDINOVO.y) <= 600 - 45 &&
      SAMPLE.some((edge) => distanceToEdge(edge, stop.x, stop.y) <= 25),
  )

test("bus stops: the stops by the bus lanes round Fosdinovo serve the lane that has them on the right, or both from the carriageway's middle, their twins merged", () => {
  const ids = new Set(OWN.map((f) => f.id)),
    merged = INNER.filter((stop) => !ids.has(stop.id)),
    served = INNER.filter((stop) => ids.has(stop.id))
  assert.ok(served.length >= 5, `${served.length} stops served: the sample holds several`)
  assert.ok(merged.length > 0, "the sample holds a stop drawn twice, merged into another")
  for (const stop of merged)
    assert.ok(
      served.some((other) => Ops.hypot(stop.x - other.x, stop.y - other.y) <= 25),
      `stop ${stop.id} is merged into none`,
    )
  checkServes(OWN)
})

test("bus stops: two stops on one lane round Fosdinovo stand at least 12 m apart, a stop drawn twice merged", () => {
  checkApart(OWN)
})

/** A stop within 5 km of Pallerone, at least 10 m down its lane and 10 m short of its end, the way into that lane from another one a bus drives, and one more on before it. */
const STOP = (() => {
  for (const f of ownStops(edgesAround(PALLERONE, 5000))) {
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
