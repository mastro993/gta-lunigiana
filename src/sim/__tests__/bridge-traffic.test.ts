import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { roadLevel } from "../map/ground.ts"
import { graph } from "../map/index.ts"
import { laneOf, lanePoint, laneSide, roadOf, type Step, walkIndex, walkSide } from "../route.ts"
import { pedestrian, trafficCar } from "../spawning.ts"
import { LOOK, rolling, start, straightOn } from "../testing.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"

/** The player out of the way: on foot, 45 m off the middle of `edge`. */
const aside = (edge: number) => ({ ...lanePoint(laneOf(edge, true), 0, 45), angle: 0 })

/** A walker `side` m off the middle and `along` m down `step`, on their way. */
const walker = (step: Step, along: number, side: number) => {
  const lane = laneOf(step.edge, step.forward)
  return pedestrian(
    LOOK,
    { ...lanePoint(lane, along, side), angle: Ops.atan2(lane.dy, lane.dx) },
    { ...step, side },
    { mood: "walk", until: 0, fx: 0, fy: 0 },
  )
}

/** A Panda in the traffic at the start of `step`, doing `speed` m/s, `next` its way on. */
const panda = (step: Step, next: Step, speed: number) => {
  const lane = laneOf(step.edge, step.forward),
    side = laneSide(step, "panda")
  return trafficCar(
    "panda",
    0xb8312b,
    { ...lanePoint(lane, 0, side), angle: Ops.atan2(lane.dy, lane.dx) },
    speed,
    { ...step, side },
    next,
  )
}

// Regression (#478): walking inside the railing of a bridge 5.2 m wide, someone held the cars behind them to their own pace to its
// far end, 55 s, where they had walked past its deck and the cars drove by.
test("bridges: on a 5 m wide one a car goes round someone walking ahead of it, without touching or scaring them", () => {
  const edge = walkIndex.nearest(4798.9, 3531.6)
  assert.ok(roadOf(edge).bridge === true && roadOf(edge).w < 5.5)
  const on = { edge, forward: true },
    next = straightOn(on),
    side = walkSide(roadOf(edge))
  const { run, world, heard } = start(
    [],
    [aside(edge), { peds: [walker(next, 1, side)], traffic: [panda(on, next, 6)] }],
    { alone: true },
  )
  const lane = laneOf(edge, true),
    along = (p: Vec2.Vec2) => (p.x - lane.x) * lane.dx + (p.y - lane.y) * lane.dy
  const moods = new Set<string>()
  run(60 * 8, () => moods.add(world().peds[0]!.mood))
  const { peds, vehicles } = world()
  assert.ok(
    along(vehicles[0]!) > along(peds[0]!) + 5,
    `the car ${along(vehicles[0]!).toFixed(1)} m down the bridge, the walker ${along(peds[0]!).toFixed(1)}`,
  )
  assert.ok(!moods.has("flee"), [...moods].join(", "))
  assert.deepEqual(
    heard.impacts.filter((i) => i.hit === "person"),
    [],
  )
})

// Regression (#478): on a bridge with little more than a car's width between the railings they ran along it from every car.
test("bridges: on a narrow one someone stands by the railing while a car driven at 5 m/s goes by, and is not hit", () => {
  const edge = walkIndex.nearest(-1832, 3305)
  assert.ok(roadOf(edge).bridge === true && roadOf(edge).name === "Via Borgo Lucido")
  const lane = laneOf(edge, true),
    side = walkSide(roadOf(edge)),
    // It keeps to the other railing, 0.4 m from them.
    car = lanePoint(lane, 0, side - PERSON_RADIUS - 0.4 - VEHICLES.panda.width / 2)
  for (const forward of [true, false]) {
    const at = lane.length / 2
    const { run, world, heard } = start(
      [],
      [
        aside(edge),
        {
          cars: [
            rolling(
              "panda",
              { ...car, angle: Ops.atan2(lane.dy, lane.dx) },
              5,
              0.3,
              0,
              roadLevel(graph.edgeRoad(edge), car.x, car.y),
            ),
          ],
          peds: [
            walker({ edge, forward }, forward ? at : lane.length - at, forward ? side : -side),
          ],
        },
      ],
      { alone: true },
    )
    const moods = new Set<string>()
    run(60 * 4, () => moods.add(world().peds[0]!.mood))
    assert.ok(moods.has("look") && !moods.has("flee"), [...moods].join(", "))
    assert.deepEqual(
      heard.impacts.filter((i) => i.hit === "person"),
      [],
    )
  }
})
