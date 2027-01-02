import assert from "node:assert/strict"
import { test } from "node:test"

import type { Gamepad } from "@typeonce/ritmo-browser"
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { GUNS } from "../guns.ts"
import { parkedCar } from "../spawning.ts"
import { shotSteps } from "../spread.ts"
import { press } from "../testing-controls.ts"
import { door, jsonSave, ON_BATTISTI } from "../testing.ts"
import { AIM_SPEED, SPRINT_SPEED, WALK_SPEED } from "../tuning.ts"
import { click, play, ringOf, upStreet } from "./shooter.ts"

const { magazine, reload } = GUNS.basco92
const INTERVAL = shotSteps("basco92")
/** Frames in `seconds`. */
const s = (seconds: number) => Math.round(seconds * 60)

test("a click fires one shot and a button held no more, never faster than the gun's rate, and a click just early still counts", () => {
  const held = play({ mouse: [{ frame: 5, press: ["primary"] }] })
  held.run(120)
  assert.equal(held.heard.shots.length, 1)
  assert.equal(held.held().guns?.rounds, magazine - 1)

  const mad = play({ mouse: Array.from({ length: 60 }, (_, i) => click(2 * i)).flat() })
  mad.run(120)
  const steps = mad.heard.shots.map((shot) => shot.step)
  assert.ok(steps.length >= 9, `${steps.length} shots in 2 s of clicking`)
  for (let i = 1; i < steps.length; i++) assert.ok(steps[i]! - steps[i - 1]! >= INTERVAL)

  const early = play({ mouse: [...click(5), ...click(5 + INTERVAL - 8)] })
  early.run(40)
  assert.equal(early.heard.shots.length, 2)
  assert.equal(early.heard.shots[1]!.step - early.heard.shots[0]!.step, INTERVAL)
  const tooEarly = play({ mouse: [...click(5), ...click(5 + INTERVAL - 11)] })
  tooEarly.run(40)
  assert.equal(tooEarly.heard.shots.length, 1)
})

test("an empty magazine reloads at the next click, a reload keeps the rounds left, and none fires meanwhile", () => {
  const game = play({
    keys: press(0, "reload"),
    mouse: Array.from({ length: magazine }, (_, i) => click(10 + INTERVAL * i)).flat(),
  })
  game.run(10)
  assert.equal(game.held().aiming?.reload, 0, "a full magazine takes no reload")
  game.run(INTERVAL * magazine)
  assert.deepEqual([game.held().guns?.rounds, game.held().guns?.stock], [0, 30])
  game.run(120)
  assert.equal(game.held().guns?.rounds, 0, "nobody asked for a reload")

  const at = 10
  const partly = play({
    mouse: [...click(0), ...click(at + 20)],
    keys: press(at, "reload"),
  })
  partly.run(at + s(reload))
  assert.deepEqual([partly.held().guns?.rounds, partly.held().guns?.stock], [magazine - 1, 30])
  assert.equal(partly.view()?.gun?.reloading, true)
  partly.run(2)
  assert.deepEqual([partly.held().guns?.rounds, partly.held().guns?.stock], [magazine, 29])
  assert.equal(partly.heard.shots.length, 1, "a click during the reload")

  const empty = play({
    mouse: Array.from({ length: magazine + 1 }, (_, i) => click(INTERVAL * i)).flat(),
  })
  empty.run(INTERVAL * (magazine + 1) + s(reload))
  assert.deepEqual([empty.held().guns?.rounds, empty.held().guns?.stock], [magazine, 15])
  assert.equal(empty.heard.shots.length, magazine)
})

test("0, a blow, the guard and a grab put the gun away, and 1 draws it again", () => {
  for (const key of ["handsFree", "punch", "heavyPunch", "guard", "grab"] as const) {
    const game = play({
      keys: [...press(5, key), ...press(60, "firstGun")],
      mouse: [...click(30), ...click(90)],
    })
    game.run(8)
    assert.equal(game.held().guns?.drawn, false, key)
    assert.equal(game.held().aiming, undefined, key)
    if (key === "punch" || key === "heavyPunch")
      assert.equal(game.held().move, "windup", `the same press still strikes: ${key}`)
    game.run(45)
    assert.equal(game.heard.shots.length, 0, "hands free, a click fires nothing")
    game.run(50)
    assert.equal(game.held().guns?.drawn, true, key)
    assert.equal(game.heard.shots.length, 1, key)
  }
})

test("with a gun in hand the pad's triggers and bumper are the gun's; hands free they strike and guard", () => {
  const armed = play({
    gamepad: [
      { frame: 5, press: ["rightTrigger", "leftTrigger", "rightBumper"] },
      { frame: 20, release: ["rightTrigger", "leftTrigger", "rightBumper"] },
      { frame: 30, press: ["leftBumper"] },
      { frame: 31, release: ["leftBumper"] },
      { frame: 40, press: ["rightTrigger"] },
    ],
  })
  armed.run(15)
  assert.equal(armed.heard.shots.length, 1)
  assert.deepEqual([armed.held().move, armed.held().aiming?.raised], [undefined, 1])
  armed.run(27)
  assert.equal(armed.held().guns?.drawn, false, "the left bumper puts it away")
  assert.equal(armed.held().move, "windup")
  assert.equal(armed.heard.shots.length, 1)
})

test("the switch draws the gun while the guard is held, and neither it nor a grab touches the gun at the wheel", () => {
  const tap = (frame: number): Gamepad.Timeline => [
    { frame, press: ["leftBumper"] },
    { frame: frame + 1, release: ["leftBumper"] },
  ]
  const guarding = play({ gamepad: [...tap(5), { frame: 10, press: ["leftTrigger"] }, ...tap(30)] })
  guarding.run(20)
  assert.deepEqual([guarding.held().guns?.drawn, guarding.held().move], [false, "guard"])
  guarding.run(15)
  assert.deepEqual([guarding.held().guns?.drawn, guarding.held().aiming?.holds], [true, true])

  const driving = play(
    {
      keys: [...press(5, "action"), ...press(50, "grab"), ...press(60, "punch")],
      gamepad: tap(70),
    },
    { at: door(ON_BATTISTI), cast: { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] } },
  )
  driving.run(80)
  assert.equal(driving.view()?.mode, "driving")
  assert.equal(driving.held().guns?.drawn, true)
})

test("drawing the gun again fires no sooner than the one shot after the other, nor in the middle of a punch", () => {
  const game = play({
    keys: [...press(8, "handsFree"), ...press(10, "firstGun")],
    mouse: [...click(5), ...click(12), ...click(5 + INTERVAL)],
  })
  game.run(40)
  const [first, second] = game.heard.shots
  assert.equal(game.heard.shots.length, 2)
  assert.ok(second!.step - first!.step >= INTERVAL)

  const punching = play({
    keys: [...press(5, "punch"), ...press(7, "firstGun")],
    mouse: click(9),
  })
  punching.run(12)
  assert.equal(punching.held().move, "windup")
  assert.equal(punching.heard.shots.length, 0)
})

test("a gun drawn with the pointer behind the player starts no wider than the hip's spread", () => {
  const game = play({
    keys: [...press(5, "handsFree"), ...press(20, "firstGun")],
    aimOf: upStreet(-1),
  })
  game.run(22)
  assert.equal(game.held().aiming?.heat, 0)
})

test("a touch stick holds the gun up, and at its edge goes on firing at 70 % of the gun's rate", () => {
  const game = play({
    touch: [
      { frame: 5, sticks: { aim: { x: 0.5, y: 0 } } },
      { frame: 60, sticks: { aim: { x: 1, y: 0 } } },
      { frame: 180, sticks: { aim: null } },
    ],
  })
  game.run(60)
  assert.equal(game.heard.shots.length, 0)
  assert.equal(game.held().aiming?.holds, true)
  game.run(120)
  const shots = game.heard.shots.length
  assert.ok(shots >= 6 && shots <= 7, `${shots} shots in 2 s`)
  game.run(30)
  assert.equal(game.heard.shots.length, shots)
  assert.equal(game.held().aiming?.raised, 0)
})

test("holding the gun up, the player faces the crosshair and steps any way at aiming speed; a shot from the hip turns them for half a second", () => {
  const backwards = play({
    keys: [{ frame: 0, press: ["up", "sprint"] }],
    mouse: [
      { frame: 30, press: ["secondary"] },
      { frame: 60, release: ["secondary"] },
      ...click(90),
    ],
    aimOf: upStreet(-1),
  })
  const speed = () => Vec2.length(backwards.view()!.velocity)
  const faces = () => {
    const { pose, gun } = backwards.view()!
    return Ops.cos(pose.angle - Ops.atan2(gun!.aim!.y - pose.y, gun!.aim!.x - pose.x)) > 0.999
  }
  backwards.run(30)
  assert.ok(Math.abs(speed() - SPRINT_SPEED) < 1e-6 && !faces())
  backwards.run(28)
  assert.ok(Math.abs(speed() - AIM_SPEED) < 1e-6 && faces(), `${speed()} m/s`)
  backwards.run(30)
  assert.ok(speed() > WALK_SPEED && !faces())
  backwards.run(28)
  assert.ok(speed() > WALK_SPEED && faces(), "after the shot")
  backwards.run(10)
  assert.ok(!faces(), "0.5 s later")
})

test("the gun comes up in 0.15 s, and its ring closes from the hip's width to the aimed one, opens with a shot and closes again", () => {
  const game = play({ mouse: [{ frame: 10, press: ["secondary"] }, ...click(40)] })
  const is = (want: number) =>
    assert.ok(Math.abs(ringOf(game) - want) < 0.02, `${ringOf(game)}° not ${want}°`)
  game.run(10)
  is(3)
  game.run(s(0.15))
  is(0.8)
  game.run(22)
  is(1.7)
  game.run(30)
  is(0.8)
})

test("behind a wheel there is no gun in hand; out of the car it is still drawn", () => {
  const game = play(
    {
      keys: [...press(5, "action"), ...press(60, "action")],
      mouse: [...click(40), ...click(110)],
    },
    { at: door(ON_BATTISTI), cast: { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] } },
  )
  game.run(50)
  assert.equal(game.view()?.mode, "driving")
  assert.equal(game.held().aiming, undefined)
  game.run(70)
  assert.equal(game.view()?.mode, "foot")
  assert.equal(game.heard.shots.length, 1)
})

test("a save in the middle of a reload, and of a burst, plays on to the same rounds and shots", () => {
  const mouse = [...click(0), ...click(20), ...click(150), ...click(165), ...click(180)]
  const live = play({ mouse, keys: press(30, "reload") })
  live.run(60)
  const saved = jsonSave(live.runtime)
  live.run(140)
  // The restored game plays the same input from where it was saved.
  const again = play({
    mouse: mouse
      .map((entry) => ({ ...entry, frame: entry.frame - 60 }))
      .filter((e) => e.frame >= 0),
  })
  assert.ok(again.runtime.restore(saved).ok)
  again.run(140)
  assert.deepEqual(jsonSave(again.runtime), jsonSave(live.runtime))
  assert.deepEqual(again.heard.shots, live.heard.shots.slice(2))
  assert.equal(again.heard.shots.length, 3)
})

test("without gunplay there is no gun, and its controls change nothing", () => {
  const off = play(
    {
      keys: [...press(10, "firstGun"), ...press(20, "reload")],
      mouse: [{ frame: 5, press: ["primary", "secondary"] }],
    },
    { gunplay: false },
  )
  const idle = play({}, { gunplay: false })
  off.run(60)
  idle.run(60)
  assert.deepEqual(off.held().guns, undefined)
  assert.equal(off.view()?.gun, undefined)
  assert.deepEqual(jsonSave(off.runtime), jsonSave(idle.runtime))
})
