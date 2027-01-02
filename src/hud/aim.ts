/**
 * Where a gun points, between the picture and the map (docs/architecture/host-loop.md): the mouse over the
 * canvas, the ground a point of the picture shows, the point of the picture the ground is drawn at, and from
 * them the `Aim` the simulation reads each step. Only the host knows the camera, so only it can say.
 *
 * @module hud/aim
 */
import { type Keyboard, Pointer } from "@typeonce/ritmo-browser"
import type { Vec2 } from "@typeonce/ritmo-math"

import { type Aim, type DeviceControls, keyBindings, mouseBindings } from "../sim/controls.ts"
import { axesAt, ELEVATION } from "../sim/view.ts"

const SIN = Math.sin(ELEVATION),
  COS = Math.cos(ELEVATION)

/** The picture as drawn last: the map point (x, y) and the height (m a.s.l.) at its `middle` (CSS px), which way it is turned (`yaw`) and the metres a CSS px spans. */
export interface Picture {
  readonly x: number
  readonly y: number
  readonly height: number
  readonly yaw: number
  readonly middle: Vec2.Vec2
  readonly metresPerPx: number
}

/** The map point at `height` that `picture` draws at `px`. */
export const groundAt = (picture: Picture, px: Vec2.Vec2, height: number): Vec2.Vec2 => {
  const { up, right } = axesAt(picture.yaw),
    across = (px.x - picture.middle.x) * picture.metresPerPx,
    rise = (picture.middle.y - px.y) * picture.metresPerPx,
    along = (rise - (height - picture.height) * COS) / SIN
  return {
    x: picture.x + right.x * across + up.x * along,
    y: picture.y + right.y * across + up.y * along,
  }
}

/** Where `picture` draws the map point `at` at `height`, CSS px. */
export const pxOf = (picture: Picture, at: Vec2.Vec2, height: number): Vec2.Vec2 => {
  const { up, right } = axesAt(picture.yaw),
    dx = at.x - picture.x,
    dy = at.y - picture.y,
    across = dx * right.x + dy * right.y,
    rise = (dx * up.x + dy * up.y) * SIN + (height - picture.height) * COS
  return {
    x: picture.middle.x + across / picture.metresPerPx,
    y: picture.middle.y - rise / picture.metresPerPx,
  }
}

/** The player as drawn last: their place on the map and the height of their feet, m a.s.l. */
export interface DrawnPlayer extends Vec2.Vec2 {
  readonly height: number
}

/** Whether the mouse points the gun: it has been over the picture (`pointer`), and it or the keys were used last. */
export const pointing = (
  controls: Pick<DeviceControls, "lastUsed">,
  pointer: Vec2.Vec2 | undefined,
): pointer is Vec2.Vec2 => pointer !== undefined && controls.lastUsed === "keys"

/** A step's `Aim`: the ground under the `pointer` (CSS px) while the mouse points, else the way the stick that aims leans, turned with the view. */
export const aimOf = (
  controls: DeviceControls,
  pointer: Vec2.Vec2 | undefined,
  picture: Picture,
  player: DrawnPlayer,
): Aim => {
  const { yaw } = picture
  if (pointing(controls, pointer)) {
    const at = groundAt(picture, pointer, player.height)
    return { by: "pointer", x: at.x - player.x, y: at.y - player.y, yaw }
  }
  const { x, y } = controls.vectors.aim,
    { up, right } = axesAt(yaw)
  // A stick's y grows down the screen.
  return { by: "stick", x: right.x * x - up.x * y, y: right.y * x - up.y * y, yaw }
}

/** The guns' keys, which with Ctrl or Cmd are the browser's: reload the page, go back to its full size, take its first tab. */
const SHARED = new Set<string>(
  [
    keyBindings.reload,
    keyBindings.firstGun,
    keyBindings.secondGun,
    keyBindings.thirdGun,
    keyBindings.fourthGun,
    keyBindings.handsFree,
  ].map(([{ code }]) => code),
)

/** `window` as the keyboard's host, less the presses that are the browser's: Ritmo's Keyboard takes a bound key whatever is held with it, and keeps it from the browser. */
export const keyHost = (
  window: Pick<Window, "addEventListener" | "removeEventListener">,
): Keyboard.KeyboardHost => {
  const heard = new Map<unknown, EventListener>()
  return {
    addEventListener: (type: string, listener: (event: never) => void) => {
      const local = (event: Event) => {
        const { ctrlKey, metaKey, code } = event as KeyboardEvent
        if (type === "keydown" && (ctrlKey || metaKey) && SHARED.has(code)) return
        listener(event as never)
      }
      heard.set(listener, local)
      window.addEventListener(type, local)
    },
    removeEventListener: (type: string, listener: (event: never) => void) =>
      window.removeEventListener(type, heard.get(listener)!),
  }
}

/** The bit of `PointerEvent.buttons` for each `PointerEvent.button`. */
const HELD = [1, 4, 2, 8, 16] as const

/**
 * Wheel events nearer than this to the one before, ms, are one burst. A trackpad's flick sends one a frame (8–17 ms), and its
 * momentum goes on sending them; notches rolled by hand come further apart (TUNED, not measured on real hardware).
 */
const BURST = 50

/**
 * The mouse over `canvas`: the `device` to merge, its last place over the canvas (`at`, CSS px, undefined until it is first
 * there) and `letGo`, which lets every button go until it is pressed again, as the map or the settings opening do. A button
 * held captures the pointer, so the aim goes on over the minimap; off the page the aim stays where it was and the buttons count as let go.
 * Each burst of wheel events is one step of the wheel, by the way it turns, however far: a notch can be 4 px and a flick 700.
 * With Ctrl or Cmd the wheel stays the browser's; with Shift it may come as a sideways scroll, which counts all the same.
 */
export const makeMouse = (canvas: HTMLCanvasElement, window: Window) => {
  let letGo = (): void => {},
    last: Vec2.Vec2 | undefined
  /** The way the wheel turned last, and when. */
  let rolled = { way: 0, at: -Infinity }
  const heard = new Map<string, EventListener>()
  const target: Pointer.PointerTarget = {
    addEventListener: (type: string, listener: (event: never) => void, options?: object) => {
      const local = (event: Event) => {
        if (type === "wheel") {
          const { deltaX, deltaY, timeStamp, ctrlKey, metaKey, shiftKey } = event as WheelEvent
          if (ctrlKey || metaKey) return
          event.preventDefault()
          // macOS turns a mouse wheel rolled with Shift, the sprint key, into a sideways scroll.
          const way = Math.sign(shiftKey && deltaY === 0 ? deltaX : deltaY)
          if (way === 0) return
          const goesOn = way === rolled.way && timeStamp - rolled.at < BURST
          rolled = { way, at: timeStamp }
          // One full step of Ritmo's, which counts a wheel in those.
          const notch = { deltaX: 0, deltaY: way * Pointer.wheelStep, deltaMode: 0 }
          if (!goesOn) listener({ ...notch, preventDefault: () => {} } as never)
          return
        }
        if (type.startsWith("pointer") && type !== "pointerup") {
          const { button, buttons, clientX: x, clientY: y, pointerType } = event as PointerEvent
          if (pointerType !== "touch") {
            if (x < 0 || y < 0 || x >= window.innerWidth || y >= window.innerHeight) return letGo()
            last = { x, y }
            // A button that goes down or up while another is held comes as a move, which Ritmo's Pointer takes for no more.
            const bit = HELD[button]
            if (type === "pointermove" && bit !== undefined)
              return heard.get((buttons & bit) > 0 ? "pointerdown" : "pointerup")?.(event)
          }
        }
        listener(event as never)
      }
      heard.set(type, local)
      canvas.addEventListener(type, local, options)
    },
    removeEventListener: (type: string) => canvas.removeEventListener(type, heard.get(type)!),
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    setPointerCapture: (id) => canvas.setPointerCapture(id),
    releasePointerCapture: (id) => canvas.releasePointerCapture(id),
  }
  // A press on the picture let go over the minimap asks for the browser's menu there, where Pointer does not stop it.
  let ours = false
  window.addEventListener("pointerdown", ({ target: on }) => (ours = on === canvas), true)
  window.addEventListener("contextmenu", (event) => {
    if (ours) event.preventDefault()
  })
  const device = Pointer.actions(
    target,
    {
      addEventListener: (type, listener) => {
        letGo = listener
        window.addEventListener(type, listener)
      },
      removeEventListener: (type, listener) => window.removeEventListener(type, listener),
    },
    mouseBindings,
  )
  return { device, at: () => last, letGo: () => letGo() }
}
