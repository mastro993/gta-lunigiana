import assert from "node:assert/strict"
import { test } from "node:test"

import { Gamepad, Keyboard } from "@typeonce/ritmo-browser"
import { Vec2 } from "@typeonce/ritmo-math"

import { type Aim, keyBindings, mergeControls, padBindings } from "../../sim/controls.ts"
import { aimOf, groundAt, keyHost, makeMouse, type Picture, pxOf } from "../aim.ts"
import { crosshairOn } from "../crosshair.ts"

/** A 1280×720 picture, 20 px to the metre, turned a little off a quarter, centred 210 m up. */
const PICTURE: Picture = {
  x: 100,
  y: -50,
  height: 210,
  yaw: 0.3,
  middle: { x: 640, y: 360 },
  metresPerPx: 0.05,
}
const near = (a: Vec2.Vec2, b: Vec2.Vec2, tolerance = 1e-9) =>
  assert.ok(Vec2.distance(a, b) < tolerance, `${JSON.stringify(a)} is not ${JSON.stringify(b)}`)

test("the ground a point of the picture shows is drawn at that point, at any height", () => {
  near(groundAt(PICTURE, PICTURE.middle, 210), { x: 100, y: -50 })
  for (const px of [
    { x: 0, y: 0 },
    { x: 1200, y: 90 },
    { x: 300, y: 700 },
  ])
    for (const height of [205, 210, 222.5])
      near(pxOf(PICTURE, groundAt(PICTURE, px, height), height), px)
  // A metre up the screen is two on the ground, the camera 30° above it; a metre of height takes √3 of them.
  const at = (px: Vec2.Vec2, height: number) =>
    Vec2.distance(groundAt(PICTURE, px, height), PICTURE)
  assert.ok(Math.abs(at({ x: 640, y: 340 }, 210) - 2) < 1e-9)
  assert.ok(Math.abs(at(PICTURE.middle, 211) - Math.sqrt(3)) < 1e-9)
})

/** The controls of the step after `keys` and `stick` were used, with the aim the host makes of them. */
const aimed = (
  pointer: Vec2.Vec2 | undefined,
  used: { readonly key?: boolean; readonly stick?: Vec2.Vec2 },
): Aim =>
  mergeControls({
    keyboard: Keyboard.scripted(
      keyBindings,
      used.key === true ? [{ frame: 0, press: ["reload"] }] : [],
    ),
    gamepad: Gamepad.scripted(
      padBindings,
      used.stick === undefined ? [] : [{ frame: 0, right: used.stick }],
    ),
    aimOf: (controls) => aimOf(controls, pointer, PICTURE, { x: 101, y: -52, height: 210 }),
  }).snapshot().aim

test("the mouse points at the ground under it, and a stick the way it leans on the screen", () => {
  const pointer = { x: 800, y: 200 },
    ground = groundAt(PICTURE, pointer, 210)
  const by = aimed(pointer, { key: true })
  assert.equal(by.by, "pointer")
  near(by, { x: ground.x - 101, y: ground.y + 52 })
  assert.equal(by.yaw, PICTURE.yaw)

  // Up the screen on the stick is up the screen on the map.
  const stick = aimed(pointer, { stick: { x: 0, y: -1 } })
  assert.equal(stick.by, "stick")
  const up = Vec2.subtract(groundAt(PICTURE, { x: 640, y: 0 }, 210), PICTURE)
  near(stick, Vec2.scale(up, Vec2.length(stick) / Vec2.length(up)))
  assert.ok(Vec2.length(stick) > 0.9)
  // With no mouse there is only the stick.
  assert.equal(aimed(undefined, { key: true }).by, "stick")
})

/** A page for the live mouse: `send` dispatches a pointer event to the canvas. */
const fakePage = () => {
  const listeners = new Map<string, (event: unknown) => void>()
  const page = new Map<string, (event: unknown) => void>()
  const canvas = {
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      void listeners.set(type, listener),
    setPointerCapture: () => {},
    releasePointerCapture: () => {},
  } as unknown as HTMLCanvasElement
  const window = {
    innerWidth: 1280,
    innerHeight: 720,
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      void page.set(type, listener),
  } as unknown as Window
  const send = (type: string, x: number, y: number, button: number, buttons: number) =>
    listeners.get(type)!({
      button,
      buttons,
      clientX: x,
      clientY: y,
      pointerId: 1,
      pointerType: "mouse",
      preventDefault: () => {},
    })
  /** Whether the browser's menu is kept off where a right button pressed on the picture, or off it, is let go. */
  const menuKept = (pressedOnIt: boolean) => {
    let kept = false
    page.get("pointerdown")!({ target: pressedOnIt ? canvas : {} })
    page.get("contextmenu")!({ preventDefault: () => (kept = true) })
    return kept
  }
  /** A wheel event `at` ms that scrolls `deltaY` px, and whether it was kept from the browser. */
  const roll = (at: number, deltaY: number, held: object = {}) => {
    let kept = false
    const event = { deltaX: 0, deltaY, deltaMode: 0, timeStamp: at, ctrlKey: false, metaKey: false }
    listeners.get("wheel")!({ ...event, ...held, preventDefault: () => (kept = true) })
    return kept
  }
  return { mouse: makeMouse(canvas, window), send, roll, menuKept }
}

// Regression: a browser tells of a second button as a move, so no shot left a gun held up with the right button.
test("the left button fires while the right one holds the gun up, and lets go alone", () => {
  const { mouse, send } = fakePage()
  const held = () => {
    const { actions } = mouse.device.snapshot()
    return { fire: actions.fire.held, raise: actions.raise.held }
  }
  send("pointerdown", 600, 300, 2, 2)
  assert.deepEqual(held(), { fire: false, raise: true })
  send("pointermove", 600, 300, 0, 3)
  assert.deepEqual(held(), { fire: true, raise: true })
  send("pointermove", 610, 300, -1, 3)
  send("pointermove", 610, 300, 0, 2)
  assert.deepEqual(held(), { fire: false, raise: true })
  send("pointerup", 610, 300, 2, 0)
  assert.deepEqual(held(), { fire: false, raise: false })
})

test("the right button pressed on the picture opens no menu wherever it is let go, and elsewhere it still does", () => {
  const { menuKept } = fakePage()
  assert.deepEqual([menuKept(true), menuKept(false)], [true, false])
})

test("with Ctrl or Cmd the guns' keys stay the browser's: R reloads the page, not the gun", () => {
  const listeners = new Map<string, (event: unknown) => void>()
  const keys = Keyboard.actions(
    keyHost({
      addEventListener: (type: string, listener: unknown) =>
        void listeners.set(type, listener as (event: unknown) => void),
      removeEventListener: () => {},
    }),
    keyBindings,
  )
  /** Whether the press `code` is kept from the browser, and reloads the gun. */
  const press = (code: string, held: object = {}) => {
    let kept = false
    const event = { code, key: "", repeat: false, target: null, ctrlKey: false, metaKey: false }
    listeners.get("keydown")!({ ...event, ...held, preventDefault: () => (kept = true) })
    const { reload } = keys.snapshot().actions
    listeners.get("keyup")!({ ...event, preventDefault: () => {} })
    keys.snapshot()
    return [kept, reload.pressed]
  }
  assert.deepEqual(press("KeyR"), [true, true])
  for (const held of [{ ctrlKey: true }, { metaKey: true }])
    for (const code of ["KeyR", "Digit0", "Digit1", "Digit2", "Digit3", "Digit4"])
      assert.deepEqual(press(code, held), [false, false], code)
  // The rest plays on, as Ctrl may be leant on in the middle of a walk.
  assert.equal(press("KeyW", { ctrlKey: true })[0], true)
})

test("dragged off the page the mouse lets go, and points where it last was on it", () => {
  const { mouse, send } = fakePage()
  send("pointerdown", 1270, 300, 2, 2)
  send("pointermove", 1300, 300, -1, 2)
  assert.equal(mouse.device.snapshot().actions.raise.held, false)
  assert.deepEqual(mouse.at(), { x: 1270, y: 300 })
})

test("the crosshair lies under the pointer, and at the gun's range once the pointer is past it", () => {
  const pose = { x: 100, y: -50 },
    player = { x: 100.1, y: -50, height: 210 },
    pointer = { x: 900, y: 100 }
  const aim = { x: 110, y: -50, ground: 210, far: false, radius: 1, holds: true, person: false }
  assert.deepEqual(crosshairOn(PICTURE, { pose, aim }, player, pointer).at, pointer)
  // Past the range it moves with the player as drawn, between two steps.
  const far = crosshairOn(PICTURE, { pose, aim: { ...aim, far: true } }, player, pointer)
  near(far.at, pxOf(PICTURE, { x: 110.1, y: -50 }, 210))
})

test("the ring is as wide as the spread, and widens with it however close the crosshair is", () => {
  const pose = { x: 100, y: -50 },
    player = { ...pose, height: 210 }
  const ringOf = (radius: number) =>
    crosshairOn(
      PICTURE,
      {
        pose,
        aim: { x: 110, y: -50, ground: 210, far: false, radius, holds: true, person: false },
      },
      player,
      undefined,
    ).ring
  // 20 px a metre: never inside the spread, and less than a pixel outside it once it is 20 px wide.
  const wide = ringOf(1)
  assert.ok(wide >= 20 && wide < 21, `${wide} px`)
  // The Basco 92 aimed at 5 m, standing still, at a walk and after three shots: 1.4, 2.9 and 6.1 px of spread.
  const close = [0.07, 0.147, 0.305].map(ringOf)
  assert.ok(close[0]! >= 6, `${close[0]} px clears the dot`)
  assert.ok(close[1]! > close[0]! + 0.4 && close[2]! > close[1]! + 1.5, close.join(", "))
})

test("a burst of wheel events is one step of the wheel, however far it scrolls, and with Ctrl or Cmd it is the browser's", () => {
  const { mouse, roll } = fakePage()
  const stepped = () => {
    const { actions } = mouse.device.snapshot()
    return Number(actions.nextGun.pressed) - Number(actions.previousGun.pressed)
  }
  /** How many steps the events make, read after each as the game reads between frames. */
  const steps = (events: ReadonlyArray<readonly [at: number, deltaY: number]>) =>
    events.reduce((sum, [at, deltaY]) => {
      assert.ok(roll(at, deltaY), "kept from scrolling the page")
      return sum + stepped()
    }, 0)
  assert.equal(steps([[0, 4]]), 1, "a slow notch of 4 px")
  const flick = Array.from({ length: 40 }, (_, i) => [1000 + 16 * i, i < 5 ? 100 : 7] as const)
  assert.equal(steps(flick), 1, "a trackpad's flick and its momentum, 745 px")
  assert.equal(
    steps([
      [3000, -4],
      [3070, -4],
      [3140, -4],
    ]),
    -3,
    "notches rolled quickly",
  )
  assert.equal(
    steps([
      [4000, 4],
      [4010, -4],
    ]),
    0,
    "turned back at once",
  )
  // Shift is the sprint key, and macOS sends a mouse wheel turned with it held as a sideways scroll.
  for (const [at, deltaX, way] of [
    [6000, 4, 1],
    [6100, -4, -1],
  ] as const) {
    assert.ok(roll(at, 0, { shiftKey: true, deltaX }))
    assert.equal(stepped(), way, "a notch while sprinting")
  }
  roll(6200, 0, { deltaX: 40 })
  assert.equal(stepped(), 0, "a sideways swipe")
  for (const held of [{ ctrlKey: true }, { metaKey: true }]) {
    assert.equal(roll(5000, 100, held), false)
    assert.equal(stepped(), 0)
  }
})
