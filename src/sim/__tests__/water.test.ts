import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { overturned, rigFor, settle, wheelsAt } from "../chassis.ts"
import { pointInRing } from "../collide.ts"
import { integrate } from "../dynamics.ts"
import { REAL_HANDLING } from "../handling.ts"
import {
  Game,
  PlayerInput,
  makeRuntime,
  Roam,
  SetClock,
  SetPlayer,
  SetWeather,
  setup,
  SkyView,
  update,
} from "../index.ts"
import { roadsNear } from "../map/__tests__/vectors-near.ts"
import { atGrade, deckNear } from "../map/ground.ts"
import { ONE_LEVEL } from "../map/kinds.ts"
import { placeAt } from "../map/tiles.ts"
import { walkIndex } from "../route.ts"
import { Rivers } from "../schema.ts"
import { utcFromRome, daysFromCivil, DAY } from "../sky/calendar.ts"
import { animal, parkedCar, pedestrian } from "../spawning.ts"
import { drowns } from "../systems/physics.ts"
import { press, scripted, type Timeline } from "../testing-controls.ts"
import { door, flood, jsonSave, LOOK, start, World } from "../testing.ts"
import { WALK_SPEED } from "../tuning.ts"
import { VEHICLES } from "../vehicles.ts"
import { waterUnder } from "../water/rivers.ts"
import { MEAN, SPATE } from "./flows.ts"
import { atLucido, LUCIDO, SWIM, swimCast } from "./lucido.ts"
import { assertVergesDry } from "./verges.ts"

const acrossOf = (p: Vec2.Vec2) => (p.x - LUCIDO.x) * LUCIDO.ax + (p.y - LUCIDO.y) * LUCIDO.ay
const downOf = (p: Vec2.Vec2) => (p.x - LUCIDO.x) * LUCIDO.ux + (p.y - LUCIDO.y) * LUCIDO.uy

test("the Lucido below Monzone at its mean flow is a third of a metre deep and slow; in a spate a metre, too fast to stand in", () => {
  const mean = waterUnder(LUCIDO.x, LUCIDO.y, MEAN)!,
    spate = waterUnder(LUCIDO.x, LUCIDO.y, SPATE)!
  assert.ok(mean.depth > 0.1 && mean.depth < 0.4, `${mean.depth.toFixed(2)} m at the mean`)
  assert.ok(Vec2.length({ x: mean.vx, y: mean.vy }) < 0.7)
  assert.ok(spate.depth > 0.8 && spate.depth < 1.5, `${spate.depth.toFixed(2)} m in the spate`)
  // An adult's footing goes at a depth × speed of 1.2 m²/s (Cox et al. 2010).
  assert.ok(spate.depth * Vec2.length({ x: spate.vx, y: spate.vy }) > 1.2)
  // Downstream, and slower toward the banks.
  assert.ok(mean.vx * LUCIDO.ux + mean.vy * LUCIDO.uy > 0)
  const edge = waterUnder(atLucido(5).x, atLucido(5).y, SPATE)!
  assert.ok(Vec2.length({ x: edge.vx, y: edge.vy }) < Vec2.length({ x: spate.vx, y: spate.vy }))
})

test("wading: at the mean flow the player walks across the Lucido on his feet, slower than on land", () => {
  const timeline: Timeline = [{ frame: 0, press: ["up"] }]
  const game = start(timeline, [atLucido(-10)], { alone: true })
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  const speeds: Array<number> = [],
    modes = new Set<string | undefined>()
  game.run(900, () => {
    const view = game.view()!,
      water = game.world().water
    modes.add(water)
    if (water === "wading") speeds.push(Vec2.length(view.velocity))
  })
  assert.ok(modes.has("wading") && !modes.has("swimming"), "wading, never swimming")
  const mean = speeds.reduce((a, b) => a + b, 0) / speeds.length
  assert.ok(mean < 0.8 * WALK_SPEED && mean > 0.3 * WALK_SPEED, `${mean.toFixed(2)} m/s wading`)
  assert.ok(acrossOf(game.view()!.pose) > 7, "and out on the far bank")
})

test("swept: in a spate the current takes the player off his feet and downstream; he swims, never drowns, and swims out", () => {
  // Carried for 4 s, then he swims for the bank the up key heads to.
  const timeline: Timeline = [{ frame: 240, press: ["up"] }]
  const game = start(timeline, [atLucido(0)], { alone: true })
  assert.ok(game.runtime.tick(flood(SPATE)).ok)
  game.run(240)
  const carried = game.view()!
  assert.equal(game.world().water, "swimming")
  assert.ok(downOf(carried.pose) > 3, `${downOf(carried.pose).toFixed(1)} m downstream in 4 s`)
  let out = -1
  game.run(1800, (frame) => {
    assert.notEqual(game.view()!.mode, "dead")
    if (out < 0 && game.world().water === undefined) out = frame
  })
  assert.ok(out > 0, "out of the water")
  assert.ok(acrossOf(game.view()!.pose) > 5, "on the bank he swam for")
})

// Regression: Wade skipped drivers, so a player who got into a car while wading kept InWater, and got out on a bridge into the river.
test("getting into a car in the water leaves the player dry while he drives", () => {
  const game = start(
    press(30, "action"),
    [atLucido(-2.2), { cars: [parkedCar("panda", 0xb8312b, atLucido(0, 0, 0))] }],
    { alone: true },
  )
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(20)
  assert.equal(game.world().water, "wading")
  game.run(40)
  assert.equal(game.view()!.mode, "driving")
  assert.equal(game.world().water, undefined)
})

/** The first dry point on the Lucido's far bank in a spate, `across` m (negative) from its middle. */
const farBank = (() => {
  let across = -20
  const dry = (p: Vec2.Vec2) => waterUnder(p.x, p.y, SPATE, atGrade(p.x, p.y)) === undefined
  while (dry(atLucido(across + 0.5))) across += 0.5
  return across
})()

test("people and animals in a spate swim for the bank and walk out; the current takes the dead downstream", () => {
  const route = { edge: walkIndex.nearest(LUCIDO.x, LUCIDO.y), forward: true, side: 1 }
  const walking = { mood: "walk", until: 0, fx: 0, fy: 0 } as const
  // The dog was swept in from its home on the far bank, so its walks there take it out once it is back in its depth; the player
  // stands out of its barking range (it would stand in the water barking at him).
  const home = atLucido(farBank - 8)
  const swept = Game.Command.extend(
    animal({ species: "dog", coat: 0xc49a6c, patch: 0xc49a6c, size: 1 }, atLucido(-1, 2)),
    [Roam, { mood: "idle", until: 0, hx: home.x, hy: home.y, tx: home.x, ty: home.y }],
  )
  const game = start(
    [],
    [
      atLucido(-30),
      {
        peds: [pedestrian(LOOK, atLucido(1), route, walking)],
        bodies: [pedestrian(LOOK, atLucido(0, 4), route, walking)],
        animals: [swept],
      },
    ],
    // Shocked by the body, the walker runs from it: in the water nobody chooses to stand by it (on seeds 1 and 7 one did, and
    // waded beside it as the current took it).
    { alone: true },
  )
  assert.ok(game.runtime.tick(flood(SPATE)).ok)
  game.run(60)
  const wet = game.world()
  assert.ok(
    wet.peds.every((p) => p.wet !== undefined) && wet.animals.every((a) => a.wet !== undefined),
  )
  const body = wet.peds.find((p) => p.dead !== undefined)!
  game.run(1800)
  const after = game.world()
  const swimmer = after.peds.find((p) => p.dead === undefined)!,
    dog = after.animals[0]!,
    drifted = after.peds.find((p) => p.id === body.id)!
  assert.equal(swimmer.wet, undefined, "the walker is out")
  assert.equal(dog.wet, undefined, "the dog is out")
  assert.ok(downOf(drifted) > downOf(body) + 5, "the body drifted downstream")
})

// Regression: people and animals kept out only by the shore walls, which ring the water's cells, walked into a spate spread past them.
test("a calm dog walking for the river in a spate stops at the water's edge and stays dry", () => {
  // The first dry point coming in from the far bank, then a step short of it.
  const across = farBank
  const dog = Game.Command.extend(
    animal({ species: "dog", coat: 0xc49a6c, patch: 0xc49a6c, size: 1 }, atLucido(across - 1)),
    [Roam, { mood: "walk", until: 600, hx: LUCIDO.x, hy: LUCIDO.y, tx: LUCIDO.x, ty: LUCIDO.y }],
  )
  const game = start([], [atLucido(-30), { animals: [dog] }], { alone: true })
  assert.ok(game.runtime.tick(flood(SPATE)).ok)
  let nearest = -Infinity
  game.run(300, () => {
    const at = game.world().animals[0]!
    assert.equal(at.wet, undefined, "dry")
    nearest = Math.max(nearest, acrossOf(at))
  })
  assert.ok(
    nearest > across - 0.5,
    `it went as far as the edge: ${nearest.toFixed(2)} against ${across}`,
  )
})

/**
 * A bridge over the Lucido by Monzone station, found by geometry: of the bridges within 300 m of it whose deck stands more than
 * ONE_LEVEL over the Lucido's water at its mean flow, the one whose first end lies nearest it (Via delle Cave's, its deck 8 m
 * over the river); `on(s)` the point `s` m along its centreline from that end, `middle` how far along the water under it stands
 * deepest, and `edge` the first point past that toward its other end dry in a spate, on the bank under the deck.
 */
const BRIDGE = (() => {
  const station = { x: -493.8, y: 436.9 }
  let best:
    | { d: number; ax: number; ay: number; ux: number; uy: number; middle: number }
    | undefined
  for (const road of roadsNear(station.x, station.y, 300).filter((r) => r.bridge === true)) {
    const n = road.pts.length / 2,
      ax = road.pts[0]!,
      ay = road.pts[1]!,
      l = Ops.hypot(road.pts[2 * n - 2]! - ax, road.pts[2 * n - 1]! - ay),
      ux = (road.pts[2 * n - 2]! - ax) / l,
      uy = (road.pts[2 * n - 1]! - ay) / l,
      d = Ops.hypot(ax - station.x, ay - station.y)
    let deepest = 0,
      middle = -1
    for (let s = 0; s <= l; s += 0.5) {
      const x = ax + ux * s,
        y = ay + uy * s,
        depth = waterUnder(x, y, MEAN)?.depth ?? 0,
        deck = deckNear(x, y, 0)
      if (deck !== undefined && deck - atGrade(x, y) > ONE_LEVEL && depth > deepest)
        [deepest, middle] = [depth, s]
    }
    if (middle >= 0 && (best === undefined || d < best.d)) best = { d, ax, ay, ux, uy, middle }
  }
  assert.ok(best !== undefined)
  const { ax, ay, ux, uy, middle } = best,
    on = (s: number) => ({ x: ax + ux * s, y: ay + uy * s, angle: 0 })
  let edge = middle
  while (waterUnder(on(edge).x, on(edge).y, SPATE) !== undefined) edge += 0.25
  const bank = on(edge)
  assert.ok(deckNear(bank.x, bank.y, 0)! - atGrade(bank.x, bank.y) > ONE_LEVEL, "under the deck")
  return { on, middle, edge, along: (p: Vec2.Vec2) => (p.x - ax) * ux + (p.y - ay) * uy }
})()

// Regression: one not yet in the water was taken to stand on any deck over it, so a walker under a bridge waded the river dry.
test("under a bridge: a walker standing in the Lucido under a deck is in the water; one on the deck over it stays dry", () => {
  const { x, y } = BRIDGE.on(BRIDGE.middle),
    route = { edge: walkIndex.nearest(x, y), forward: true, side: 1 },
    walking = { mood: "walk", until: 0, fx: 0, fy: 0 } as const
  const game = start(
    [],
    [
      atLucido(-30),
      {
        peds: [
          pedestrian(LOOK, BRIDGE.on(BRIDGE.middle), route, walking, atGrade(x, y)),
          pedestrian(LOOK, BRIDGE.on(BRIDGE.middle), route, walking, deckNear(x, y, 0)),
        ],
      },
    ],
    { alone: true },
  )
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(2)
  const [under, over] = game.world().peds
  assert.deepEqual(under!.wet, { swimming: false }, "wading under the deck")
  assert.equal(over!.wet, undefined, "dry on the deck")
})

// Regression: a calm walker under a bridge took the deck over it for its ground, so it walked into a spate on the bank there.
test("under a bridge: a calm dog on the bank under the deck walking for the river in a spate stops at the water's edge", () => {
  const home = BRIDGE.on(BRIDGE.edge + 1.5),
    to = BRIDGE.on(BRIDGE.middle)
  const dog = Game.Command.extend(
    animal({ species: "dog", coat: 0xc49a6c, patch: 0xc49a6c, size: 1 }, home),
    [Roam, { mood: "walk", until: 600, hx: to.x, hy: to.y, tx: to.x, ty: to.y }],
  )
  const game = start([], [atLucido(-30), { animals: [dog] }], { alone: true })
  assert.ok(game.runtime.tick(flood(SPATE)).ok)
  let nearest = Infinity
  game.run(300, () => {
    const at = game.world().animals[0]!
    assert.equal(
      waterUnder(at.x, at.y, SPATE),
      undefined,
      `in the water ${BRIDGE.along(at).toFixed(2)} m along`,
    )
    nearest = Math.min(nearest, BRIDGE.along(at))
  })
  assert.ok(
    nearest < BRIDGE.edge + 0.5,
    `it went as far as the edge: ${nearest.toFixed(2)} against ${BRIDGE.edge}`,
  )
})

test("cars in the river: a Panda stands in the Lucido at its mean flow; in a spate it floats off downstream", () => {
  const panda = (q: number) => {
    const game = start([], [atLucido(-14), { cars: [parkedCar("panda", 0xb8312b, atLucido(0))] }], {
      alone: true,
    })
    assert.ok(game.runtime.tick(flood(q)).ok)
    game.run(600)
    return game.world().vehicles[0]!
  }
  const shallow = panda(MEAN)
  assert.ok(Vec2.distance(shallow, atLucido(0)) < 0.3, "it holds on its tyres")
  const spate = panda(SPATE)
  assert.ok(downOf(spate) > 3, `carried ${downOf(spate).toFixed(1)} m downstream`)
})

/**
 * The lake by the Solco di Equi, found by geometry: the lake area holding (2410, 944), and its
 * deepest point on a 2 m lattice over its box, with how deep the water stands there.
 */
const EQUI_LAKE = (() => {
  // the tile holding the point holds every area over it
  const lake = placeAt(2410, 944).vectors.areas.items.find(
    (a) =>
      a.kind === "lake" &&
      a.rings.reduce((inside, r) => inside !== pointInRing(2410, 944, r), false),
  )
  assert.ok(lake?.level !== undefined)
  const ring = lake.rings[0]!
  let deepest = { x: 0, y: 0, depth: 0 }
  for (let x = Math.min(...ring.filter((_, k) => k % 2 === 0)); x <= 2450; x += 2)
    for (let y = 920; y <= 970; y += 2) {
      const depth = waterUnder(x, y, MEAN)?.depth ?? 0
      if (depth > deepest.depth) deepest = { x, y, depth }
    }
  return { ...deepest, level: lake.level }
})()

test("a lake: the player swims in the middle of the one by the Solco di Equi and out; a Panda floats there and stays, with no current", () => {
  const middle = { x: EQUI_LAKE.x, y: EQUI_LAKE.y, angle: 0 }
  assert.ok(EQUI_LAKE.depth > 1.3, `${EQUI_LAKE.depth.toFixed(2)} m deep`)
  assert.equal(
    waterUnder(middle.x, middle.y, SPATE)?.level,
    EQUI_LAKE.level,
    "whatever the rivers carry",
  )
  const swim = start([{ frame: 60, press: ["up"] }], [middle], { alone: true })
  assert.ok(swim.runtime.tick(flood(MEAN)).ok)
  swim.run(30)
  assert.equal(swim.world().water, "swimming")
  let out = -1
  swim.run(1800, (frame) => {
    if (out < 0 && swim.world().water === undefined) out = frame
  })
  assert.ok(out > 0, "out of the lake")
  // The player on the shore: a vehicle more than 500 m off stands frozen.
  const shore = { x: middle.x, y: middle.y + 40, angle: 0 }
  const car = start([], [shore, { cars: [parkedCar("panda", 0xb8312b, middle)] }], {
    alone: true,
  })
  assert.ok(car.runtime.tick(flood(MEAN)).ok)
  car.run(600)
  const panda = car.world().vehicles[0]!,
    lift = panda.chassis.z - VEHICLES.panda.cg - (EQUI_LAKE.level - EQUI_LAKE.depth)
  assert.ok(lift > 0.1, `afloat, ${lift.toFixed(2)} m off the lake's bed`)
  assert.ok(Vec2.distance(panda, middle) < 1, `${Vec2.distance(panda, middle).toFixed(2)} m adrift`)
})

/** Lago Fario, found by geometry: the lake holding (-4295, 5046), and its deepest point on a 2 m lattice over 60 m round that. */
const FARIO = (() => {
  const lake = placeAt(-4295, 5046).vectors.areas.items.find(
    (a) =>
      a.kind === "lake" &&
      a.rings.reduce((inside, r) => inside !== pointInRing(-4295, 5046, r), false),
  )
  assert.ok(lake?.level !== undefined, "Lago Fario")
  let deepest = { x: 0, y: 0, depth: 0 }
  for (let x = -4325; x <= -4265; x += 2)
    for (let y = 5016; y <= 5076; y += 2) {
      const depth = waterUnder(x, y, MEAN)?.depth ?? 0
      if (depth > deepest.depth) deepest = { x, y, depth }
    }
  return { ...deepest, level: lake.level }
})()

// Regression: a swimmer's level was the bed, so a car afloat in water deeper than about 2.4 m stood more than 2 m over it, out of
// his reach, and drifted through him; in the sea, 2 to 13 m deep off the beaches, that was nearly everywhere.
test("deep water: a swimmer's feet hang 0.7 of his height under the surface, so in Lago Fario's 3 m he gets into a Panda afloat beside him", () => {
  const middle = { x: FARIO.x, y: FARIO.y, angle: 0 }
  assert.ok(FARIO.depth > 2.8, `${FARIO.depth.toFixed(2)} m deep`)
  // Afloat as one driven in slowly floats, 0.54 m deep over its wheels' ground, its air intake dry: set down on the bed, it drowns.
  const afloat = { ...settle("panda", middle), z: FARIO.level - 0.54 + VEHICLES.panda.cg }
  const game = start(
    press(240, "action"),
    [door(middle), { cars: [parkedCar("panda", 0x8b8170, middle, afloat)] }],
    {
      alone: true,
    },
  )
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(200)
  assert.equal(game.world().water, "swimming")
  const view = game.view()!,
    bed = FARIO.level - waterUnder(view.pose.x, view.pose.y, MEAN)!.depth,
    under = FARIO.level - view.z
  // 0.7 of a man's 1.7–1.9 m.
  assert.ok(
    under > 1.19 && under < 1.33,
    `his feet ${under.toFixed(3)} m under the surface, ${(view.z - bed).toFixed(2)} m over the bed`,
  )
  const panda = game.world().vehicles[0]!,
    wheels = panda.chassis.z - VEHICLES.panda.cg
  assert.ok(
    wheels - bed > 2,
    `the Panda afloat, its wheels' ground ${(wheels - bed).toFixed(2)} m over the bed`,
  )
  game.run(60)
  assert.equal(game.view()!.mode, "driving", "in the Panda")
})

test("buoyancy: a Panda in still water keeps its wheels down at 0.3 m and floats at 0.7 m, as a 1 t Yaris did at 0.6 m", () => {
  const rig = rigFor("panda", REAL_HANDLING),
    spec = VEHICLES.panda
  const after = (depth: number) => {
    const body = {
      x: 0,
      y: 0,
      angle: 0,
      vx: 0,
      vy: 0,
      spin: 0,
      z: 100 + spec.cg,
      vz: 0,
      pitch: 0,
      pitchRate: 0,
      roll: 0,
      rollRate: 0,
    }
    let grounded = 4
    for (let k = 0; k < 600; k++)
      grounded = integrate(
        rig,
        body,
        {
          steer: 0,
          drive: 0,
          brake: 1,
          handbrake: true,
          surfaces: ["asphalt", "asphalt", "asphalt", "asphalt"],
          weather: [],
          water: { level: 100 + depth, vx: 0, vy: 0 },
        },
        1 / 60,
        () => 100,
      ).grounded
    return { grounded, lift: body.z - 100 - spec.cg }
  }
  assert.equal(after(0.3).grounded, 4)
  const afloat = after(0.7)
  assert.equal(afloat.grounded, 0)
  assert.ok(afloat.lift > 0.05, `lifted ${afloat.lift.toFixed(2)} m`)
})

test("ploughing: a Panda coasting into ankle-deep still water at 10 m/s loses a third of its speed in a second; the laden truck hardly any", () => {
  const coast = (model: "panda" | "truck", depth: number) => {
    const rig = rigFor(model, REAL_HANDLING),
      spec = VEHICLES[model]
    const body = {
      x: 0,
      y: 0,
      angle: 0,
      vx: 10,
      vy: 0,
      spin: 0,
      z: 100 + spec.cg,
      vz: 0,
      pitch: 0,
      pitchRate: 0,
      roll: 0,
      rollRate: 0,
    }
    for (let k = 0; k < 60; k++)
      integrate(
        rig,
        body,
        {
          steer: 0,
          drive: 0,
          brake: 0,
          handbrake: false,
          surfaces: spec.wheels.map(() => "asphalt" as const),
          weather: [],
          ...(depth > 0 ? { water: { level: 100 + depth, vx: 0, vy: 0 } } : {}),
        },
        1 / 60,
        () => 100,
      )
    return body.vx
  }
  assert.ok(coast("panda", 0) > 9.7, "dry, it rolls on")
  assert.ok(coast("panda", 0.15) < 7, `${coast("panda", 0.15).toFixed(2)} m/s after 1 s in 0.15 m`)
  assert.ok(coast("truck", 0.15) > 9.3, "the truck ploughs on")
})

test("drowning: water over a car's air intake drowns its engine; the truck breathes high", () => {
  const at = (model: keyof typeof VEHICLES) => ({
    z: 100 + VEHICLES[model].cg,
  })
  const water = (depth: number) => ({ level: 100 + depth, vx: 0, vy: 0 })
  assert.ok(!drowns(VEHICLES.panda, at("panda"), water(0.4)))
  assert.ok(drowns(VEHICLES.panda, at("panda"), water(0.7)))
  assert.ok(!drowns(VEHICLES.truck, at("truck"), water(1.5)))
  assert.ok(!drowns(VEHICLES.panda, at("panda"), undefined))
})

test("hydrolock: a spate rising over the intake of the Panda the player sits in wrecks its engine for good: with the river down it drives no more, and once out he cannot get back in", () => {
  // In at the mean flow by frame 60; the spate from frame 60 to 90; the pedal held from 260 to 380; out at 400, and the action
  // key again at 460.
  const timeline: Timeline = [
    ...press(30, "action"),
    { frame: 260, press: ["up"] },
    { frame: 380, release: ["up"] },
    ...press(400, "action"),
    ...press(460, "action"),
  ]
  const game = start(
    timeline,
    [atLucido(-2.2), { cars: [parkedCar("panda", 0xb8312b, atLucido(0, 0, 0))] }],
    { alone: true },
  )
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(60)
  assert.equal(game.view()!.mode, "driving")
  assert.ok(game.runtime.tick(flood(SPATE)).ok)
  game.run(30)
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(170)
  const car = () => game.world().vehicles[0]!,
    before = car()
  game.run(120)
  const moved = Vec2.distance(car(), before)
  assert.ok(moved < 0.5, `it moved ${moved.toFixed(2)} m with the pedal down`)
  game.run(60)
  assert.equal(game.view()!.mode, "foot", "out")
  game.run(60)
  assert.equal(game.view()!.mode, "foot", "and not back in")
  assert.ok(car().damage.drowned, "drowned")
})

// Regression: a car frozen beyond the player's reach cannot float up, so on his return it stood on the bed under the risen river
// and drowned at once, however slowly the water had risen.
test("hydrolock: a Panda left frozen beyond reach while the Lucido rises over 20 s to a spate floats on the player's return, its engine dry, as it would have with him there", () => {
  const car = parkedCar("panda", 0xb8312b, atLucido(0, 0, 0)),
    away = { x: LUCIDO.x + 900, y: LUCIDO.y, angle: 0 }
  const game = start([], [atLucido(-30), { cars: [car] }], { alone: true })
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(60)
  const bed = wheelsAt(VEHICLES.panda, game.world().vehicles[0]!.chassis)
  game.runtime.send(SetPlayer, away)
  for (let s = 1; s <= 20; s++) {
    assert.ok(game.runtime.tick(flood(MEAN + ((SPATE - MEAN) * s) / 20)).ok)
    game.run(60)
  }
  assert.ok(!game.world().vehicles[0]!.damage.drowned, "not while frozen")
  game.runtime.send(SetPlayer, atLucido(-30))
  game.run(120)
  const panda = game.world().vehicles[0]
  assert.ok(panda !== undefined && !panda.damage.drowned, "and not on his return")
  const rose = wheelsAt(VEHICLES.panda, panda.chassis) - bed
  assert.ok(rose > 0.3, `afloat: its wheels' ground ${rose.toFixed(2)} m over where it stood`)
})

test("a Panda lying on its side, frozen beyond reach while the Lucido rises to a spate, is still on it when the player returns", () => {
  const on = atLucido(0, 0, 0),
    car = parkedCar("panda", 0xb8312b, on, { ...settle("panda", on), roll: Math.PI / 2 })
  const game = start([], [atLucido(-30), { cars: [car] }], { alone: true })
  assert.ok(game.runtime.tick(flood(MEAN)).ok)
  game.run(300)
  game.runtime.send(SetPlayer, { x: LUCIDO.x + 900, y: LUCIDO.y, angle: 0 })
  game.run(1)
  assert.ok(game.runtime.tick(flood(SPATE)).ok)
  game.run(1)
  game.runtime.send(SetPlayer, atLucido(-30))
  game.run(30)
  assert.ok(overturned(game.world().vehicles[0]!.chassis), "still overturned")
})

// Regression: the deck lookup skipped a bridge by its first vertex's height and read one 16 m bucket, putting verge walkers
// in the river (water.map-test.ts checks every bridge of the map).
test("bridges: every walker's verge over the water in a spate is on the deck, on the bridges within 2 km of Monzone", () => {
  const near = roadsNear(-493.8, 436.9, 2000).filter(
    (r) => r.bridge === true && Ops.hypot(r.pts[0]! + 493.8, r.pts[1]! - 436.9) < 2000,
  )
  const checked = assertVergesDry(near, SPATE)
  assert.ok(checked > 20, `${checked} verge points over deep water`)
})

test("the rivers rise under rain and fall back after it", () => {
  const made = makeRuntime({
    seed: 3,
    services: Game.Runtime.services(Game.Runtime.service(PlayerInput, scripted())),
  })
  assert.ok(made.ok && made.value.tick(setup).ok)
  const runtime = made.value,
    before = runtime.inspect(SkyView).flow
  // Ten game minutes a step: six game hours of settled rain, then twelve of a clear sky.
  runtime.send(SetClock, { rate: 600 })
  runtime.send(SetWeather, { regime: "rain", settle: true })
  for (let k = 0; k < 36; k++) assert.ok(runtime.tick(update).ok)
  const peak = runtime.inspect(SkyView).flow
  runtime.send(SetWeather, { regime: "clear", settle: true })
  for (let k = 0; k < 72; k++) assert.ok(runtime.tick(update).ok)
  const after = runtime.inspect(SkyView).flow
  assert.ok(peak > 1.5 * before, `${before.toFixed(3)} rose to ${peak.toFixed(3)} m³/s per km²`)
  assert.ok(after < 0.7 * peak, `and fell back to ${after.toFixed(3)}`)
})

test("a step back or into another year starts the season's low again from the soil as it stands; a change of rate or a step forward in the year leaves it", () => {
  const made = makeRuntime({
    seed: 3,
    services: Game.Runtime.services(Game.Runtime.service(PlayerInput, scripted())),
  })
  assert.ok(made.ok && made.value.tick(setup).ok)
  const runtime = made.value
  const drought = Game.Schedule(
    Game.System(
      "Test/Drought",
      { resources: { rivers: Game.System.writeResource(Rivers) } },
      ({ resources }) => resources.rivers.set({ snow: 0, soil: 10, low: 3, quick: 0, slow: 0 }),
    ),
  )
  assert.ok(runtime.tick(drought).ok)
  runtime.send(SetClock, { rate: 0 })
  assert.ok(runtime.tick(update).ok)
  assert.equal(runtime.inspect(World).rivers.low, 3, "a rate alone leaves the low")
  const july = utcFromRome(daysFromCivil(2031, 7, 15) * DAY)
  runtime.send(SetClock, { seconds: july, rate: 0 })
  assert.ok(runtime.tick(update).ok)
  assert.deepEqual(
    runtime.inspect(World).rivers,
    { snow: 0, soil: 10, low: 10, quick: 0, slow: 0 },
    "another year",
  )
  assert.ok(runtime.tick(drought).ok)
  runtime.send(SetClock, { seconds: july + 6 * 3600, rate: 0 })
  assert.ok(runtime.tick(update).ok)
  assert.equal(runtime.inspect(World).rivers.low, 3, "six hours on the same day")
  runtime.send(SetClock, { seconds: july - 6 * 3600, rate: 0 })
  assert.ok(runtime.tick(update).ok)
  assert.equal(runtime.inspect(World).rivers.low, 10, "six hours back")
})

test("saves: a snapshot taken mid-swim restores through JSON and plays on identically", () => {
  const a = start(SWIM, swimCast())
  assert.ok(a.runtime.tick(flood(SPATE)).ok)
  a.run(300)
  assert.equal(a.world().water, "swimming")
  assert.ok(
    a.world().peds.some((p) => p.wet !== undefined),
    "a walker in the water",
  )
  assert.ok(
    a.world().vehicles.some((v) => v.damage.drowned),
    "and the Panda floating off, its engine drowned",
  )
  // The restored game plays on the keys `SWIM` holds from frame 300 (a scripted keyboard counts its own frames).
  const b = start([
    { frame: 0, press: ["up", "sprint"] },
    { frame: 100, release: ["up", "sprint"], press: ["left"] },
  ])
  assert.ok(b.runtime.restore(jsonSave(a.runtime)).ok)
  assert.deepEqual(b.world(), a.world())
  assert.deepEqual(b.view(), a.view())
  a.run(300)
  b.run(300)
  assert.deepEqual(b.world(), a.world())
  assert.deepEqual(b.view(), a.view())
})
