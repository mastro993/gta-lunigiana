import assert from "node:assert/strict"
import { test } from "node:test"

import { Gamepad, Keyboard, Touch } from "@typeonce/ritmo-browser"
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import {
  ACTIONS,
  driveOf,
  keyBindings,
  mergeControls,
  padBindings,
  touchNames,
  TRIGGER_REST,
} from "../controls.ts"
import { parkedCar } from "../spawning.ts"
import { door, jsonSave, ON_BATTISTI, start } from "../testing.ts"
import { SPRINT_SPEED, WALK_SPEED } from "../tuning.ts"
import { screenAxes } from "../view.ts"

/** 30° left of straight up the screen, and the way back; a stick's y grows down. */
const OUT = { x: -0.5, y: -Math.sqrt(3) / 2 },
  BACK = { x: 0.5, y: Math.sqrt(3) / 2 }
const half = ({ x, y }: Vec2.Vec2) => ({ x: x / 2, y: y / 2 })

/**
 * The same outing on each device, by frame: from the car's door 10 m out and back (at half push, on
 * the sticks), out and back again sprinting, then into the car, 50 m down the street with a turn at
 * the end of it, and out.
 */
const outings = {
  keyboard: () =>
    Keyboard.scripted(keyBindings, [
      { frame: 0, press: ["move.up", "move.left"] },
      { frame: 300, release: ["move.up", "move.left"], press: ["move.down", "move.right"] },
      { frame: 600, release: ["move.down", "move.right"] },
      { frame: 900, press: ["move.up", "move.left", "sprint"] },
      { frame: 1020, release: ["move.up", "move.left"], press: ["move.down", "move.right"] },
      { frame: 1140, release: ["move.down", "move.right", "sprint"] },
      { frame: 1150, press: ["action"], release: ["action"] },
      { frame: 1155, press: ["gas"] },
      { frame: 1415, press: ["steerLeft"] },
      { frame: 1445, release: ["steerLeft"] },
      { frame: 1470, release: ["gas"], press: ["brake"] },
      { frame: 1560, release: ["brake"], press: ["handbrake"] },
      { frame: 1700, release: ["handbrake"], press: ["action"] },
      { frame: 1701, release: ["action"] },
    ]),
  gamepad: () =>
    Gamepad.scripted(padBindings, [
      { frame: 0, left: OUT },
      { frame: 300, left: half(BACK) },
      { frame: 900, left: OUT, press: ["south"] },
      { frame: 1020, left: BACK },
      { frame: 1140, left: Vec2.zero, release: ["south"] },
      { frame: 1150, press: ["north"], release: ["north"] },
      { frame: 1155, rightTrigger: 1 },
      { frame: 1415, left: { x: -1, y: 0 } },
      { frame: 1445, left: Vec2.zero },
      { frame: 1470, rightTrigger: 0, leftTrigger: 1 },
      { frame: 1560, leftTrigger: 0, press: ["south"] },
      { frame: 1700, release: ["south"], press: ["north"] },
      { frame: 1701, release: ["north"] },
    ]),
  touch: () =>
    Touch.scripted(touchNames, [
      { frame: 0, sticks: { move: OUT } },
      { frame: 300, sticks: { move: half(BACK) } },
      { frame: 900, sticks: { move: OUT }, press: ["sprint"] },
      { frame: 1020, sticks: { move: BACK } },
      { frame: 1140, sticks: { move: null }, release: ["sprint"] },
      { frame: 1150, press: ["action"], release: ["action"] },
      { frame: 1155, press: ["gas"] },
      { frame: 1415, press: ["steerLeft"] },
      { frame: 1445, release: ["steerLeft"] },
      { frame: 1470, release: ["gas"], press: ["brake"] },
      { frame: 1560, release: ["brake"], press: ["handbrake"] },
      { frame: 1700, release: ["handbrake"], press: ["action"] },
      { frame: 1701, release: ["action"] },
    ]),
}

for (const device of ["keyboard", "gamepad", "touch"] as const)
  test(`${device}: walks any way it is pushed, as fast as it is pushed, sprints, and drives a car 50 m, round a turn and out of it`, () => {
    const at = door(ON_BATTISTI)
    const { run, view } = start([], [at, { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] }], {
      alone: true,
      input: mergeControls({ [device]: outings[device]() }),
    })
    const { up, right } = screenAxes(0)
    const speed = () => Vec2.length(view()!.velocity)
    run(280)
    const walked = Vec2.subtract(view()!.pose, at)
    assert.ok(Vec2.length(walked) >= 10, `${Vec2.length(walked)} m`)
    const angle = (Ops.atan2(Vec2.dot(walked, right), Vec2.dot(walked, up)) * 180) / Math.PI
    const wanted = device === "keyboard" ? -45 : -30
    assert.ok(Math.abs(angle - wanted) < 2, `${angle}° from screen-up, not ${wanted}°`)
    assert.ok(Math.abs(speed() - WALK_SPEED) < 1e-6, `${speed()} m/s`)
    run(170)
    const back = device === "keyboard" ? WALK_SPEED : WALK_SPEED / 2
    assert.ok(Math.abs(speed() - back) < 1e-6, `${speed()} m/s on the way back`)
    run(550)
    assert.ok(Math.abs(speed() - SPRINT_SPEED) < 1e-6, `${speed()} m/s sprinting`)
    run(155)
    assert.equal(view()!.mode, "driving")
    let driven = 0
    run(500, () => {
      driven += speed() / 60
    })
    assert.ok(driven > 50, `${driven} m`)
    const turned = Math.abs(view()!.pose.angle - ON_BATTISTI.angle)
    assert.ok(turned > 0.3, `turned ${turned} rad`)
    run(100)
    assert.equal(view()!.mode, "foot")
    assert.equal(view()!.gamepad, device === "gamepad" ? true : undefined)
  })

test("a gamepad drives as far as its triggers are pulled and its stick is pushed; a key held beside it works in full", () => {
  const read = (
    pad: Omit<Gamepad.TimelineEntry, "frame">,
    keys: Keyboard.Timeline<typeof keyBindings> = [],
  ) =>
    driveOf(
      mergeControls({
        keyboard: Keyboard.scripted(keyBindings, keys),
        gamepad: Gamepad.scripted(padBindings, [{ frame: 0, ...pad }]),
      }).snapshot(),
    )
  assert.deepEqual(read({}), { throttle: 0, steer: 0 })
  assert.deepEqual(read({ rightTrigger: TRIGGER_REST / 2 }), { throttle: 0, steer: 0 })
  assert.deepEqual(read({ rightTrigger: 1 }), { throttle: 1, steer: 0 })
  assert.deepEqual(read({ leftTrigger: 1 }), { throttle: -1, steer: 0 })
  assert.deepEqual(
    read({ rightTrigger: TRIGGER_REST + (1 - TRIGGER_REST) / 4, left: { x: 0.25, y: 0 } }),
    {
      throttle: 0.25,
      steer: -0.25,
    },
  )
  assert.deepEqual(
    read({ rightTrigger: 0.5, left: { x: 0.25, y: 0 } }, [
      { frame: 0, press: ["brake", "steerLeft"] },
    ]),
    { throttle: -1, steer: 1 },
  )
})

test("the train horn's low tone has a control of its own on each device, one no other action takes", () => {
  const held = (devices: Parameters<typeof mergeControls>[0]) => {
    const { actions, vectors } = mergeControls(devices).snapshot()
    assert.deepEqual(vectors.move, Vec2.zero)
    return ACTIONS.filter((action) => actions[action].held)
  }
  const keyboard = Keyboard.scripted(keyBindings, [{ frame: 0, press: ["lowHorn"] }]),
    gamepad = Gamepad.scripted(padBindings, [{ frame: 0, press: ["rightStick"] }]),
    touch = Touch.scripted(touchNames, [{ frame: 0, press: ["lowHorn"] }])
  for (const device of [{ keyboard }, { gamepad }, { touch }])
    assert.deepEqual(held(device), ["lowHorn"])
  const keys = Object.entries(keyBindings).flatMap(([action, bound]) =>
    Array.isArray(bound) ? bound.map((key) => [action, JSON.stringify(key)] as const) : [],
  )
  const low = keys.filter(([action]) => action === "lowHorn").map(([, key]) => key)
  assert.ok(low.length > 0)
  assert.deepEqual(
    keys.filter(([action, key]) => action !== "lowHorn" && low.includes(key)),
    [],
  )
})

test("an outing recorded on the keyboard and a gamepad replays to the same save", () => {
  const cast = [door(ON_BATTISTI), { cars: [parkedCar("panda", 0xb8312b, ON_BATTISTI)] }] as const
  const keyboard = Keyboard.recording(
      Keyboard.scripted(keyBindings, [
        { frame: 20, press: ["move.right"] },
        { frame: 50, release: ["move.right"] },
      ]),
    ),
    gamepad = Gamepad.recording(outings.gamepad())
  const live = start([], cast, { input: mergeControls({ keyboard, gamepad }) })
  live.run(1300)
  const replayed = start([], cast, {
    input: mergeControls({
      keyboard: Keyboard.scripted(keyBindings, keyboard.timeline()),
      gamepad: Gamepad.scripted(padBindings, gamepad.timeline()),
    }),
  })
  replayed.run(1300)
  assert.equal(live.view()!.mode, "driving")
  assert.deepEqual(jsonSave(replayed.runtime), jsonSave(live.runtime))
})
