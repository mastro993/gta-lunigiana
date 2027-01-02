import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { roadLevel } from "../map/ground.ts"
import { graph } from "../map/index.ts"
import { setTileSource, tileFromDisk } from "../map/source.ts"
import { dropTile, residentTiles, STEP_REACH, tilesOver } from "../map/tiles.ts"
import { laneOf, lanePoint, laneSide, roadOf, type Step, walkIndex, walkSide } from "../route.ts"
import { pedestrian, trafficCar } from "../spawning.ts"
import { roundWalkers } from "../systems/giving-room.ts"
import { BATTISTI, LOOK, rolling, start, straightOn } from "../testing.ts"
import { KNOCK_SPEED, PERSON_RADIUS } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"

/** The player out of the way: on foot, 45 m off the middle of `edge`. */
const aside = (edge: number) => ({ ...lanePoint(laneOf(edge, true), 0, 45), angle: 0 })

/** Where something stands `along` m down `step` and `side` m right of its middle, heading down it. */
const lanePose = (step: Step, along: number, side: number) => {
  const lane = laneOf(step.edge, step.forward)
  return { ...lanePoint(lane, along, side), angle: Ops.atan2(lane.dy, lane.dx) }
}

/** A walker `side` m off the middle and `along` m down `step`, on their way. */
const walker = (step: Step, along: number, side: number) =>
  pedestrian(
    LOOK,
    lanePose(step, along, side),
    { ...step, side },
    { mood: "walk", until: 0, fx: 0, fy: 0 },
  )

/** A Panda in the traffic at the start of `step`, doing `speed` m/s, `next` its way on. */
const panda = (step: Step, next: Step, speed: number) => {
  const side = laneSide(step, "panda")
  return trafficCar("panda", 0xb8312b, lanePose(step, 0, side), speed, { ...step, side }, next)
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

// Regression (#478): a driver beside someone on a bridge read the level of every vehicle facing the other way, wherever it stood, and
// the game stopped ("map tile -2_0 not loaded") where the browser had not loaded its tile. Node would read it from disk.
test("bridges: a car going round someone reads no tile past the ones the host keeps, whatever faces it far away", () => {
  const edge = walkIndex.nearest(4798.9, 3531.6),
    on = { edge, forward: true },
    next = straightOn(on),
    player = aside(edge),
    { angle } = lanePose(on, 0, 0)
  const far = { x: -412, y: 438, angle: angle + Math.PI }
  assert.ok(Vec2.distance(far, player) > 2 * STEP_REACH)
  const { run, world } = start(
    [],
    [
      player,
      {
        cars: [rolling("panda", far, 0, 0)],
        peds: [walker(next, 1, walkSide(roadOf(edge)))],
        traffic: [panda(on, next, 6)],
      },
    ],
    { alone: true },
  )
  run(1)
  const kept = new Set(
    tilesOver(
      player.x - STEP_REACH,
      player.y - STEP_REACH,
      player.x + STEP_REACH,
      player.y + STEP_REACH,
    ),
  )
  for (const key of residentTiles()) if (!kept.has(key)) dropTile(key)
  setTileSource((key) => (kept.has(key) ? tileFromDisk(key) : assert.fail(`tile ${key} read`)))
  try {
    run(60 * 5)
  } finally {
    setTileSource(tileFromDisk)
  }
  assert.equal(world().vehicles.length, 2)
})

// Regression (#478): a driver looked for oncoming cars no farther than the end of its next edge, 25 m, and pulled out into them.
test("bridges: on a 5 m wide one a car waits behind someone while another comes the other way near the middle, from 50 m off", () => {
  const edge = walkIndex.nearest(4798.9, 3531.6),
    on = { edge, forward: true },
    next = straightOn(on),
    lane = laneOf(edge, true),
    person = { x: 0, y: 0, angle: 0, long: PERSON_RADIUS, wide: PERSON_RADIUS, movesOn: true },
    half = { long: VEHICLES.panda.length / 2, wide: VEHICLES.panda.width / 2 },
    level = (p: Vec2.Vec2, e: number) => roadLevel(graph.edgeRoad(e), p.x, p.y)!
  // Down the road the driver sees, `m` m from it: a car coming the other way, 0.5 m to its side of the middle as it goes round someone itself.
  const coming = (m: number) => {
    let step = on,
      left = m
    while (left > laneOf(step.edge, step.forward).length) {
      left -= laneOf(step.edge, step.forward).length
      step = straightOn(step)
    }
    const pose = lanePose(step, left, -0.5)
    return { ...pose, ...half, angle: pose.angle + Math.PI, level: level(pose, step.edge) }
  }
  const side = laneSide(on, "panda"),
    at = lanePoint(lane, 0, side),
    ahead = lanePoint(lane, 10, walkSide(roadOf(edge))),
    round = (vehicles: ReadonlyArray<ReturnType<typeof coming>>) =>
      roundWalkers(
        { ...at, ...half, side, along: 0 },
        on,
        next,
        30,
        [{ ...person, ...ahead, level: level(ahead, edge) }],
        vehicles,
      )
  assert.ok((round([])?.most ?? side) < side, "nobody coming: nearer the middle")
  for (const m of [15, 25, 35, 45]) assert.equal(round([coming(m)]), undefined, `${m} m off`)
  assert.deepEqual(
    round([{ ...coming(35), angle: lanePose(on, 0, 0).angle }]),
    round([]),
    "going its way",
  )
})

test("roundWalkers: a driver minds only who stands on its road by a bridge, creeps past where it is tight, and goes on once beside them", () => {
  const bridge = walkIndex.nearest(4798.9, 3531.6),
    { length, width } = VEHICLES.panda
  // What a Panda at the start of `edge` does about someone `along` m down it and `off` m right of its middle, `below` m under the road.
  const round = (
    edge: number,
    { along = 10, off = walkSide(roadOf(edge)), below = 0 },
    oncoming?: { readonly off: number; readonly below: number },
  ) => {
    const on = { edge, forward: true },
      side = laneSide(on, "panda")
    const body = (at: number, right: number, under: number) => {
      const pose = lanePose(on, at, right)
      return { ...pose, level: roadLevel(graph.edgeRoad(edge), pose.x, pose.y)! - under }
    }
    return roundWalkers(
      { ...lanePose(on, 0, side), long: length / 2, wide: width / 2, side, along: 0 },
      on,
      straightOn(on),
      30,
      [{ ...body(along, off, below), long: PERSON_RADIUS, wide: PERSON_RADIUS, movesOn: true }],
      oncoming === undefined
        ? []
        : [
            {
              ...body(15, oncoming.off, oncoming.below),
              angle: lanePose(on, 0, 0).angle + Math.PI,
              long: length / 2,
              wide: width / 2,
            },
          ],
    )
  }
  const free = round(bridge, {})
  assert.ok(free?.most !== undefined && free.speed === undefined, "round them at its own pace")
  assert.equal(round(bridge, { below: 5 }), undefined, "someone under the deck")
  assert.equal(round(BATTISTI.edge, {}), undefined, "someone on a street far from a bridge")
  assert.equal(round(bridge, {}, { off: -0.5, below: 0 }), undefined, "a car coming")
  assert.deepEqual(round(bridge, {}, { off: -0.5, below: 5 }), free, "a car under the deck")
  assert.deepEqual(round(bridge, {}, { off: 8, below: 0 }), free, "a car parked off the road")
  const near = { along: length / 2 + 1 }
  assert.ok(round(bridge, near, { off: -0.5, below: 0 })?.most !== undefined, "beside them already")
  // The car on the road's middle, 0.35 m from them.
  const tight = round(bridge, { ...near, off: width / 2 + PERSON_RADIUS + 0.35 })?.speed
  assert.ok(tight !== undefined && tight < KNOCK_SPEED, `${tight} m/s with little room`)
})

// Regression (#478): past the joint of two edges the driver no longer saw who it was passing, and swung back at them.
test("bridges: a car keeps its line until its tail is past someone, over the joint of two edges too", () => {
  const edge = walkIndex.nearest(4798.9, 3531.6),
    on = { edge, forward: true },
    next = straightOn(on),
    lane = laneOf(next.edge, next.forward),
    side = laneSide(next, "panda"),
    before = lanePoint(laneOf(edge, true), laneOf(edge, true).length - 1, walkSide(roadOf(edge)))
  const round = (along: number) =>
    roundWalkers(
      {
        ...lanePoint(lane, along, side),
        long: VEHICLES.panda.length / 2,
        wide: VEHICLES.panda.width / 2,
        side,
        along,
      },
      next,
      straightOn(next),
      30,
      [
        {
          ...before,
          angle: 0,
          long: PERSON_RADIUS,
          wide: PERSON_RADIUS,
          movesOn: true,
          level: roadLevel(graph.edgeRoad(edge), before.x, before.y)!,
        },
      ],
      [],
    )
  assert.ok((round(0.5)?.most ?? side) < side, "beside them")
  assert.equal(round(6), undefined, "past them")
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
