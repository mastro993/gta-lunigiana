import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { crashDamage, stageOf } from "../damage.ts"
import { atGrade } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { walkIndex } from "../route.ts"
import type { PoseValue } from "../schema.ts"
import { flight } from "../shots.ts"
import { parkedCar, pedestrian } from "../spawning.ts"
import { press } from "../testing-controls.ts"
import { jsonSave, LOOK } from "../testing.ts"
import type { VehicleModel } from "../vehicles.ts"
import { armed } from "./armoury.ts"
import { click, type play } from "./shooter.ts"

const RANGE = 45
const dir = (angle: number) => ({ x: Ops.cos(angle), y: Ops.sin(angle) })
const out = (from: PoseValue, d: number, side = 0) => {
  const u = dir(from.angle)
  return { x: from.x + u.x * d - u.y * side, y: from.y + u.y * d + u.x * side }
}

/** The first way from round the start along which a level rocket meets what `wanted` says, by the map's geometry. */
const spot = (wanted: (met: string | undefined, d: number) => boolean): PoseValue => {
  for (let r = 0; r < 600; r += 20)
    for (let turn = 0; turn < 16; turn++) {
      const around = (turn / 16) * 2 * Math.PI,
        x = MAP.spawns.player.x + Ops.cos(around) * r,
        y = MAP.spawns.player.y + Ops.sin(around) * r,
        z = atGrade(x, y)
      for (let k = 0; k < 16; k++) {
        const angle = (k / 16) * 2 * Math.PI,
          u = dir(angle)
        const ray = flight(
          {
            x,
            y,
            z,
            angle,
            climb: (atGrade(x + u.x * RANGE, y + u.y * RANGE) - z) / RANGE,
            range: RANGE,
            aim: { x: x + u.x * RANGE, y: y + u.y * RANGE },
            pierces: 0,
          },
          [],
          [],
        )
        if (wanted(ray.met, Vec2.distance(ray, { x, y }))) return { x, y, angle }
      }
    }
  throw new Error("no such way round the start")
}
/** Open ground the whole range, and flat enough to stand people on beside it. */
const OPEN = spot((met) => met === undefined)
const WALLED = spot((met, d) => met === "wall" && d > 15 && d < 35)

const s = (seconds: number) => Math.round(seconds * 60)
const FIRE = 60
/** The Razzo 7 raised from `at`, aimed at its range that way, or `reach` m off, and fired once; `cast` standing by. */
const fire = (
  at: PoseValue,
  cast: NonNullable<Parameters<typeof play>[1]>["cast"] = {},
  reach?: number,
) => {
  const u = dir(at.angle)
  const game = armed(
    ["razzo7"],
    {
      keys: press(5, "thirdGun"),
      mouse: [{ frame: 10, press: ["secondary"] }, ...click(FIRE)],
      // A stick stands the crosshair at the gun's range; a pointer, nearer.
      aimOf: () =>
        reach === undefined
          ? { by: "stick", ...u, yaw: 0 }
          : { by: "pointer", x: u.x * reach, y: u.y * reach, yaw: 0 },
    },
    { at, cast },
  )
  let shot = -1,
    burst = -1
  const run = (frames: number) =>
    game.run(frames, () => {
      frame++
      if (shot < 0 && game.heard.shots.length > 0) shot = frame
      if (burst < 0 && game.heard.explosions.length > 0) burst = frame
    })
  let frame = 0
  return { ...game, run, steps: () => burst - shot }
}
/** Someone standing at `at`. */
const standing = (at: Vec2.Vec2, age: "adult" | "kid" = "adult") =>
  pedestrian(
    { ...LOOK, age },
    { ...at, angle: 0 },
    { edge: walkIndex.nearest(at.x, at.y), forward: true, side: 0 },
    { mood: "chat", until: 100_000, fx: at.x, fy: at.y },
    atGrade(at.x, at.y),
  )

test("a rocket flies 90 m/s and bursts within 0.5 m of a crosshair on open ground, half a second on", () => {
  const game = fire(OPEN)
  game.run(FIRE + 40)
  const [blast] = game.heard.explosions
  assert.equal(game.heard.explosions.length, 1)
  const off = Vec2.distance(blast!, out(OPEN, RANGE))
  assert.ok(off <= 0.5, `${off} m off`)
  assert.equal(blast!.model, undefined)
  assert.ok(Math.abs(game.steps() - s(0.5)) <= s(0.05), `${game.steps()} steps`)
})

test("a rocket bursts on a wall short of the crosshair", () => {
  const game = fire(WALLED)
  game.run(FIRE + 40)
  const [blast] = game.heard.explosions,
    way = flight(
      {
        x: WALLED.x,
        y: WALLED.y,
        z: atGrade(WALLED.x, WALLED.y),
        angle: WALLED.angle,
        climb: 0,
        range: RANGE,
        aim: out(WALLED, RANGE),
        pierces: 0,
      },
      [],
      [],
    )
  assert.ok(Vec2.distance(blast!, way) <= 1, `${Vec2.distance(blast!, way)} m from the wall`)
  assert.ok(Vec2.distance(blast!, WALLED) < 36)
})

test("the burst kills at 4 m, floors at 10, scares at 25, and spares a child at 4", () => {
  const p = (side: number) => out(OPEN, RANGE, side)
  const game = fire(OPEN, {
    peds: [standing(p(4)), standing(p(-10)), standing(p(25)), standing(p(-4), "kid")],
  })
  const ids = game.world().peds.map((ped) => ped.id)
  const all = () => ids.map((id) => game.world().peds.find((ped) => ped.id === id)!)
  game.run(FIRE + 10)
  const child = () => all()[3]!
  while (game.heard.explosions.length === 0) game.run(1)
  // Thrown 4 m from the burst, they would leave at 6 m/s; running off they are far slower.
  assert.ok(Ops.hypot(child().vx, child().vy) < 2, "the child is not thrown")
  game.run(5)
  const [near, mid, far] = all()
  assert.ok(near!.dead !== undefined, "dead at 4 m")
  assert.ok(mid!.down && mid!.dead === undefined, "down at 10 m")
  assert.equal(far!.mood, "flee", "runs at 25 m")
  assert.ok(!child().down && child().dead === undefined, "the child is unhurt")
})

test("a rocket passes by a child in its way", () => {
  const game = fire(OPEN, { peds: [standing(out(OPEN, 20), "kid")] })
  game.run(FIRE + 40)
  assert.ok(Vec2.distance(game.heard.explosions[0]!, out(OPEN, RANGE)) <= 0.5)
})

test("one's own rocket kills at 4 m", () => {
  const game = fire(OPEN, {}, 4)
  game.run(FIRE + 10)
  assert.equal(game.view()?.mode, "dead")
})

test("a rocket striking a vehicle destroys a Panda and not the laden truck, and blasts once", () => {
  const strikes = (model: VehicleModel) => {
    const at = { ...out(OPEN, 30), angle: OPEN.angle + Math.PI / 2 },
      game = fire(OPEN, { cars: [parkedCar(model, 0xb8312b, at)] })
    game.run(FIRE + 40)
    const [car] = game.world().vehicles
    assert.equal(game.heard.explosions.length, 1)
    assert.ok(Vec2.distance(game.heard.explosions[0]!, at) < 2, "it burst on the car")
    return car!.damage.amount
  }
  assert.equal(stageOf(strikes("panda")), "destroyed")
  // Struck, a heavier one takes the crash at 47 m/s, which the blast's 45 adds nothing to.
  for (const model of ["truck", "bus", "tractor"] as const) {
    const amount = strikes(model)
    assert.ok(Math.abs(amount - crashDamage(model, 47)) < 1e-9, `${model}: ${amount}`)
    assert.notEqual(stageOf(amount), "destroyed", model)
  }
})

test("a save with a rocket in flight plays on to the same burst", () => {
  const game = fire(OPEN, { peds: [standing(out(OPEN, RANGE, 4))] })
  game.run(FIRE + 10)
  assert.equal(game.heard.explosions.length, 0, "still flying")
  const saved = jsonSave(game.runtime)
  game.run(40)
  const live = jsonSave(game.runtime),
    [blast] = game.heard.explosions
  assert.ok(game.runtime.restore(saved).ok)
  game.run(40)
  assert.deepEqual(game.heard.explosions[1], blast)
  assert.deepEqual(jsonSave(game.runtime), live)
})

test("a stretch of a rocket's way meets nothing wholly behind it, and what stands over its start at once", () => {
  const z = atGrade(OPEN.x, OPEN.y),
    body = (d: number) => {
      const at = out(OPEN, d)
      return {
        id: 7,
        kind: "person" as const,
        axis: { ax: at.x, ay: at.y, bx: at.x, by: at.y },
        r: 0.35,
        z,
        height: 1.75,
        still: false,
      }
    }
  const stretch = (d: number) =>
    flight(
      { ...OPEN, z, climb: 0, from: 20, range: 22, aim: out(OPEN, RANGE), pierces: 0 },
      [body(d)],
      [],
    )
  assert.equal(stretch(10).met, undefined)
  const over = stretch(20.2)
  assert.equal(over.met, "person")
  assert.ok(Math.abs(Vec2.distance(over, OPEN) - 20) < 1e-9)
})
