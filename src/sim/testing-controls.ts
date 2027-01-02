/**
 * The test kit's controls: keys, a mouse, a gamepad and a touch screen played from timelines, and keys a
 * test plays as it goes, each a source for `start`'s `input` (testing.ts).
 *
 * @module testing-controls
 */
import { Gamepad, Keyboard, Pointer, Touch } from "@typeonce/ritmo-browser"

import {
  type Aim,
  type DeviceControls,
  keyBindings,
  mergeControls,
  mouseBindings,
  padBindings,
  type TouchAction,
  touchNames,
} from "./controls.ts"

/** Scripted keys, frame by frame. */
export type Timeline = ReadonlyArray<{
  readonly frame: number
  readonly press?: ReadonlyArray<Key>
  readonly release?: ReadonlyArray<Key>
}>

/** What each arrow key does: it walks, and it works a vehicle's pedal or wheel. */
const ARROWS = {
  up: ["move.up", "gas"],
  down: ["move.down", "brake"],
  left: ["move.left", "steerLeft"],
  right: ["move.right", "steerRight"],
} as const
type Arrow = keyof typeof ARROWS
/** A key a test presses: an arrow, or any other key by the action it is for. */
export type Key = Arrow | Exclude<keyof typeof keyBindings, "move" | (typeof ARROWS)[Arrow][1]>

const isArrow = (key: Key): key is Arrow => key in ARROWS
/** What `keys` press. */
const pressedBy = (keys: ReadonlyArray<Key> = []) =>
  keys.flatMap((key) => (isArrow(key) ? [...ARROWS[key]] : [key]))

/** The controls played by timelines: the keys', and a mouse's, a gamepad's and a touch screen's when given, with where they point. */
export const scripted = (
  keys: Timeline = [],
  others: {
    readonly mouse?: Pointer.Timeline
    readonly gamepad?: Gamepad.Timeline
    readonly touch?: Touch.Timeline<TouchAction, "move" | "aim">
    readonly aimOf?: (controls: DeviceControls) => Aim
  } = {},
) =>
  mergeControls({
    keyboard: Keyboard.scripted(
      keyBindings,
      keys.map(({ frame, press, release }) => ({
        frame,
        press: pressedBy(press),
        release: pressedBy(release),
      })),
    ),
    mouse: Pointer.scripted(mouseBindings, others.mouse ?? []),
    gamepad: Gamepad.scripted(padBindings, others.gamepad ?? []),
    touch: Touch.scripted(touchNames, others.touch ?? []),
    ...(others.aimOf === undefined ? {} : { aimOf: others.aimOf }),
  })

/** Controls a test plays as it goes (`start`'s `input`): keys held until let go, and taps that press a key and let it go within one step. */
export const liveKeys = () => {
  const listeners = new Map<string, (event: Keyboard.KeyEvent) => void>()
  const input = mergeControls({
    keyboard: Keyboard.actions(
      {
        addEventListener: (type: string, listener: (event: Keyboard.KeyEvent) => void) =>
          void listeners.set(type, listener),
        removeEventListener: () => {},
      },
      keyBindings,
    ),
  })
  const send = (type: "keydown" | "keyup", keys: ReadonlyArray<Key>) => {
    for (const key of keys) {
      // An arrow key's one press walks and works a pedal or the wheel, as on the live keyboard.
      const [binding] = keyBindings[isArrow(key) ? ARROWS[key][1] : key]
      listeners.get(type)!({
        ...(typeof binding === "string" ? { key: binding } : { key: "", code: binding.code }),
        repeat: false,
        preventDefault: () => {},
      })
    }
  }
  return {
    snapshot: () => input.snapshot(),
    hold: (...keys: Array<Key>) => send("keydown", keys),
    release: (...keys: Array<Key>) => send("keyup", keys),
    tap: (...keys: Array<Key>) => {
      send("keydown", keys)
      send("keyup", keys)
    },
  }
}

/** `keys` pressed on `frame` and released on the next. */
export const press = (frame: number, ...keys: Array<Key>): Timeline => [
  { frame, press: keys },
  { frame: frame + 1, release: keys },
]
