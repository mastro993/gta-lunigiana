/**
 * The gamepad outside play: the pads as the browser gives them, what a menu leaves of them to the
 * game, and the menus they work. Select opens the full map and Start the settings, as M and Esc do
 * (`overlayFor` in hud.ts); on the title card any button plays; in the settings the D-pad or the
 * left stick moves the focus, A picks and B closes; on the map they pan, the triggers zoom and B
 * closes. A pad that comes unplugged while it is played with opens the settings, which pause the
 * game. The game's own bindings are `padBindings` in `src/sim/controls.ts`.
 *
 * @module hud/gamepad
 */
import { type Controls, Gamepad } from "@typeonce/ritmo-browser"

import { TRIGGER_REST } from "../sim/controls.ts"
import { overlayFor, type Overlays, type OverlayAction } from "./hud.ts"

/** The buttons the menus take, beside the triggers' pull. */
export const menuBindings = {
  move: Gamepad.vector({
    stick: "left",
    up: ["dpadUp"],
    down: ["dpadDown"],
    left: ["dpadLeft"],
    right: ["dpadRight"],
  }),
  map: ["select"],
  menu: ["start"],
  pick: ["south"],
  back: ["east"],
} as const

/**
 * The window's pads, read only when a snapshot is taken (each step and each frame): Ritmo's own
 * reading on every animation frame would keep asking the page for frames while the loop rests.
 */
export const padHost = (window: Pick<Window, "navigator">): Gamepad.GamepadHost => ({
  navigator: window.navigator,
  requestAnimationFrame: () => 0,
  cancelAnimationFrame: () => {},
})

const UP: Gamepad.ButtonReading = { pressed: false, value: 0 }

/**
 * `host`'s pads as the game reads them: a button that is down while a menu is open, or as play
 * resumes, reads as up until it is let go and pressed again, so what a menu was told (B to close
 * it) does nothing in the street.
 */
export const padInPlay = (
  host: Gamepad.GamepadHost,
  menuOpen: () => boolean,
): Gamepad.GamepadHost => {
  const spent = new Set<string>()
  let was = false
  return {
    ...host,
    navigator: {
      getGamepads: () => {
        const open = menuOpen(),
          spend = open || was
        was = open
        return host.navigator.getGamepads().map((pad) => {
          if (pad === null) return null
          const { id, index, connected, mapping, axes } = pad
          const buttons = pad.buttons.map((button, at) => {
            const key = `${index}:${at}`
            if (!button.pressed && button.value < TRIGGER_REST) spent.delete(key)
            else if (spend) spent.add(key)
            return spent.has(key) ? UP : button
          })
          return { id, index, connected, mapping, axes, buttons }
        })
      },
    },
  }
}

/** A direction held in a menu steps again after `first` s, then every `next` s. */
const REPEAT = { first: 0.4, next: 0.12 } as const
/** How far the stick leans to step through a menu. */
const LEAN = 0.5
/** The map's pan at full tilt, px/s, and its zoom at a full pull, e-folds a second. */
const MAP_MOVE = { pan: 900, zoom: 2 } as const

/** Which way a tilt steps through a list: 1 on (down or right), −1 back, 0 not at all. */
const stepOf = ({ x, y }: Controls.Vector): -1 | 0 | 1 => {
  const along = Math.abs(y) >= Math.abs(x) ? y : x
  return along > LEAN ? 1 : along < -LEAN ? -1 : 0
}

/** What the pad works outside play: the overlays, as the keys route to them, and what is in each. */
export interface PadMenus extends Readonly<Record<OverlayAction, () => void>> {
  readonly open: () => Overlays
  /** A button went down: the sound may start. */
  readonly pressed: () => void
  /** Hides the title card, once it says it can go. */
  readonly play: () => void
  readonly settings: {
    /** Moves the focus `by` controls on. */
    readonly step: (by: 1 | -1) => void
    /** Works the control in focus, as a click does. */
    readonly pick: () => void
  }
  readonly map: {
    readonly pan: (dx: number, dy: number) => void
    readonly zoom: (factor: number) => void
  }
}

/** Binds `pad` to the `menus`; `update` once a frame, paused or not. */
export const makePadMenus = (pad: Gamepad.Actions<typeof menuBindings>, menus: PadMenus) => {
  let connected = false,
    /** The way held, and the seconds until it steps again: never, for one held since before the settings opened. */
    held: -1 | 0 | 1 = 0,
    due = Infinity
  return {
    /** Whether a pad is plugged in: the loop then keeps running over a pause, to hear it. */
    connected: (): boolean => connected,
    /** Reads the pad after `dt` seconds; `playing` is whether the player's last input came from it. */
    update: (dt: number, playing: boolean): void => {
      const now = pad.snapshot(),
        lost = connected && !now.connected
      connected = now.connected
      const { map, menu, pick, back } = now.actions,
        { move } = now.vectors,
        open = menus.open()
      const pressed = Object.values(now.buttons).some((button) => button.pressed)
      if (pressed) menus.pressed()
      if (open.title) {
        if (pressed) menus.play()
        return
      }
      const paused = open.map || open.settings
      if (lost) {
        if (playing && !paused) menus.toggleSettings()
        return
      }
      const action =
        menu.pressed || (back.pressed && paused)
          ? overlayFor("menu", open)
          : map.pressed
            ? overlayFor("map", open)
            : undefined
      const way = stepOf(move)
      if (way === held) due -= dt
      else due = REPEAT.first
      const again = way === held && due <= 0
      const stepped = way !== held || again
      if (again) due = REPEAT.next
      held = way
      if (!open.settings) due = Infinity
      if (action !== undefined) {
        menus[action]()
        return
      }
      if (open.settings) {
        if (way !== 0 && stepped) menus.settings.step(way)
        if (pick.pressed) menus.settings.pick()
      } else if (open.map) {
        const reach = MAP_MOVE.pan * dt,
          pull = now.rightTrigger - now.leftTrigger
        // The stick looks that way over the map, so the map slides the other.
        if (move.x !== 0 || move.y !== 0) menus.map.pan(-move.x * reach, -move.y * reach)
        if (Math.abs(pull) > TRIGGER_REST) menus.map.zoom(Math.exp(MAP_MOVE.zoom * dt * pull))
      }
    },
  }
}
