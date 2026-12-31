import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { stopAhead } from "../bus-stops.ts"
import { overturned, RIGS } from "../chassis.ts"
import { laneOf, lanePoint, type Step } from "../lanes.ts"
import { graph } from "../map/index.ts"
import {
  allowsModel,
  alongLane,
  cruiseFor,
  distanceToEdge,
  edgeIndex,
  endNode,
  facesForward,
  isTrafficEdge,
  laneSide,
  roadOf,
  trafficIndex,
  trafficOptions,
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

test("traffic: a tractor on the SR445 cruises at its 8 m/s through the bends at (−414, 3862) and (−429, 3924), upright, and a Panda coming 30 m behind at the road's speed slows to follow at its speed, keeping its 2 m gap", () => {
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
    closest = Infinity,
    upright = true,
    bend = Infinity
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
  const tractorOn = () => {
    const t = game.world().vehicles.find((v) => v.id === tractor!.id)!
    upright &&= !overturned(t.chassis)
    bend = Math.min(bend, Ops.hypot(t.x + 429, t.y - 3924))
  }
  // 20 s, the tractor's 160 m, to the SR445's bend at (−414, 3862): the Panda has caught up
  game.run(20 * 60, () => {
    const now = speeds()
    fastest = Math.max(fastest, now.tractor)
    closest = Math.min(closest, now.gap)
    tractorOn()
  })
  const end = speeds()
  // 12 s more, the tractor's 95 m: through that bend and on where it tightens at (−429, 3924)
  game.run(12 * 60, tractorOn)
  assert.ok(bend < 3, `the tractor passed ${bend.toFixed(1)} m from the bend at (−429, 3924)`)
  assert.ok(upright, "the tractor kept upright")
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

/** Eight steps on straightest from the lane of `road` nearest (x, y) headed `heading` (rad). */
const roadRun = (road: string, x: number, y: number, heading: number): Array<Step> => {
  const edge = edgeIndex(graph.trafficEdges.filter((e) => roadOf(e).name === road)).nearest(x, y),
    steps: Array<Step> = [{ edge, forward: facesForward(edge, heading) }]
  while (steps.length < 8) steps.push(straightOn(steps.at(-1)!))
  return steps
}

/** How far down `steps` (x, y) lies, m: along the lanes before the one nearest it, and along that one. */
const downRun = (steps: ReadonlyArray<Step>, x: number, y: number): number => {
  const near = steps.reduce(
    (best, st, k) =>
      distanceToEdge(st.edge, x, y) < distanceToEdge(steps[best]!.edge, x, y) ? k : best,
    0,
  )
  return (
    steps.slice(0, near).reduce((sum, st) => sum + laneOf(st.edge, st.forward).length, 0) +
    alongLane(laneOf(steps[near]!.edge, steps[near]!.forward), x, y)
  )
}

// Regression: drivers aimed 6 m + 0.6 s × speed ahead and cut right-hand bends by 1–1.6 m toward their inside, where a Panda hit
// the SP10's bank at 7 m/s and the house on Via Cesare Battisti's corner at 3.1 m/s.
test("traffic: a Panda at its cruise rounds a right-hand bend clear of what stands on its inside, the bank in the SP10's bend at (−563, 195) and the house in Via Cesare Battisti's at (−392, 470)", () => {
  for (const { road, from, heading, bend, seconds } of [
    {
      road: "Strada Provinciale 10 di Tenerano",
      from: { x: -541, y: 212 },
      heading: -130,
      bend: { x: -563, y: 195 },
      seconds: 6,
    },
    {
      road: "Via Cesare Battisti",
      from: { x: -405, y: 486 },
      heading: -50,
      bend: { x: -392, y: 470 },
      seconds: 4,
    },
  ]) {
    const steps = roadRun(road, from.x, from.y, (heading * Math.PI) / 180),
      lane = laneOf(steps[0]!.edge, steps[0]!.forward),
      speed = cruiseFor(roadOf(steps[0]!.edge), "panda")
    // the player 30 m left of the lane's start, out of the way
    const game = start(
      [],
      [
        { x: lane.x - lane.rx * 30, y: lane.y - lane.ry * 30, angle: 0 },
        { traffic: [onRun(steps, "panda", 0, speed)] },
      ],
      { alone: true },
    )
    game.run(seconds * 60)
    const car = game.world().vehicles[0]!
    assert.deepEqual(
      game.heard.impacts.filter((h) => h.hit === "wall"),
      [],
      `on ${road} at ${speed} m/s it hit what stands inside the bend`,
    )
    const past = downRun(steps, car.x, car.y) - downRun(steps, bend.x, bend.y)
    assert.ok(past > 5, `on ${road} it got ${past.toFixed(1)} m past the bend`)
  }
})

// Regression: every driver aimed 2 m + 0.4 s × speed ahead, and a truck or a bus, steering harder where its lane bends at a joint,
// swung wide in the SR445's left-hand bends, its right wheels off the road's edge, and overturned at 6–7 m/s.
test("traffic: a truck and a bus at their cruise round the SR445's left-hand bends at (1950, 3557) and (1270, 3274) upright", () => {
  for (const { model, from, heading, bend } of [
    { model: "truck", from: { x: 1865, y: 3581 }, heading: -5, bend: { x: 1950, y: 3557 } },
    { model: "bus", from: { x: 1204, y: 3241 }, heading: 20, bend: { x: 1270, y: 3274 } },
  ] as const) {
    const steps = roadRun(
        "Strada Regionale 445 della Garfagnana",
        from.x,
        from.y,
        (heading * Math.PI) / 180,
      ),
      lane = laneOf(steps[0]!.edge, steps[0]!.forward),
      speed = cruiseFor(roadOf(steps[0]!.edge), model)
    // the player 30 m left of the lane's start, out of the way
    const game = start(
      [],
      [
        { x: lane.x - lane.rx * 30, y: lane.y - lane.ry * 30, angle: 0 },
        { traffic: [onRun(steps, model, 0, speed)] },
      ],
      { alone: true },
    )
    let roll = 0
    game.run(12 * 60, () => {
      roll = Math.max(roll, Math.abs(game.world().vehicles[0]!.chassis.roll))
    })
    const car = game.world().vehicles[0]!
    assert.ok(
      roll < 0.5 * Ops.atan(RIGS[model].tipping),
      `the ${model} at ${speed} m/s rolled ${((roll * 180) / Math.PI).toFixed(1)}°`,
    )
    assert.deepEqual(
      game.heard.impacts.filter((h) => h.hit === "wall"),
      [],
      `the ${model} hit a wall`,
    )
    const past = downRun(steps, car.x, car.y) - downRun(steps, bend.x, bend.y)
    assert.ok(past > 20, `the ${model} got ${past.toFixed(1)} m past the bend`)
  }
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
    // each runs the way it came, the first up the run (+), the second down it (-), while on it: past its
    // end the road bends or meets another, where a tractor slows
    if (a.at < length) slowest = Math.min(slowest, a.speed)
    if (b.at > 0) slowest = Math.min(slowest, -b.speed)
    if (metAt < 0 && a.at > b.at) metAt = t / 60
  }
  assert.ok(metAt >= 0, "they passed")
  assert.ok(metAt < length / (2 * SPEED) + 5, `they passed after ${metAt.toFixed(1)} s`)
  assert.ok(
    slowest > 3,
    `the slower of the two went ${slowest.toFixed(2)} m/s: neither stopped or turned back`,
  )
})

/** The step after `step` when a bus and a Panda both have only that one way on, else none. */
const onlyWayOn = (step: Step): Step | undefined => {
  const node = endNode(step.edge, step.forward),
    bus = trafficOptions(node, step.edge, "bus"),
    panda = trafficOptions(node, step.edge, "panda")
  return bus.length === 1 && panda.length === 1 && bus[0]!.edge === panda[0]!.edge
    ? bus[0]
    : undefined
}

/** How long `step`'s lane is, m. */
const lengthOf = (step: Step) => laneOf(step.edge, step.forward).length

/**
 * The first bus stop the map has 120–200 m down a lane a bus drives, with the way there and 60 m on
 * the only one for a bus and a Panda: the steps from that lane on, the stop (its id and how far down
 * them), and the point a bus's middle stands at by it.
 */
const BUS_STOP_RUN = (() => {
  for (const edge of graph.trafficEdges) {
    if (!allowsModel(edge, "bus") || !allowsModel(edge, "panda")) continue
    for (const forward of [true, false]) {
      const first: Step = { edge, forward },
        second = onlyWayOn(first)
      if (second === undefined) continue
      const stop = stopAhead(first, second, 0, 200)
      if (stop === undefined || stop.gap < 120) continue
      const steps = [first, second]
      let length = lengthOf(first) + lengthOf(second)
      for (
        let on = onlyWayOn(second);
        on !== undefined && length < stop.gap + 60;
        on = onlyWayOn(on)
      ) {
        steps.push(on)
        length += lengthOf(on)
      }
      if (length < stop.gap + 60) continue
      let k = 0,
        down = stop.gap
      while (down > lengthOf(steps[k]!)) down -= lengthOf(steps[k++]!)
      const at = steps[k]!,
        lane = laneOf(at.edge, at.forward)
      return { steps, stop, point: lanePoint(lane, down, laneSide(at, "bus")), lane }
    }
  }
  throw new Error("no bus stop 120–200 m down a lane a bus drives")
})()

test("traffic: a bus stops within 2 m of a bus stop on its lane, its brakes sighing, waits 15–20 s and moves on, and a Panda behind it queues without honking or backing away", () => {
  const { steps, stop, point, lane } = BUS_STOP_RUN,
    road = roadOf(steps[0]!.edge),
    SPEED = Math.min(cruiseFor(road, "bus"), 12)
  // the player 25 m right of the stop, out of the way: traffic farther than 320 m from them is despawned
  const aside = { x: point.x + 25 * lane.rx, y: point.y + 25 * lane.ry }
  const game = start(
    [],
    [
      { ...aside, angle: 0 },
      { traffic: [onRun(steps, "bus", 25, SPEED), onRun(steps, "panda", 0, SPEED)] },
    ],
    { alone: true },
  )
  const of = (model: VehicleModel) => game.world().vehicles.find((v) => v.model === model)!
  const busId = of("bus").id,
    pandaId = of("panda").id
  const bumpers = (VEHICLES.panda.length + VEHICLES.bus.length) / 2
  let stoodAt: { readonly t: number; readonly pastStop: number } | undefined,
    leftAt = -1,
    pandaBack = 0,
    closest = Infinity,
    pandaStood = false,
    pandaAfter = 0
  game.run(45 * 60, (t) => {
    const bus = of("bus"),
      panda = of("panda")
    const busSpeed = Ops.hypot(bus.vx, bus.vy),
      pastStop = (bus.x - point.x) * lane.dx + (bus.y - point.y) * lane.dy
    if (stoodAt === undefined && game.heard.airBrakes.length > 0) stoodAt = { t, pastStop }
    if (stoodAt !== undefined && leftAt < 0 && busSpeed > 0.5 && t > stoodAt.t + 60) leftAt = t
    if (stoodAt !== undefined && leftAt < 0) {
      pandaBack = Math.min(pandaBack, panda.vx * lane.dx + panda.vy * lane.dy)
      closest = Math.min(closest, Ops.hypot(bus.x - panda.x, bus.y - panda.y) - bumpers)
      if (Ops.hypot(panda.vx, panda.vy) < 0.3) pandaStood = true
    }
    if (leftAt > 0) pandaAfter = Math.max(pandaAfter, Ops.hypot(panda.vx, panda.vy))
  })
  assert.ok(stoodAt !== undefined, "the bus stood at the stop")
  assert.equal(game.heard.airBrakes[0]!.car, busId, "its brakes sighed there")
  assert.ok(
    Math.abs(stoodAt.pastStop) <= 2,
    `the bus stood ${stoodAt.pastStop.toFixed(2)} m from the stop ${stop.id}`,
  )
  assert.ok(leftAt > 0, "the bus moved on")
  const waited = (leftAt - stoodAt.t) / 60
  // 15–20 s standing, then the second or so a bus takes to pass 0.5 m/s
  assert.ok(waited >= 15 && waited <= 21.5, `the bus stood ${waited.toFixed(1)} s`)
  assert.ok(pandaStood, "the Panda came up behind the bus and stood")
  assert.ok(closest >= 1.5, `the Panda came ${closest.toFixed(2)} m from the bus`)
  assert.ok(pandaBack > -0.3, `the Panda backed away at ${(-pandaBack).toFixed(2)} m/s`)
  assert.deepEqual(
    game.heard.honks.filter((h) => h.car === pandaId),
    [],
    "the Panda never honked",
  )
  const bus = of("bus")
  assert.ok(Ops.hypot(bus.x - point.x, bus.y - point.y) > 20, "the bus drove on from the stop")
  assert.ok(pandaAfter > 2, `the Panda drove on behind it, at ${pandaAfter.toFixed(2)} m/s`)
})
