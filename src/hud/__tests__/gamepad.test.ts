import assert from "node:assert/strict"
import { test } from "node:test"

import { Gamepad } from "@typeonce/ritmo-browser"

import { ACTIONS, mergeControls, padBindings } from "../../sim/controls.ts"
import { makePadMenus, menuBindings, padHost, padInPlay } from "../gamepad.ts"
import type { Overlays } from "../hud.ts"

/** A window with the pads that `reads` give. */
const hostOf = (...reads: ReadonlyArray<() => Gamepad.PadReading | null>) =>
  padHost({
    navigator: { getGamepads: () => reads.map((read) => read()) },
  } as unknown as Window)

/** A pad a test holds in its hands: buttons by name, the triggers' pull, the left stick; unplugged while `connected` is false. */
const fakePad = (index = 0) => {
  const pad = {
    connected: true,
    down: new Set<Gamepad.Button>(),
    pulls: { leftTrigger: 0, rightTrigger: 0 } as Partial<Record<Gamepad.Button, number>>,
    stick: [0, 0] as [number, number],
  }
  const read = () =>
    pad.connected
      ? {
          id: "test pad",
          index,
          connected: true,
          mapping: "standard",
          buttons: Gamepad.buttonNames.map((name) => {
            const pressed = pad.down.has(name)
            return { pressed, value: pressed ? 1 : (pad.pulls[name] ?? 0) }
          }),
          axes: [...pad.stick, 0, 0],
        }
      : null
  return { pad, read, host: hostOf(read) }
}

/** The pad's menus over a title card, a map and settings that only note what they are told. */
const menusOf = (host: Gamepad.GamepadHost) => {
  const open = { title: true, map: false, settings: false },
    shown = { gamepad: false },
    calls: Array<string> = []
  const menus = makePadMenus(Gamepad.pads(host, menuBindings, 4), {
    open: (): Overlays => open,
    hints: (gamepad) => {
      shown.gamepad = gamepad
    },
    pressed: () => {},
    play: () => {
      open.title = false
      calls.push("play")
    },
    toggleMap: () => {
      open.map = !open.map
      calls.push("map")
    },
    closeMap: () => {
      open.map = false
      calls.push("close map")
    },
    toggleSettings: () => {
      open.settings = !open.settings
      calls.push("settings")
    },
    settings: {
      step: (by) => calls.push(by > 0 ? "next" : "previous"),
      pick: () => calls.push("pick"),
    },
    map: {
      pan: (dx, dy) => calls.push(`pan ${Math.round(dx)} ${Math.round(dy)}`),
      zoom: (factor) => calls.push(factor > 1 ? "zoom in" : "zoom out"),
    },
  })
  /** Runs `frames` frames of 1/60 s and says what the menus were told in them. */
  const run = (frames = 1, playing = true): ReadonlyArray<string> => {
    calls.length = 0
    for (let k = 0; k < frames; k++) menus.update(1 / 60, playing)
    return [...calls]
  }
  return { menus, open, shown, run }
}

test("a gamepad dismisses the title card, works the settings and the map, and pauses the game when it is unplugged", () => {
  const { pad, host } = fakePad()
  const { menus, open, run } = menusOf(host)
  /** Presses `button` for a frame, then lets it go. */
  const tap = (button: Gamepad.Button) => {
    pad.down.add(button)
    const told = run()
    pad.down.delete(button)
    assert.deepEqual(run(), [], `${button} let go`)
    return told
  }
  assert.deepEqual(run(), [])
  assert.equal(menus.connected(), true)
  assert.deepEqual(tap("start"), ["play"], "any button plays, and opens nothing behind the card")

  assert.deepEqual(tap("start"), ["settings"])
  assert.deepEqual(tap("dpadDown"), ["next"])
  assert.deepEqual(tap("dpadUp"), ["previous"])
  assert.deepEqual(tap("south"), ["pick"])
  assert.deepEqual(tap("select"), [], "no map over the settings")
  pad.stick = [0, 1]
  assert.deepEqual(run(60).length, 6, "held for 1 s: one step, and more from 0.4 s on")
  pad.stick = [0, 0]
  assert.deepEqual(run(), [])
  assert.deepEqual(tap("east"), ["settings"])
  assert.equal(open.settings, false)

  assert.deepEqual(tap("select"), ["map"])
  pad.stick = [1, 0]
  assert.deepEqual(run(), ["pan -15 0"], "the map slides left as the stick looks right")
  pad.stick = [0, 0]
  pad.pulls.rightTrigger = 1
  assert.deepEqual(run(), ["zoom in"])
  pad.pulls = { leftTrigger: 1 }
  assert.deepEqual(run(), ["zoom out"])
  pad.pulls = { leftTrigger: 0.05 }
  assert.deepEqual(run(), [], "a worn trigger at rest does not zoom")
  assert.deepEqual(tap("east"), ["close map"])
  assert.deepEqual(tap("east"), [], "B in the street is the game's")

  pad.connected = false
  assert.deepEqual(run(3), ["settings"], "unplugged: the settings open once, which pauses the game")
  assert.equal(menus.connected(), false)
})

test("a gamepad unplugged while the keys play, or over a menu, opens nothing", () => {
  for (const [name, playing, map] of [
    ["the keys play", false, false],
    ["the map is open", true, true],
  ] as const) {
    const { pad, host } = fakePad()
    const { open, run } = menusOf(host)
    open.title = false
    open.map = map
    run()
    pad.connected = false
    assert.deepEqual(run(3, playing), [], name)
  }
})

test("a stick already held as the settings open does not step until it is let go", () => {
  const { pad, host } = fakePad()
  const { open, run } = menusOf(host)
  open.title = false
  pad.stick = [0, -1]
  run()
  open.settings = true
  assert.deepEqual(run(120), [])
  pad.stick = [0, 0]
  run()
  pad.stick = [0, -1]
  assert.deepEqual(run(), ["previous"])
})

test("a button held through a menu does nothing in the street until it is pressed again", () => {
  const { pad, host } = fakePad()
  let menu = true
  const controls = mergeControls({
    gamepad: Gamepad.actions(
      padInPlay(host, () => menu),
      padBindings,
    ),
  })
  const held = () => {
    const { actions } = controls.snapshot()
    return ACTIONS.filter((action) => actions[action].held)
  }
  pad.down.add("east") // B closes the settings
  assert.deepEqual(held(), [])
  menu = false
  assert.deepEqual(held(), [], "B is still down as play resumes")
  assert.deepEqual(held(), [])
  pad.down.clear()
  held()
  pad.down.add("east")
  assert.deepEqual(held(), ["grab"])
})

test("a pad that drops out while played with pauses the game though another is plugged in; the other one dropping out does not", () => {
  for (const [name, dropped, told] of [
    ["the one in play", 1, ["settings"]],
    ["the other", 0, []],
  ] as const) {
    const both = [fakePad(0), fakePad(1)] as const
    const { open, run } = menusOf(hostOf(both[0].read, both[1].read))
    open.title = false
    run()
    both[1].pad.stick = [0, -1]
    run()
    both[1].pad.stick = [0, 0]
    run()
    both[dropped].pad.connected = false
    assert.deepEqual(run(3), told, name)
  }
})

test("a stick or a trigger held as the map opens moves it only once let go", () => {
  const { pad, host } = fakePad()
  const { open, run } = menusOf(host)
  open.title = false
  pad.pulls.rightTrigger = 1
  pad.stick = [1, 0]
  run()
  open.map = true
  assert.deepEqual(run(5), [])
  pad.pulls.rightTrigger = 0
  assert.deepEqual(run(5), [], "the stick is still held")
  pad.pulls.rightTrigger = 1
  assert.deepEqual(run(), ["zoom in"])
  pad.stick = [0, 0]
  run()
  pad.stick = [1, 0]
  assert.deepEqual(run(), ["pan -15 0", "zoom in"])
})

test("the hints name the pad's buttons from the press that opens the settings, and the keys once it is unplugged", () => {
  const { pad, host } = fakePad()
  const { open, shown, run } = menusOf(host)
  open.title = false
  run(1, false)
  assert.equal(shown.gamepad, false, "the keys play")
  pad.down.add("start")
  assert.deepEqual(run(1, false), ["settings"])
  pad.down.clear()
  run(5, false)
  assert.equal(shown.gamepad, true)
  pad.connected = false
  run()
  assert.equal(shown.gamepad, false)
})

test("the stick walks nobody off behind the title card", () => {
  const { pad, host } = fakePad()
  let card = true
  const controls = mergeControls({
    gamepad: Gamepad.actions(
      padInPlay(host, () => card),
      padBindings,
    ),
  })
  pad.stick = [0, -1]
  assert.deepEqual(controls.snapshot().vectors.move, { x: 0, y: 0 })
  card = false
  assert.deepEqual(controls.snapshot().vectors.move, { x: 0, y: -1 })
})
