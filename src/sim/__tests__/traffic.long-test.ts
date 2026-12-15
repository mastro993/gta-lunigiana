import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { laneOf, lanePoint, type Step } from "../lanes.ts"
import { graph } from "../map/index.ts"
import {
  allowsModel,
  cruiseFor,
  endNode,
  isTrafficEdge,
  laneSide,
  roadOf,
  trafficIndex,
} from "../route.ts"
import { trafficCar } from "../spawning.ts"
import { start, straightOn } from "../testing.ts"
import { VEHICLES, type VehicleModel } from "../vehicles.ts"
import { RURAL } from "./spots.ts"

/** The SR445 at the rural spot between Gragnola and Monzone, travelled east of north: its traffic edge there and the next ones straight on. */
const SR445 = (() => {
  const edge = trafficIndex.nearest(RURAL.x, RURAL.y)
  assert.equal(roadOf(edge).ref, "SR445")
  const first: Step = { edge, forward: laneOf(edge, true).dy >= 0 }
  const steps = [first]
  while (steps.length < 12) steps.push(straightOn(steps.at(-1)!))
  return steps
})()

/** A traffic `model` `along` m down `steps`, at `speed` m/s along its lane, its next step the one after. */
const onRun = (steps: ReadonlyArray<Step>, model: VehicleModel, along: number, speed: number) => {
  let k = 0,
    s = along
  while (s > laneOf(steps[k]!.edge, steps[k]!.forward).length) {
    s -= laneOf(steps[k]!.edge, steps[k]!.forward).length
    k++
  }
  const step = steps[k]!,
    lane = laneOf(step.edge, step.forward)
  return trafficCar(
    model,
    0x1f4f9a,
    { ...lanePoint(lane, s, laneSide(step, model)), angle: Ops.atan2(lane.dy, lane.dx) },
    speed,
    { ...step, side: laneSide(step, model) },
    steps[k + 1]!,
  )
}

/** A traffic `model` `along` m down the SR445's steps, at `speed` m/s along its lane. */
const onSr445 = (model: VehicleModel, along: number, speed: number) =>
  onRun(SR445, model, along, speed)

test("traffic: a tractor on the SR445 cruises at its 8 m/s, and a Panda coming 30 m behind at the road's speed slows to follow at its speed, keeping its 2 m gap", () => {
  const road = roadOf(SR445[0]!.edge)
  assert.ok(cruiseFor(road, "panda") > 8, "the road is faster than the tractor")
  assert.equal(cruiseFor(road, "tractor"), 8)
  // the player 25 m right of the Panda's lane, out of the way
  const lane = laneOf(SR445[0]!.edge, SR445[0]!.forward),
    aside = lanePoint(lane, 0, 25)
  const game = start(
    [],
    [
      { ...aside, angle: 0 },
      {
        traffic: [onSr445("panda", 0, cruiseFor(road, "panda")), onSr445("tractor", 30, 8)],
      },
    ],
    { alone: true },
  )
  const [panda, tractor] = game
    .world()
    .vehicles.toSorted((a, b) => (a.model === "panda" ? -1 : b.model === "panda" ? 1 : 0))
  assert.deepEqual([panda?.model, tractor?.model], ["panda", "tractor"])
  const bumpers = (VEHICLES.panda.length + VEHICLES.tractor.length) / 2
  let fastest = 0,
    closest = Infinity
  const speeds = (): { readonly panda: number; readonly tractor: number; readonly gap: number } => {
    const of = (id: number) => game.world().vehicles.find((v) => v.id === id)!
    const p = of(panda!.id),
      t = of(tractor!.id)
    return {
      panda: Ops.hypot(p.vx, p.vy),
      tractor: Ops.hypot(t.vx, t.vy),
      gap: Ops.hypot(t.x - p.x, t.y - p.y) - bumpers,
    }
  }
  // 20 s, the tractor's 160 m: just past them the SR445's bend at (−414, 3862) overturns every model (issue #211)
  game.run(20 * 60, () => {
    const now = speeds()
    fastest = Math.max(fastest, now.tractor)
    closest = Math.min(closest, now.gap)
  })
  const end = speeds()
  // A driver's pedal holds its speed by the error alone (`throttleFor`), so down the SR445's fall
  // here the tractor runs a little over its cruise, as every car does over its own
  assert.ok(fastest <= 8.1, `the tractor at ${fastest.toFixed(2)} m/s`)
  assert.ok(end.tractor > 7.5, `the tractor cruising at ${end.tractor.toFixed(2)} m/s`)
  assert.ok(
    Math.abs(end.panda - end.tractor) < 0.3,
    `the Panda at ${end.panda.toFixed(2)} m/s behind the tractor's ${end.tractor.toFixed(2)}`,
  )
  assert.ok(end.gap < 20, `the Panda ${end.gap.toFixed(2)} m behind: it caught up`)
  assert.ok(closest >= 2, `the Panda came ${closest.toFixed(2)} m from the tractor`)
})

/** The steps straight on from `first` along its own road, up to a dozen. */
const straightRun = (first: Step): Array<Step> => {
  const dir = laneOf(first.edge, first.forward),
    steps = [first]
  while (steps.length < 12) {
    const last = steps.at(-1)!,
      node = endNode(last.edge, last.forward)
    const next = graph
      .edgesAt(node)
      .filter(
        (e) =>
          e !== last.edge && isTrafficEdge(e) && graph.edgeRoad(e) === graph.edgeRoad(first.edge),
      )
      .map((e) => ({ edge: e, forward: graph.edgeA(e) === node }))
      .find((n) => {
        const lane = laneOf(n.edge, n.forward)
        return lane.dx * dir.dx + lane.dy * dir.dy > 0.999
      })
    if (next === undefined) break
    steps.push(next)
  }
  return steps
}

/** The first run of a 5 m road, at least 150 m straight, that a tractor may drive both ways, the map has: its steps one way, and back the other. */
const FIVE_METRE_ROAD = (() => {
  for (const edge of graph.trafficEdges) {
    if (roadOf(edge).w !== 5) continue
    const steps = straightRun({ edge, forward: true }),
      back = steps.map(({ edge: e, forward }) => ({ edge: e, forward: !forward })).reverse()
    const length = steps.reduce((sum, st) => sum + laneOf(st.edge, st.forward).length, 0)
    if (length >= 150 && [...steps, ...back].every((st) => allowsModel(st.edge, "tractor")))
      return { steps, back, length }
  }
  throw new Error("no straight 5 m road a tractor may drive both ways")
})()

test("traffic: two tractors meeting head-on on a 5 m two-way road pass each other, neither stopping nor turning back", () => {
  const { steps, back, length } = FIVE_METRE_ROAD,
    dir = laneOf(steps[0]!.edge, steps[0]!.forward),
    SPEED = 8
  // the player 25 m right of the first tractor's lane, out of the way
  const game = start(
    [],
    [
      { ...lanePoint(dir, 0, 25), angle: 0 },
      // each 10 m in from the run's end: the run's two directions' lanes sit apart by the sides
      { traffic: [onRun(steps, "tractor", 10, SPEED), onRun(back, "tractor", 10, SPEED)] },
    ],
    { alone: true },
  )
  const [first, second] = game.world().vehicles.toSorted((a, b) => a.id - b.id)
  assert.ok(first?.model === "tractor" && second?.model === "tractor")
  /** How far `id` has come down the run (m from its start along `dir`), and its speed along it, m/s. */
  const along = (id: number) => {
    const v = game.world().vehicles.find((o) => o.id === id)!
    return {
      at: (v.x - dir.x) * dir.dx + (v.y - dir.y) * dir.dy,
      speed: v.vx * dir.dx + v.vy * dir.dy,
    }
  }
  let slowest = Infinity,
    metAt = -1
  for (let t = 0; t < 30 * 60; t++) {
    game.run(1)
    const a = along(first.id),
      b = along(second.id)
    // each runs the way it came: the first up the run (+), the second down it (-)
    slowest = Math.min(slowest, a.speed, -b.speed)
    if (metAt < 0 && a.at > b.at) metAt = t / 60
  }
  assert.ok(metAt >= 0, "they passed")
  assert.ok(metAt < length / (2 * SPEED) + 5, `they passed after ${metAt.toFixed(1)} s`)
  assert.ok(
    slowest > 3,
    `the slower of the two went ${slowest.toFixed(2)} m/s: neither stopped or turned back`,
  )
})
