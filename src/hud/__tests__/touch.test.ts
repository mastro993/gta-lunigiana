import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Touch } from "@typeonce/ritmo-browser"

import {
  ACTIONS,
  mergeControls,
  type PlayerControls,
  TOUCH_ACTIONS,
  type TouchAction,
} from "../../sim/controls.ts"
import type { PlayerViewModel } from "../../sim/index.ts"
import { makeTouchControls, unturn } from "../touch.ts"

const held = ({ actions }: PlayerControls) => ACTIONS.filter((action) => actions[action].held)

/** The zones of the buttons in `at`; every other is hidden. */
const zones = (at: Partial<Record<TouchAction, Touch.ButtonZone>>) =>
  Object.fromEntries(TOUCH_ACTIONS.map((action) => [action, at[action] ?? null])) as Record<
    TouchAction,
    Touch.ButtonZone | null
  >

/** A canvas for Ritmo's live Touch: dispatches pointer events at page coordinates. */
const fakeCanvas = () => {
  const listeners = new Map<string, Set<(event: Touch.TouchEventLike) => void>>()
  const target: Touch.TouchTarget = {
    addEventListener: (type, listener) => {
      const set = listeners.get(type) ?? new Set()
      set.add(listener)
      listeners.set(type, set)
    },
    removeEventListener: (type, listener) => void listeners.get(type)?.delete(listener),
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 800, height: 400 }),
  }
  const send = (type: "pointerdown" | "pointermove", pointerId: number, x: number, y: number) => {
    for (const listener of listeners.get(type) ?? [])
      listener({
        clientX: x,
        clientY: y,
        pointerId,
        pointerType: "touch",
        preventDefault: () => {},
      })
  }
  return { target, blur: { addEventListener: () => {}, removeEventListener: () => {} }, send }
}

test("a control the mode hides under a thumb that stays down lets go", () => {
  const canvas = fakeCanvas()
  let mode: "foot" | "driving" = "foot"
  // On foot the stick fills the left half; driving, ◀ sits at (60, 340) in its place.
  const touch = Touch.actions(canvas.target, canvas.blur, ({ width, height }) => ({
    sticks: {
      move:
        mode === "foot"
          ? { region: { left: 0, top: 0, width: width / 2, height }, radius: 56 }
          : null,
      aim: null,
    },
    buttons: zones(
      mode === "driving" ? { steerLeft: { center: { x: 60, y: 340 }, radius: 40 } } : {},
    ),
  }))
  const controls = mergeControls({ touch })

  canvas.send("pointerdown", 1, 60, 340) // a thumb leaning the stick toward a car
  canvas.send("pointermove", 1, 60, 280)
  assert.deepEqual(controls.snapshot().vectors.move, { x: 0, y: -1 })
  mode = "driving" // the stick hides under the thumb
  assert.deepEqual(controls.snapshot().vectors.move, { x: 0, y: 0 })
  canvas.send("pointermove", 1, 60, 200)
  const gotIn = controls.snapshot()
  assert.deepEqual(gotIn.vectors.move, { x: 0, y: 0 }, "the thumb, still down, steers nothing")
  assert.deepEqual(held(gotIn), [])

  canvas.send("pointerdown", 2, 60, 340) // ◀ held
  assert.deepEqual(held(controls.snapshot()), ["steerLeft"])
  mode = "foot" // ◀ hides under the thumb: the player does not walk off
  const gotOut = controls.snapshot()
  assert.deepEqual(held(gotOut), [])
  assert.deepEqual(gotOut.vectors.move, { x: 0, y: 0 })
  assert.equal(gotOut.actions.steerLeft.released, true)
  assert.equal(controls.snapshot().actions.steerLeft.released, false, "released once")
})

const html = readFileSync(new URL("../../../index.html", import.meta.url), "utf8"),
  css = readFileSync(new URL("../hud.css", import.meta.url), "utf8")

/** The actions whose buttons hud.css hides in a train, or everywhere else: those whose markup carries a class it hides under `data-vehicle="train"`, or under any other. */
const hiddenBy = (where: "train" | "elsewhere"): ReadonlyArray<string> => {
  const scope =
    where === "train"
      ? '#hud-touch[data-vehicle="train"]'
      : '#hud-touch:not([data-vehicle="train"])'
  const rules = css.replaceAll(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)
  const hides = new Set(
    [...rules]
      .filter(([, , body]) => /display:\s*none/.test(body!))
      .flatMap(([, selectors]) => selectors!.split(",").map((selector) => selector.trim()))
      .flatMap((selector) => {
        const [under, name] = selector.split(" .")
        return under === scope && name !== undefined ? [name] : []
      }),
  )
  return TOUCH_ACTIONS.filter((key) => {
    const tag = new RegExp(`<[^>]*id="hud-touch-${key}"[^>]*>`).exec(html)?.[0] ?? ""
    const classes = /class="([^"]*)"/.exec(tag)?.[1] ?? ""
    return classes.split(" ").some((name) => hides.has(name))
  })
}

test("in a train ◀ ▶ hide, Gas, Brake, Hand brake and Horn stay, only there Low horn shows, and a ◀ held as it boards lets go", () => {
  assert.deepEqual(hiddenBy("train"), ["steerLeft", "steerRight"])
  assert.deepEqual(hiddenBy("elsewhere"), ["lowHorn"])
  const canvas = fakeCanvas()
  let train = false
  // Driving, ◀ sits at (60, 340) and Gas at (740, 340); in a train hud.css hides ◀ ▶, so their zones are null.
  const gas = { center: { x: 740, y: 340 }, radius: 40 },
    steerLeft = { center: { x: 60, y: 340 }, radius: 40 }
  const touch = Touch.actions(canvas.target, canvas.blur, () => ({
    sticks: { move: null, aim: null },
    buttons: zones(train ? { gas } : { gas, steerLeft }),
  }))
  const controls = mergeControls({ touch })

  canvas.send("pointerdown", 1, 60, 340) // ◀ held
  canvas.send("pointerdown", 2, 740, 340) // and Gas
  assert.deepEqual(held(controls.snapshot()), ["gas", "steerLeft"])
  train = true // ◀ hides under the thumb: a train has no steering, and Gas still powers it
  const aboard = controls.snapshot()
  assert.deepEqual(held(aboard), ["gas"])
  assert.equal(aboard.actions.steerLeft.released, true)
})

/** index.html's touch controls as plain objects, enough for `makeTouchControls` to bind and draw (each shown, 80 px across). */
const touchPage = () => {
  const heard = new Map<string, (event: unknown) => void>()
  const node = () => ({
    dataset: {} as Record<string, string>,
    textContent: "",
    classList: { toggle: () => {} },
    style: { transform: "" },
    offsetParent: {},
    offsetLeft: 0,
    offsetTop: 0,
    offsetWidth: 80,
    offsetHeight: 80,
    firstElementChild: { style: { transform: "" } },
  })
  const nodes = new Map(
    ["hud-touch", "hud-stick", "hud-aim", ...TOUCH_ACTIONS.map((key) => `hud-touch-${key}`)].map(
      (id) => [id, node()],
    ),
  )
  const window = { addEventListener: () => {}, removeEventListener: () => {} }
  const document = { getElementById: (id: string) => nodes.get(id) ?? null, defaultView: window }
  const canvas = {
    ownerDocument: { body: { clientWidth: 800, clientHeight: 400 }, defaultView: window },
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      void heard.set(type, listener),
    removeEventListener: () => {},
  }
  return {
    heard,
    controls: makeTouchControls(
      document as unknown as Document,
      canvas as unknown as HTMLCanvasElement,
      () => false,
    ),
    root: nodes.get("hud-touch")!,
  }
}

// Regression guard: hud.css hides ◀ ▶ under `data-vehicle="train"`, which only `draw` writes.
test("drawn in a train, the touch controls are marked as a train's, so hud.css hides ◀ ▶; in a car and on foot, not", () => {
  const { controls, root } = touchPage()
  const pose = { x: 0, y: 0, angle: 0 }
  const view = (vehicle: PlayerViewModel["vehicle"]): PlayerViewModel => ({
    prev: pose,
    pose,
    velocity: { x: 0, y: 0 },
    mode: vehicle === undefined ? "foot" : "driving",
    vehicle,
    z: 0,
    nearby: undefined,
    nearbyPerson: undefined,
    dragging: false,
    turns: 0,
  })
  controls.draw(view({ label: "ATR 220", speed: 0, kind: "train" }))
  assert.deepEqual([root.dataset.mode, root.dataset.vehicle], ["driving", "train"])
  controls.draw(view({ label: "Fiat Panda", speed: 0 }))
  assert.deepEqual([root.dataset.mode, root.dataset.vehicle], ["driving", ""])
  controls.draw(view(undefined))
  assert.deepEqual([root.dataset.mode, root.dataset.vehicle], ["foot", ""])
})

test("with a gun drawn the stick that aims takes the place of the blows' buttons, and its own two show on foot with one", () => {
  const { controls, root } = touchPage()
  const view = (drawn: boolean | undefined): PlayerViewModel => ({
    prev: { x: 0, y: 0, angle: 0 },
    pose: { x: 0, y: 0, angle: 0 },
    velocity: { x: 0, y: 0 },
    mode: "foot",
    vehicle: undefined,
    z: 0,
    nearby: undefined,
    nearbyPerson: undefined,
    dragging: false,
    turns: 0,
    ...(drawn === undefined
      ? {}
      : {
          gun: {
            gun: "basco92",
            name: "Basco 92",
            rounds: 15,
            stock: 30,
            drawn,
            reloading: false,
            shells: false,
            slots: [{ gun: "basco92", name: "Basco 92" }, null, null, null],
            held: drawn ? 0 : -1,
          },
        }),
  })
  const marks = [true, false, undefined].map((drawn) => {
    controls.draw(view(drawn))
    return root.dataset.gun
  })
  assert.deepEqual(marks, ["drawn", "away", ""])
  // What hud.css does with the mark: the selectors that hide a control.
  const hides = new Set(
    [...css.replaceAll(/\/\*[\s\S]*?\*\//g, "").matchAll(/([^{}]+)\{([^}]*)\}/g)]
      .filter(([, , body]) => /display:\s*none/.test(body!))
      .flatMap(([, selectors]) => selectors!.split(",").map((selector) => selector.trim())),
  )
  for (const selector of [
    '#hud-touch[data-gun="drawn"] .melee',
    '#hud-touch:not([data-gun="drawn"]) .with-gun',
    '#hud-touch:not([data-mode="foot"]) .with-gun',
    '#hud-touch:not([data-mode="foot"]) .armed',
  ])
    assert.ok(hides.has(selector), selector)
  for (const key of ["punch", "heavyPunch", "guard"])
    assert.match(html, new RegExp(`class="pad melee" id="hud-touch-${key}"`))
  assert.match(html, /class="with-gun" id="hud-aim"/)
})

// Only mobile mode looks the controls up, so a desktop start-up never notices a missing one.
test("index.html draws the stick and every button the touch screen presses", () => {
  for (const id of [
    "hud-touch",
    "hud-stick",
    "hud-aim",
    ...TOUCH_ACTIONS.map((key) => `hud-touch-${key}`),
  ])
    assert.match(html, new RegExp(`id="${id}"`))
  assert.match(html, /id="hud-stick"><div class="knob">/)
  assert.match(html, /id="hud-aim"><div class="knob">/)
})

test("a touch on a page turned upright lands where it is drawn, whatever the turn's origin", () => {
  // hud.css on a phone held upright, 390 px wide: translateX(100vw) rotate(90deg) about the top left.
  const W = 390,
    upright = { a: 0, b: 1, c: -1, d: 0, e: W, f: 0 }
  for (const [u, v] of [
    [0, 0],
    [150, 290],
    [800, 12],
  ] as const)
    assert.deepEqual(unturn(upright, { x: 0, y: 0 }, W - v, u), { x: u, y: v })
  // The same quarter turn about the centre of an 844 × 390 page.
  const origin = { x: 422, y: 195 },
    at = { x: 150, y: 290 }
  const screen = { x: origin.x - (at.y - origin.y), y: origin.y + (at.x - origin.x) }
  assert.deepEqual(unturn({ a: 0, b: 1, c: -1, d: 0, e: 0, f: 0 }, origin, screen.x, screen.y), at)
})

// Regression: a tap that shut the wheel of guns opened the full map, whose minimap lay under the place tapped.
test("a tap on the game makes no click, which would press what lies under a control that closed under the finger", () => {
  const { heard } = touchPage()
  let prevented = false
  heard.get("touchend")!({ preventDefault: () => (prevented = true) })
  assert.ok(prevented)
})
