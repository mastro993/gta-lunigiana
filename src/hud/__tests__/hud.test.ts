import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { Clock, type FixedLoop, Result } from "@typeonce/ritmo"
import { BrowserTickSource, Keyboard } from "@typeonce/ritmo-browser"

import { bindings, type PlayerViewModel } from "../../sim/index.ts"
import { BOARD_SPEED } from "../../sim/rail/boarding.ts"
import { TRAINS } from "../../sim/rail/models.ts"
import {
  kmh,
  overlayKey,
  type Overlays,
  pausable,
  promptText,
  restingSource,
  routeOverlayKeys,
  startGuardedLoop,
} from "../hud.ts"

const pose = { x: 0, y: 0, angle: 0 }
const view = (patch: Partial<PlayerViewModel>): PlayerViewModel => ({
  prev: pose,
  pose,
  velocity: { x: 0, y: 0 },
  mode: "foot",
  vehicle: undefined,
  z: 0,
  nearby: undefined,
  nearbyPerson: undefined,
  dragging: false,
  subtitle: undefined,
  turns: 0,
  ...patch,
})

test("interaction subtitles leave the prompt readable on desktop and short touch screens", () => {
  const css = readFileSync(new URL("../hud.css", import.meta.url), "utf8")
  const bottom = (selector: string): number => {
    const start = css.indexOf(selector)
    assert.ok(start >= 0, `missing ${selector}`)
    const open = css.indexOf("{", start)
    const rule = css.slice(open + 1, css.indexOf("}", open))
    const value = /bottom:\s*(\d+)px/.exec(rule)?.[1]
    assert.ok(value, `missing ${selector} bottom`)
    return Number(value)
  }
  assert.ok(
    bottom("#hud-subtitle") >= bottom("#hud-prompt,\n#hud-loading") + 50,
    "two subtitle lines stay above the action prompt",
  )
  assert.ok(
    bottom("html.touch #hud-subtitle") >= 150,
    "a short landscape phone keeps the subtitles over the touch controls",
  )
})

test("the prompt names the action the key would take", () => {
  assert.equal(promptText(view({})), "")
  assert.equal(
    promptText(view({ nearby: { label: "Fiat Panda", occupied: false, stolen: false } })),
    "F — steal Fiat Panda",
  )
  assert.equal(
    promptText(view({ nearby: { label: "Fiat Panda", occupied: false, stolen: true } })),
    "F — enter Fiat Panda",
  )
  assert.equal(
    promptText(view({ nearby: { label: "Piaggio Ape", occupied: true, stolen: false } })),
    "F — carjack Piaggio Ape",
  )
  assert.equal(
    promptText(view({ mode: "driving", vehicle: { label: "Fiat Panda", speed: 3 } })),
    "F — exit",
  )
  assert.equal(
    promptText(
      view({ mode: "down", nearby: { label: "Fiat Panda", occupied: false, stolen: false } }),
    ),
    "",
  )
  assert.equal(
    promptText(
      view({ mode: "dead", nearby: { label: "Fiat Panda", occupied: false, stolen: false } }),
    ),
    "",
  )
  assert.equal(
    promptText(view({ nearbyPerson: { grab: true, down: true, dead: false } })),
    "G — grab person",
  )
  assert.equal(
    promptText(view({ nearbyPerson: { grab: true, down: false, dead: true } })),
    "G — grab person",
  )
  assert.equal(
    promptText(view({ nearbyPerson: { grab: false, down: false, dead: false } })),
    "I — insult",
  )
  assert.equal(promptText(view({ dragging: true })), "G — release body")
})

test("speed reads in whole km/h, reversing included", () => {
  assert.equal(kmh(10), 36)
  assert.equal(kmh(-2.5), 9)
})

// Regression: a train lets you out only below BOARD_SPEED, but the prompt and the touch EXIT pad offered it at 34 km/h.
test("driving a train, the prompt offers to get out only while it is slow enough to leave, backing up too; a car at any speed", () => {
  const { label } = TRAINS.atr220
  const train = (speed: number) =>
    view({ mode: "driving", vehicle: { label, speed, kind: "train" } })
  assert.equal(promptText(train(BOARD_SPEED - 0.1)), "F — exit")
  assert.equal(promptText(train(-(BOARD_SPEED - 0.1))), "F — exit")
  assert.equal(promptText(train(BOARD_SPEED)), "")
  assert.equal(promptText(train(-8.3)), "", "backing up at 30 km/h")
  assert.equal(
    promptText(view({ mode: "driving", vehicle: { label: "Fiat Panda", speed: 30 } })),
    "F — exit",
  )
})

/** A keydown/keyup the way a browser fills it (Node's EventTarget has no KeyboardEvent). */
const keyEvent = (type: string, code: string, key: string, extra: object = {}) =>
  Object.assign(new Event(type, { cancelable: true }), {
    code,
    key,
    repeat: false,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    ...extra,
  })

/** What `overlayKey` makes of a keydown of `key` at `code`, with the title card gone and nothing open unless `open` says so. */
const action = (code: string, key: string, extra: object = {}, open: Partial<Overlays> = {}) =>
  overlayKey(keyEvent("keydown", code, key, extra), {
    title: false,
    map: false,
    settings: false,
    ...open,
  })

test("M toggles the map by the character it types, or its place where the layout types no ASCII there; repeats and chords do nothing", () => {
  assert.equal(action("KeyM", "m"), "toggleMap")
  assert.equal(action("KeyM", "M"), "toggleMap", "Shift+M")
  assert.equal(action("KeyM", "m", {}, { map: true }), "toggleMap", "M closes the map too")
  assert.equal(action("Semicolon", "m"), "toggleMap", "AZERTY: the key labelled M")
  assert.equal(action("KeyM", ","), undefined, "AZERTY: the QWERTY M position types a comma")
  assert.equal(
    action("KeyM", "ь"),
    "toggleMap",
    "Cyrillic: no Latin letter, so the position counts",
  )
  for (const chord of [
    { repeat: true },
    { metaKey: true },
    { ctrlKey: true },
    { altKey: true, key: "µ" },
  ])
    assert.equal(action("KeyM", "m", chord), undefined, JSON.stringify(chord))
  assert.equal(action("KeyW", "w"), undefined)
})

test("Esc closes the map when it is open, else opens or closes the settings; over the settings M does nothing", () => {
  assert.equal(action("Escape", "Escape"), "toggleSettings")
  assert.equal(action("Escape", "Escape", {}, { settings: true }), "toggleSettings")
  assert.equal(action("Escape", "Escape", {}, { map: true }), "closeMap")
  assert.equal(action("KeyM", "m", {}, { settings: true }), undefined)
  for (const chord of [{ repeat: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true }])
    assert.equal(action("Escape", "Escape", chord), undefined, JSON.stringify(chord))
})

// The key that dismisses "Press any key" must not open the settings or the map behind the card.
test("no key opens anything while the title card is up", () => {
  for (const [code, key] of [
    ["Escape", "Escape"],
    ["KeyM", "m"],
  ] as const)
    assert.equal(action(code, key, {}, { title: true }), undefined, key)
})

// Regression: the Esc that opened the settings went on to its default, the browser closing the open dialog, so they never showed.
test("the overlay keys reach the window's listener: each keydown runs its action against the overlays' state then, and only its default is cancelled", () => {
  const host = new EventTarget(),
    calls: Array<string> = []
  let open: Overlays = { title: true, map: false, settings: false }
  routeOverlayKeys(host, {
    open: () => open,
    toggleMap: () => calls.push("map"),
    closeMap: () => calls.push("close"),
    toggleSettings: () => calls.push("settings"),
  })
  /** Whether the keydown's default is left to the browser. */
  const down = (code: string, key: string) => host.dispatchEvent(keyEvent("keydown", code, key))
  assert.equal(down("Escape", "Escape"), true, "the title card's: no action, the default stays")
  open = { ...open, title: false }
  assert.equal(down("Escape", "Escape"), false)
  assert.equal(down("KeyW", "w"), true)
  host.dispatchEvent(keyEvent("keyup", "Escape", "Escape"))
  open = { ...open, map: true }
  down("Escape", "Escape")
  assert.deepEqual(calls, ["settings", "close"])
})

// Regression: keys tapped while the map was open queued up and acted on resume (F stole a car).
test("pausing for the map or the settings drops taps made on it, keeps held keys held, and skips the sim", () => {
  const host = new EventTarget()
  const keyboard = Keyboard.actions(host as unknown as Window, bindings)
  let open = false,
    ticks = 0
  const update = pausable(
    () => open,
    keyboard,
    () => ++ticks,
    -1,
  )
  host.dispatchEvent(keyEvent("keydown", "KeyW", "w"))
  open = true
  host.dispatchEvent(keyEvent("keydown", "KeyF", "f"))
  host.dispatchEvent(keyEvent("keyup", "KeyF", "f"))
  assert.equal(update(), -1)
  assert.equal(ticks, 0)
  open = false
  assert.equal(update(), 1)
  const now = keyboard.snapshot()
  assert.equal(
    now.actions.action.pressed,
    false,
    "the F tapped on the map does not steal a car on resume",
  )
  assert.equal(now.actions.up.held, true, "W held through the pause is still held")
})

/** A tick source the test drives: `tick` sends a frame, as an animation frame would, until the loop stops it. */
const fakeFrames = () => {
  let onTick: ((tick: FixedLoop.Tick) => void) | undefined
  let stops = 0
  return {
    source: {
      subscribe: (next: (tick: FixedLoop.Tick) => void) => {
        onTick = next
        return { stop: () => void stops++ }
      },
    },
    tick: (deltaMS = 1000 / 60) => onTick?.({ deltaMS }),
    stops: () => stops,
  }
}

// Regression: a throw in a frame ended the animation frames with the last one on screen, and nothing said the game had stopped.
test("a frame that throws or fails stops the loop for good and halts once with what went wrong", () => {
  const boom = new Error("boom")
  const cases = [
    { name: "a render that throws", fault: "render", halted: boom },
    { name: "a sim step that throws", fault: "update", halted: boom },
    {
      name: "a sim step that fails",
      fault: "failure",
      halted: { kind: "UpdateFailure", error: "bad" },
    },
    { name: "a bad tick", fault: "tick", halted: { kind: "InvalidTickDelta", deltaMS: -1 } },
  ] as const
  for (const { name, fault, halted } of cases) {
    const frames = fakeFrames()
    const runs = { update: 0, render: 0 }
    const halts: unknown[] = []
    const loop = startGuardedLoop(
      {
        source: frames.source,
        step: Clock.hz(60),
        maxFrameSeconds: 0.25,
        maxStepsPerFrame: 5,
        update: () => {
          runs.update++
          if (fault === "update" && runs.update > 1) throw boom
          return fault === "failure" && runs.update > 1
            ? Result.failure("bad")
            : Result.success(undefined)
        },
        render: () => {
          runs.render++
          if (fault === "render" && runs.render > 1) throw boom
        },
      },
      (error) => halts.push(error),
    )
    assert.equal(loop.ok, true)
    frames.tick()
    assert.deepEqual([runs, halts], [{ update: 1, render: 1 }, []], `${name}: a good frame first`)
    frames.tick(fault === "tick" ? -1 : undefined)
    assert.deepEqual(halts, [halted], `${name}: halted once`)
    assert.equal(frames.stops(), 1, `${name}: the frames stopped`)
    const after = { ...runs }
    frames.tick()
    frames.tick()
    assert.deepEqual([runs, halts.length], [after, 1], `${name}: no frame runs after`)
  }
})

/**
 * The host's loop as `main.ts` wires it, over a browser whose animation frames the test runs:
 * `open` is the map or the settings, `loading` a tile the view still needs, `steps` the sim's steps
 * and `drawn` the seconds each unpaused frame drew.
 */
const pausedGame = () => {
  const host = new EventTarget(),
    keyboard = Keyboard.actions(host as unknown as Window, bindings)
  const asked = new Map<number, (now: number) => void>()
  let handle = 0,
    now = 0
  const game = {
    open: false,
    loading: false,
    steps: 0,
    drawn: [] as Array<number>,
    acted: 0,
    throws: false,
  }
  const frames = restingSource(
    BrowserTickSource.make({
      requestAnimationFrame: (frame) => {
        asked.set(++handle, frame)
        return handle
      },
      cancelAnimationFrame: (old) => void asked.delete(old),
    }),
    () => game.open && !game.loading,
    () => keyboard.snapshot(),
  )
  startGuardedLoop(
    {
      source: frames.source,
      step: Clock.hz(60),
      maxFrameSeconds: 0.25,
      maxStepsPerFrame: 5,
      update: pausable(
        () => game.open,
        keyboard,
        () => {
          game.steps++
          if (keyboard.snapshot().actions.action.pressed) game.acted++
          return Result.success(undefined)
        },
        Result.success(undefined),
      ),
      render: (frame) => {
        if (game.throws) throw new Error("boom")
        if (!game.open) game.drawn.push(frame.elapsedSeconds)
      },
    },
    () => {},
  )
  /** Runs `count` screen refreshes 17 ms apart and says in how many the page had asked for a frame. */
  const refresh = (count: number): number => {
    let ran = 0
    for (let k = 0; k < count; k++) {
      now += 17
      const due = [...asked.values()]
      asked.clear()
      for (const frame of due) frame(now)
      ran += due.length
    }
    return ran
  }
  return {
    game,
    wake: frames.wake,
    refresh,
    /** Time passes with no frame asked for. */
    wait: (ms: number) => (now += ms),
    tap: (code: string, key: string) => {
      host.dispatchEvent(keyEvent("keydown", code, key))
      host.dispatchEvent(keyEvent("keyup", code, key))
    },
  }
}

// Regression: with the map or the settings open the loop went on asking for 60 frames a second, each of which found the game paused.
test("a paused game with nothing left to do asks for no frame; it does while a tile is still to come, and rests once it is in", () => {
  const { game, refresh, wake } = pausedGame()
  assert.equal(refresh(10), 10, "in play, every refresh")
  game.open = game.loading = true
  assert.equal(refresh(10), 10, "a tile to come: every refresh")
  game.loading = false
  assert.equal(refresh(10), 1, "the one that finds nothing to do")
  // A resize, a graphics change, a restored context, a teleport: the view wants tiles anew.
  wake()
  assert.equal(refresh(10), 1, "woken over the pause with nothing to do, one frame")
  game.loading = true
  wake()
  wake()
  assert.equal(refresh(10), 10, "woken for a tile, every refresh, one frame each")
  game.loading = false
  assert.equal(refresh(10), 1)
})

test("closing what paused the game resumes at the next refresh, with no time to catch up on after a second or ten minutes", () => {
  for (const pause of [1000, 600_000]) {
    const { game, refresh, wake, wait } = pausedGame()
    refresh(10)
    game.open = true
    refresh(2)
    const { steps } = game
    game.drawn = []
    wait(pause)
    game.open = false
    wake()
    assert.equal(refresh(1), 1, "the next refresh draws")
    assert.deepEqual([game.steps - steps, game.drawn], [0, [0]], "from where it stood")
    refresh(2)
    assert.ok(game.steps - steps <= 3, `${game.steps - steps} steps in the two frames after`)
    assert.deepEqual(game.drawn, [0, 0.017, 0.017])
  }
})

test("keys tapped while the loop rests do nothing on resume, and waking a loop that runs loses none", () => {
  const { game, refresh, wake, tap } = pausedGame()
  refresh(2)
  game.open = true
  refresh(2)
  tap("KeyF", "f")
  game.open = false
  wake()
  refresh(3)
  assert.equal(game.acted, 0, "the F tapped over the pause")
  tap("KeyF", "f")
  wake() // the window resized in play
  refresh(3)
  assert.equal(game.acted, 1, "the F tapped in play")
})

test("a game that stopped for good is not woken", () => {
  const { game, refresh, wake } = pausedGame()
  game.throws = true
  assert.equal(refresh(3), 1)
  wake()
  assert.equal(refresh(3), 0)
})
