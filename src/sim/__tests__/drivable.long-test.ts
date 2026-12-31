import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { edgeIndex, isTrafficEdge } from "../edges.ts"
import type { Step } from "../lanes.ts"
import { graph } from "../map/index.ts"
import { allowsClass, endNode, laneOf, lanePoint, laneSide } from "../route.ts"
import { parkedCar } from "../spawning.ts"
import { liveKeys } from "../testing-controls.ts"
import { door, start } from "../testing.ts"
import { VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

const S = 60
const MONZONE = { x: -493.8, y: 436.9 }

/** The traffic edge carrying straight on from `step` (within 2.5° of it) where a van fits, if one does. */
const straightAfter = (step: Step): Step | undefined => {
  const here = laneOf(step.edge, step.forward),
    node = endNode(step.edge, step.forward)
  return graph
    .edgesAt(node)
    .filter((e) => e !== step.edge && isTrafficEdge(e) && allowsClass(e, "van"))
    .map((e) => ({ edge: e, forward: graph.edgeA(e) === node }))
    .find((next) => {
      const there = laneOf(next.edge, next.forward)
      return here.dx * there.dx + here.dy * there.dy > Ops.cos(0.044)
    })
}
/** How far the road runs straight on from the start of `step`, up to `enough` m. */
const straightRun = (step: Step, enough: number): number => {
  let run = 0
  for (let at: Step | undefined = step; at !== undefined && run < enough; at = straightAfter(at))
    run += laneOf(at.edge, at.forward).length
  return run
}
/**
 * The traffic edge nearest Monzone where a van fits from which the road runs straight on for 80 m, found by geometry so the
 * check survives map rebuilds (Via Cesare Battisti's runs about 40 m), and a car's start on its lane.
 */
const near = [...edgeIndex(graph.trafficEdges).around(MONZONE.x, MONZONE.y, [0, 1500])]
const mid = (e: number) =>
  Ops.hypot(
    (graph.nodeX(graph.edgeA(e)) + graph.nodeX(graph.edgeB(e))) / 2 - MONZONE.x,
    (graph.nodeY(graph.edgeA(e)) + graph.nodeY(graph.edgeB(e))) / 2 - MONZONE.y,
  )
const STRAIGHT: Step | undefined = near
  .sort((a, b) => mid(a) - mid(b) || a - b)
  .map((edge) => ({ edge, forward: true }))
  .find((step) => allowsClass(step.edge, "van") && straightRun(step, 80) >= 80)

test("every car, the van, the tractor and the bus: the player gets in at its door, drives it 50 m down a straight road, stops and gets out", () => {
  assert.ok(STRAIGHT !== undefined, "a road running straight on for 80 m within 1.5 km of Monzone")
  const lane = laneOf(STRAIGHT.edge, STRAIGHT.forward)
  const AT = {
    ...lanePoint(lane, 0, laneSide(STRAIGHT, "carabinieri")),
    angle: Ops.atan2(lane.dy, lane.dx),
  }
  for (const model of VEHICLE_MODELS.filter((m) =>
    ["car", "van", "tractor", "bus"].includes(VEHICLES[m].kind),
  )) {
    const keys = liveKeys()
    const game = start([], [door(AT), { cars: [parkedCar(model, 0xb8312b, AT)] }], {
      alone: true,
      input: keys,
    })
    const until = (frames: number, done: () => boolean) => {
      for (let i = 0; i < frames && !done(); i++) game.run(1)
      return done()
    }
    keys.tap("action")
    game.run(2)
    assert.equal(game.view()?.mode, "driving", `${model}: in`)
    const gone = () => Vec2.distance(game.view()!.pose, AT)
    keys.hold("up")
    assert.ok(
      until(20 * S, () => gone() >= 50),
      `${model}: ${gone().toFixed(1)} m in 20 s`,
    )
    keys.release("up")
    keys.hold("down")
    assert.ok(
      until(10 * S, () => game.view()!.vehicle!.speed < 0.3),
      `${model}: stops`,
    )
    keys.release("down")
    keys.tap("action")
    game.run(2)
    assert.equal(game.view()?.mode, "foot", `${model}: out`)
    const car = game.world().vehicles.find((v) => v.model === model)!
    assert.ok(Vec2.distance(car, AT) >= 50, `${model}: left ${Vec2.distance(car, AT)} m on`)
  }
})
