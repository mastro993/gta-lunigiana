import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Random, type Vec2 } from "@typeonce/ritmo-math"

import { RIGS, settle } from "../chassis.ts"
import { isWalkEdge, midpointOf, walkIndex } from "../edges.ts"
import { Game, SetClock, SetHandling, SetPlayer, SetWeather } from "../index.ts"
import { graph, inPlay, MAP } from "../map/index.ts"
import { tileKey } from "../map/kinds.ts"
import { setTileSource, tileFromDisk } from "../map/source.ts"
import { dropTile, FROZEN_BEYOND, provideTile, STEP_REACH, tilesOver } from "../map/tiles.ts"
import { EDGE_REACH } from "../population/density.ts"
import {
  allowsModel,
  cruiseSpeed,
  edgeIndex,
  endNode,
  facesForward,
  laneOf,
  lanePoint,
  laneSide,
  nextTrafficEdge,
  nextWalkEdge,
  roadOf,
  WALK_AHEAD,
  walkSide,
} from "../route.ts"
import { Chassis, Time } from "../schema.ts"
import { parkedCar, pedestrian, rollingChassis, trafficCar } from "../spawning.ts"
import { inReach, PEOPLE_BEYOND } from "../systems/reach.ts"
import { press } from "../testing-controls.ts"
import { battistiTraffic, door, LOOK, ON_BATTISTI, rolling, start, wear } from "../testing.ts"

const START = MAP.spawns.player
/** How far from `a` along either axis `b` lies, m. */
const apart = (a: Vec2.Vec2, b: Vec2.Vec2) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y))
/** How far `p` is from the start along its farther axis, m. */
const off = (p: Vec2.Vec2) => apart(p, START)
/** The parked spot farthest from the start, found by geometry so the test survives a map rebuild: its tiles lie off the start's. */
const FAR_SPOT = MAP.spawns.parked.reduce((a, b) => (off(b) > off(a) ? b : a))
const AWAY = { x: FAR_SPOT.x, y: FAR_SPOT.y, angle: FAR_SPOT.angle }
/** A point `m` metres along `pose`'s heading. */
const ahead = (pose: typeof AWAY, m: number) => ({
  ...pose,
  x: pose.x + Ops.cos(pose.angle) * m,
  y: pose.y + Ops.sin(pose.angle) * m,
})
/**
 * The point `m` m from `AWAY` toward the start, so in play whichever edge the far spot lies by (since
 * Sarzana's part, 11 m in from the box's west edge, heading east: a point behind it lay off the map,
 * and `SetPlayer` keeps to the play area).
 */
const toward = (m: number) => {
  const d = Ops.hypot(START.x - AWAY.x, START.y - AWAY.y)
  return {
    x: AWAY.x + ((START.x - AWAY.x) * m) / d,
    y: AWAY.y + ((START.y - AWAY.y) * m) / d,
    angle: 0,
  }
}
/** Where the player comes within reach of `AWAY`'s vehicles: 50 m inside `FROZEN_BEYOND` of it. */
const WITHIN = toward(FROZEN_BEYOND - 50)
/** Where the player comes within reach of `AWAY`'s vehicles and people: 50 m inside `PEOPLE_BEYOND` of it. */
const CLOSE = toward(PEOPLE_BEYOND - 50)

test("reach: within FROZEN_BEYOND along both axes (Chebyshev), and everywhere with no player", () => {
  const p = { x: 100, y: -200 }
  assert.ok(inReach({ x: 100 + FROZEN_BEYOND, y: -200 - FROZEN_BEYOND }, p))
  assert.ok(!inReach({ x: 100 + FROZEN_BEYOND + 0.01, y: -200 }, p))
  assert.ok(!inReach({ x: 100, y: -200 - FROZEN_BEYOND - 0.01 }, p))
  assert.ok(inReach({ x: 1e6, y: 1e6 }, undefined))
})

test("freeze: cars past FROZEN_BEYOND keep their state bit for bit, tagged Frozen, and read no tile, rolling and touching; within reach they move again, the tag off", () => {
  assert.ok(off(AWAY) > 2 * STEP_REACH, `the far spot ${off(AWAY)} m out`)
  assert.ok(inPlay(WITHIN.x, WITHIN.y), "the player comes within reach in play")
  // Rolling on at 5 m/s with its throttle on, its tail in a parked car's nose: awake, it would drive off and the two be shoved apart.
  const game = start(
    [],
    [
      { ...START },
      { cars: [rolling("panda", AWAY, 5, 0.3), parkedCar("panda", 0x3d6155, ahead(AWAY, -3))] },
    ],
  )
  const cars = () => game.world().vehicles.filter((v) => off(v) > FROZEN_BEYOND)
  // Their state but the tag, which their first step beyond reach sets.
  const state = () => cars().map((car) => ({ ...car, frozen: false }))
  const before = cars()
  assert.equal(before.length, 2)
  // The host's residency: the start's square in memory, the far cars' tiles gone, and no source to fetch them from.
  const near = tilesOver(
    START.x - STEP_REACH,
    START.y - STEP_REACH,
    START.x + STEP_REACH,
    START.y + STEP_REACH,
  )
  const gone = tilesOver(AWAY.x - 50, AWAY.y - 50, AWAY.x + 50, AWAY.y + 50).filter(
    (key) => !near.includes(key),
  )
  assert.ok(gone.includes(tilesOver(AWAY.x, AWAY.y, AWAY.x, AWAY.y)[0]!), `${gone} hold the cars`)
  try {
    for (const key of near) provideTile(tileFromDisk(key))
    setTileSource(undefined)
    for (const key of gone) dropTile(key)
    game.run(120)
    assert.deepEqual(state(), before)
    assert.ok(
      cars().every((v) => v.frozen),
      "tagged Frozen",
    )
  } finally {
    setTileSource(tileFromDisk)
  }
  // The player comes within reach: they roll on and the parked car is shoved.
  game.runtime.send(SetPlayer, WITHIN)
  game.run(30)
  const now = (throttle: number) => {
    const { id } = before.find((v) => v.input.throttle === throttle)!
    return game.world().vehicles.find((v) => v.id === id)!
  }
  const rolled = now(0.3),
    shoved = now(0)
  assert.ok(Ops.hypot(rolled.x - AWAY.x, rolled.y - AWAY.y) > 1, "the rolling car moved on")
  assert.ok(
    Ops.hypot(shoved.x - ahead(AWAY, -3).x, shoved.y - ahead(AWAY, -3).y) > 0.1,
    "and shoved the parked one",
  )
  assert.ok(!rolled.frozen && !shoved.frozen, "their tags off")
})

// Review of #64: CrashDamage abandoned every destroyed traffic car, and its fleeing driver read the walls there, frozen or not.
/** The people fleeing within 15 m of the wreck. */
const fleeing = (game: ReturnType<typeof start>) =>
  game.world().peds.filter((p) => p.mood === "flee" && Ops.hypot(p.x - AWAY.x, p.y - AWAY.y) < 15)

/**
 * A traffic wreck at `AWAY`, frozen with no tile read there, then the player jumps to `player`, the host holding only that
 * square's tiles for two steps: the wreck and the drivers fleeing it after each.
 */
const wreckSeenFrom = (player: typeof AWAY) => {
  const game = start([], [{ ...START }, { traffic: [battistiTraffic(0xd4a85e, AWAY)] }])
  const wreck = () => game.world().vehicles.find((v) => off(v) > FROZEN_BEYOND)
  const square = (at: Vec2.Vec2) =>
    tilesOver(at.x - STEP_REACH, at.y - STEP_REACH, at.x + STEP_REACH, at.y + STEP_REACH)
  const hold = (kept: ReadonlyArray<string>) => {
    for (const key of kept) provideTile(tileFromDisk(key))
    setTileSource(undefined)
    for (const { i, j } of MAP.tiles) if (!kept.includes(tileKey(i, j))) dropTile(tileKey(i, j))
  }
  try {
    hold(square(START))
    assert.ok(game.runtime.tick(wear(1)).ok)
    game.run(10)
    assert.equal(wreck()?.traffic, true, "frozen, still traffic")
  } finally {
    setTileSource(tileFromDisk)
  }
  const drivers: number[] = []
  try {
    hold(square(player))
    game.runtime.send(SetPlayer, player)
    for (let step = 0; step < 2; step++) {
      game.run(1)
      drivers.push(fleeing(game).length)
    }
  } finally {
    setTileSource(tileFromDisk)
  }
  return { abandoned: wreck()?.traffic === false, drivers }
}

// A driver spawned beyond `PEOPLE_BEYOND` would be left behind a step later, after `Pedestrians` has moved him and
// (reaching his lane's end) read the map up to 720 m out (`nextWalkEdge`), past the 600 m held (`STEP_REACH`).
test("a traffic wreck beyond reach is abandoned once the player comes within reach, its driver fleeing only within PEOPLE_BEYOND", () => {
  assert.ok(apart(WITHIN, AWAY) > PEOPLE_BEYOND && apart(CLOSE, AWAY) <= PEOPLE_BEYOND)
  const near = wreckSeenFrom(CLOSE)
  assert.ok(near.abandoned, "abandoned")
  assert.deepEqual(near.drivers, [1, 1], "its driver flees")
  const far = wreckSeenFrom(WITHIN)
  assert.ok(far.abandoned, "abandoned")
  assert.deepEqual(
    far.drivers,
    [0, 0],
    "with no driver, whom the jump would leave behind a step on",
  )
})

// Regression: people and animals went only at Populate's half-second sweep, so after a jump those left behind read the map
// where the host keeps it no longer: "map tile i_j not loaded".
test("a jump: the people and animals left beyond reach go at once, and nothing reads the map at the old place", () => {
  const game = start()
  game.run(1)
  const { peds, animals } = game.world()
  assert.ok(
    peds.length > 0 && animals.length > 0,
    `${peds.length} people, ${animals.length} animals`,
  )
  game.runtime.send(SetPlayer, AWAY)
  game.run(1)
  assert.ok(game.world().peds.every((p) => inReach(p, AWAY, PEOPLE_BEYOND)))
  assert.ok(game.world().animals.every((a) => inReach(a, AWAY)))
  const there = tilesOver(
    AWAY.x - STEP_REACH,
    AWAY.y - STEP_REACH,
    AWAY.x + STEP_REACH,
    AWAY.y + STEP_REACH,
  )
  try {
    for (const key of there) provideTile(tileFromDisk(key))
    setTileSource(undefined)
    for (const { i, j } of MAP.tiles) if (!there.includes(tileKey(i, j))) dropTile(tileKey(i, j))
    game.run(60)
  } finally {
    setTileSource(tileFromDisk)
  }
})

/** The end of `edge` a walker leaves it by going `forward` or back. */
const endOf = (edge: number, forward: boolean) => (forward ? graph.edgeB(edge) : graph.edgeA(edge))

/**
 * A walker's way to be caught out by a jump, found by geometry: a parked spot far from where the other tests here play (the
 * residents of an edge are worked out once, on first use, so the edges it reads must not have been asked yet), and a walk node
 * 300 to 500 m from it (past `PEOPLE_BEYOND`, within `FROZEN_BEYOND`) where a way ahead that the walker weighs when it arrives
 * (`wayAhead` in route.ts: the last edge of each way, where it stops at `WALK_AHEAD` m of path or at a dead end, read within
 * `EDGE_REACH` m of its midpoint) reads a tile that is not over the spot's step reach.
 */
const findStranded = () => {
  const reads = (edge: number, node: number, held: ReadonlySet<string>) => {
    const queue = [{ edge, from: node, gone: graph.edgeLength(edge) }],
      seen = new Set([edge])
    for (let i = 0; i < queue.length; i++) {
      const { edge: e, from, gone } = queue[i]!
      const node = graph.edgeA(e) === from ? graph.edgeB(e) : graph.edgeA(e)
      const on =
        gone < WALK_AHEAD
          ? graph.edgesAt(node).filter((next) => isWalkEdge(next) && !seen.has(next))
          : []
      if (on.length === 0) {
        // The last edge of a way, the one `wayAhead` reads the residents of.
        const mid = midpointOf(e)
        if (
          tilesOver(
            mid.x - EDGE_REACH,
            mid.y - EDGE_REACH,
            mid.x + EDGE_REACH,
            mid.y + EDGE_REACH,
          ).some((key) => !held.has(key))
        )
          return true
      }
      for (const next of on) {
        seen.add(next)
        queue.push({ edge: next, from: node, gone: gone + graph.edgeLength(next) })
      }
    }
    return false
  }
  for (const spot of MAP.spawns.parked) {
    if (apart(spot, START) < 2 * STEP_REACH || apart(spot, AWAY) < 2 * STEP_REACH) continue
    const held = new Set(
      tilesOver(spot.x - STEP_REACH, spot.y - STEP_REACH, spot.x + STEP_REACH, spot.y + STEP_REACH),
    )
    for (const edge of walkIndex.around(spot.x, spot.y, [300, 500]))
      for (const forward of [true, false]) {
        const node = endOf(edge, forward),
          at = { x: graph.nodeX(node), y: graph.nodeY(node) }
        if (apart(at, spot) < 300 || apart(at, spot) > 500) continue
        const options = graph.edgesAt(node).filter((e) => e !== edge && isWalkEdge(e))
        if (options.some((e) => reads(e, node, held)))
          return { spot: { x: spot.x, y: spot.y, angle: spot.angle }, edge, forward, held }
      }
  }
  throw new Error("no walk node 300 to 500 m from a parked spot reads past its step reach")
}

/** Each step's number, as the clock counts it. */
const StepNow = Game.Inspector(
  "Test/StepNow",
  { resources: { time: Game.System.readResource(Time) } },
  ({ resources }) => resources.time.get().step,
)

/** A walker 0.32 m short of the end of the lane `findStranded` found, alone with the player on it, the memos cold. */
const strandedWalker = () => {
  const stranded = findStranded(),
    { edge, forward } = stranded
  const lane = laneOf(edge, forward)
  // 0.32 m short of the lane's end: it arrives (within 0.3 m, `alongRoute`) a few steps after the jump's own, as it picks up its pace.
  const at = {
    ...lanePoint(lane, lane.length - 0.32, walkSide(roadOf(edge))),
    angle: Ops.atan2(lane.dy, lane.dx),
  }
  const walker = pedestrian(
    LOOK,
    at,
    { edge, forward, side: walkSide(roadOf(edge)) },
    { mood: "walk", until: 0, fx: 0, fy: 0 },
  )
  const game = start([], [at, { peds: [walker] }], { alone: true })
  // Populate's half-second sweep (which would take a walker this far out, and spawns people round the player) is 30 steps off, and the memos are cold.
  assert.ok(game.runtime.inspect(StepNow) < 10)
  return { ...stranded, at, game }
}

// Regression: people left 250 to 500 m behind by a jump kept stepping, and a walker arriving at a node weighed the ways on
// by the residents up to 300 m farther out, past the 600 m the host keeps in memory: "map tile i_j not loaded".
test("a jump: a walker left 300 to 500 m behind, about to choose its next way, goes at once, so no tile past the step reach is read", () => {
  const { spot, edge, forward, held, game } = strandedWalker()
  // The host holds the target's square and the old place's tiles for the jump's step, and lets the old ones go after it.
  game.runtime.send(SetPlayer, spot)
  game.run(1)
  try {
    for (const { i, j } of MAP.tiles) if (!held.has(tileKey(i, j))) dropTile(tileKey(i, j))
    setTileSource(undefined)
    game.run(20)
    // The geometry holds: choosing there reads past the tiles in memory (a throw keeps nothing in the memos, so they were cold).
    assert.throws(
      () => nextWalkEdge(endOf(edge, forward), edge, Random.make(1)),
      /map tile .* not loaded/,
    )
  } finally {
    setTileSource(tileFromDisk)
  }
  assert.equal(game.world().peds.length, 0, "left behind")
})

// The control of the test above: the same walker and world, the player jumping to within `PEOPLE_BEYOND` of it, all tiles kept,
// so it stays and chooses its next way: it is the jump that takes the walker away there, and it is at that node that it turns.
test("a jump: the same walker, left within PEOPLE_BEYOND, stays on its edge for the jump's step and turns onto another within 20 steps", () => {
  const { edge, forward, at, spot, game } = strandedWalker()
  const d = apart(at, spot),
    near = { x: at.x + ((spot.x - at.x) * 60) / d, y: at.y + ((spot.y - at.y) * 60) / d, angle: 0 }
  assert.ok(inPlay(near.x, near.y) && apart(near, at) <= PEOPLE_BEYOND)
  const routeOf = () => game.world().peds[0]?.route
  game.runtime.send(SetPlayer, near)
  game.run(1)
  assert.equal(routeOf()?.edge, edge, "on its edge after the jump's step")
  assert.equal(routeOf()?.forward, forward)
  game.run(20)
  assert.ok(routeOf() !== undefined && routeOf()!.edge !== edge, "turned onto another edge")
})

// Regression: the braking cone took in what stood near the far side of the circle the wheels steer, a few metres "ahead" across
// it, and the driver read the ground all round the arc to there: "map tile -7_-4 not loaded" 2 km from the player at 40 m/s.
test("a traffic car steering a gentle curve reads no tile across its circle: what stands on the far side is not in its cone", () => {
  // Rolling at 8 m/s on Via Cesare Battisti, its wheels turned for a circle of 900 m to the left (a curvature just over the
  // cone's 0.001 per m), the player on foot 10 m behind it; a car parked across that circle, 6 m ahead along the heading.
  const radius = 900,
    steer = Ops.atan(RIGS.panda.wheelbase / radius),
    at = ON_BATTISTI,
    across = { x: at.x - Ops.sin(at.angle) * 2 * radius, y: at.y + Ops.cos(at.angle) * 2 * radius },
    opposite = ahead({ ...across, angle: at.angle }, 6)
  const traffic = Game.Command.extend(battistiTraffic(0x3d6155, at, 8), [
    Chassis,
    { ...rollingChassis("panda", at, 8), steer },
  ])
  const scene = (cars: ReadonlyArray<ReturnType<typeof parkedCar>>) =>
    start([], [ahead(at, -10), { traffic: [traffic], cars }], { alone: true })
  const near = tilesOver(at.x - STEP_REACH, at.y - STEP_REACH, at.x + STEP_REACH, at.y + STEP_REACH)
  assert.ok(
    !near.includes(tilesOver(opposite.x, opposite.y, opposite.x, opposite.y)[0]!),
    "the parked car's tile lies beyond the player's",
  )
  const driven = (cars: ReadonlyArray<ReturnType<typeof parkedCar>>) => {
    const game = scene(cars)
    try {
      for (const key of near) provideTile(tileFromDisk(key))
      setTileSource(undefined)
      for (const { i, j } of MAP.tiles) if (!near.includes(tileKey(i, j))) dropTile(tileKey(i, j))
      game.run(1)
    } finally {
      setTileSource(tileFromDisk)
    }
    return game.world().vehicles.find((v) => v.traffic)!.input
  }
  assert.deepEqual(driven([parkedCar("panda", 0xb8312b, opposite)]), driven([]))
})

// Regression: a straight cone reaches 8 m + 1.2 s of speed plus the stop at FOLLOW, over the grip left, and a laden truck held
// back by what it finds there reads its level all the way: up to 125 m out at the motorway's 30 m/s, past the 100 m between
// FROZEN_BEYOND and STEP_REACH, so near the edge of reach it read a tile the host had dropped.
test("a traffic truck at the edge of reach reads no tile past it: what its cone finds farther on still holds it back", () => {
  // The A15 southbound where it crosses the tile seam at y = 2000 m, found by geometry: the start of its truck lane 104 m north of
  // the seam, the player FROZEN_BEYOND behind it, a car parked 112 m on in the lane, in the rain at 24 m/s.
  const motorway = graph.trafficEdges.filter(
      (e) => cruiseSpeed(roadOf(e)) === 30 && allowsModel(e, "truck"),
    ),
    edge = edgeIndex(motorway).nearest(-16590, 2095),
    forward = facesForward(edge, -Math.PI / 2),
    lane = laneOf(edge, forward),
    route = { edge, forward, side: laneSide({ edge, forward }, "truck") },
    at = { ...lanePoint(lane, 0, route.side), angle: Ops.atan2(lane.dy, lane.dx) },
    player = { x: at.x, y: at.y + FROZEN_BEYOND, angle: 0 },
    parked = ahead(at, 112)
  const truck = trafficCar(
    "truck",
    0x3d6155,
    at,
    24,
    route,
    nextTrafficEdge(endNode(edge, forward), edge, "truck", Random.make(1)),
  )
  const near = tilesOver(
    player.x - STEP_REACH,
    player.y - STEP_REACH,
    player.x + STEP_REACH,
    player.y + STEP_REACH,
  )
  assert.ok(inReach(at, player), "the truck steps")
  assert.ok(
    !near.includes(tilesOver(parked.x, parked.y, parked.x, parked.y)[0]!),
    "the parked car's tile lies beyond the player's",
  )
  const driven = (cars: ReadonlyArray<ReturnType<typeof parkedCar>>) => {
    const game = start([], [player, { traffic: [truck], cars }], { alone: true })
    game.runtime.send(SetHandling, { key: "weatherGrip", value: 1 })
    game.runtime.send(SetClock, { rate: 0 })
    game.runtime.send(SetWeather, { regime: "storm", settle: true })
    try {
      for (const key of near) provideTile(tileFromDisk(key))
      setTileSource(undefined)
      for (const { i, j } of MAP.tiles) if (!near.includes(tileKey(i, j))) dropTile(tileKey(i, j))
      game.run(1)
    } finally {
      setTileSource(tileFromDisk)
    }
    return game.world().vehicles.find((v) => v.traffic)!.input
  }
  const free = driven([]),
    held = driven([parkedCar("panda", 0xb8312b, parked)])
  assert.ok(
    held.throttle < free.throttle - 0.2,
    `held back: throttle ${held.throttle.toFixed(2)} for the parked car, ${free.throttle.toFixed(2)} with none`,
  )
})

test("SetPlayer: on foot the player stands still at the pose; driving, the car is settled there; off the map or not a number, it is dropped", () => {
  const to = ahead(ON_BATTISTI, 40)
  const foot = start([], [door(ON_BATTISTI)])
  foot.runtime.send(SetPlayer, to)
  foot.run(1)
  assert.deepEqual(
    [foot.view()!.prev, foot.view()!.pose, foot.view()!.velocity],
    [to, to, { x: 0, y: 0 }],
  )
  for (const bad of [
    // oxlint-disable-next-line ritmo/no-infinity-in-simulation-data -- a request the sim must drop, never saved
    { ...to, x: Number.NaN },
    // oxlint-disable-next-line ritmo/no-infinity-in-simulation-data -- a request the sim must drop, never saved
    { ...to, angle: Number.POSITIVE_INFINITY },
    { ...to, x: MAP.bounds.maxX + 1 },
  ]) {
    foot.runtime.send(SetPlayer, bad)
    foot.run(1)
    assert.deepEqual(foot.view()!.pose, to, JSON.stringify(bad))
  }

  const car = start(press(0, "action"), [
    door(ON_BATTISTI),
    { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] },
  ])
  car.run(1)
  assert.equal(car.view()?.mode, "driving")
  const far = { x: FAR_SPOT.x, y: FAR_SPOT.y, angle: FAR_SPOT.angle + 0.3 }
  car.runtime.send(SetPlayer, far)
  car.run(1)
  const moved = car.world().vehicles.find((v) => v.stolen)!
  assert.equal(car.view()?.mode, "driving")
  assert.deepEqual({ x: moved.x, y: moved.y, angle: moved.angle }, far)
  assert.deepEqual([moved.vx, moved.vy, moved.spin], [0, 0, 0])
  assert.deepEqual(moved.chassis, settle("panda", far))
  assert.deepEqual([car.view()!.prev, car.view()!.pose], [far, far])
})
