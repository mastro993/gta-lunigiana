/**
 * Mobile mode's controls (markup in index.html, layout in hud.css). On foot, a stick appears under
 * a thumb on the left half of the screen and walks the way it leans, any direction, slowly when
 * pushed lightly; with a gun in hand, another on the right half aims it, and fires at its edge, in
 * the place of the blows' buttons, a tap on the gun opens the wheel of guns, whose places are buttons
 * too, and one on its rounds reloads. Driving, buttons take its place: ◀ ▶ on the left steer, Gas and Brake on the
 * right; in a train, which has no steering, its horn's low tone takes their place. Every action has
 * a button, shown in the mode it works in. They are one of the devices `mergeControls`
 * (`src/sim/controls.ts`) merges. Ritmo's `Touch` tracks the fingers; its zones are read from the
 * drawn controls, so they always match, and a control the mode or the vehicle hides is `null`, so
 * Touch lets go of it under a thumb that stays down (the stick on getting in, ◀ on getting out,
 * ◀ ▶ on boarding a train).
 *
 * @module hud/touch
 */
import { Touch } from "@typeonce/ritmo-browser"

import { TOUCH_ACTIONS, type TouchAction } from "../sim/controls.ts"
import { type PlayerViewModel } from "../sim/index.ts"
import { roundsShown } from "./gun.ts"
import { actionFor } from "./hud.ts"
import { element } from "./title.ts"

/** A CSS transform's matrix(a, b, c, d, e, f), as DOMMatrix holds it. */
interface Affine {
  readonly a: number
  readonly b: number
  readonly c: number
  readonly d: number
  readonly e: number
  readonly f: number
}

/**
 * The point in a box's own frame under the screen point (x, y), when CSS draws the box, sitting at
 * the screen's top left, with `transform` about `origin` (its transform-origin, px): the inverse
 * of screen = origin + M (p − origin) + (e, f), M being the matrix's 2 × 2 part.
 */
export const unturn = (
  { a, b, c, d, e, f }: Affine,
  origin: { readonly x: number; readonly y: number },
  x: number,
  y: number,
) => {
  const det = a * d - b * c,
    sx = x - origin.x - e,
    sy = y - origin.y - f
  return { x: origin.x + (d * sx - c * sy) / det, y: origin.y + (a * sy - b * sx) / det }
}

/**
 * The canvas as the touch surface, in the page's own frame: a phone held upright turns the page a
 * quarter (hud.css), but touches arrive in screen coordinates, so each is turned back first.
 */
const surface = (canvas: HTMLCanvasElement): Touch.TouchTarget => {
  const page = canvas.ownerDocument.body,
    window = canvas.ownerDocument.defaultView!
  const turned = new Map<(event: Touch.TouchEventLike) => void, (event: PointerEvent) => void>()
  return {
    addEventListener: (type, listener) => {
      const local = (event: PointerEvent) => {
        const style = window.getComputedStyle(page)
        const [x = 0, y = 0] = style.transformOrigin.split(" ").map(parseFloat)
        const at =
          style.transform === "none"
            ? { x: event.clientX, y: event.clientY }
            : unturn(new DOMMatrix(style.transform), { x, y }, event.clientX, event.clientY)
        listener({
          clientX: at.x,
          clientY: at.y,
          pointerId: event.pointerId,
          pointerType: event.pointerType,
          preventDefault: () => event.preventDefault(),
        })
      }
      turned.set(listener, local)
      canvas.addEventListener(type, local)
    },
    removeEventListener: (type, listener) =>
      canvas.removeEventListener(type, turned.get(listener) ?? listener),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      width: page.clientWidth,
      height: page.clientHeight,
    }),
    setPointerCapture: (pointerId) => canvas.setPointerCapture(pointerId),
    style: canvas.style,
  }
}

/** Whether hud.css hides `node` in the current mode. */
const hidden = (node: HTMLElement) => node.offsetParent === null

/** A drawn control's touch zone in the page's frame: the circle it is drawn as, or `null` while hidden. */
const zone = (node: HTMLElement): Touch.ButtonZone | null =>
  hidden(node)
    ? null
    : {
        center: {
          x: node.offsetLeft + node.offsetWidth / 2,
          y: node.offsetTop + node.offsetHeight / 2,
        },
        radius: node.offsetWidth / 2,
      }

/** A floating stick's markup: at rest it sits where hud.css puts it; held, it is centred where the thumb landed, its knob under the thumb. */
const makeStick = (node: HTMLElement) => {
  const knob = node.firstElementChild as HTMLElement
  let moved = "",
    leaned = ""
  return {
    node,
    draw: (at: Touch.StickView | null): void => {
      node.classList.toggle("held", at !== null)
      const move =
        at === null
          ? ""
          : `translate(${at.origin.x - node.offsetLeft - node.offsetWidth / 2}px, ${at.origin.y - node.offsetTop - node.offsetHeight / 2}px)`
      const lean =
        at === null ? "" : `translate(${at.knob.x - at.origin.x}px, ${at.knob.y - at.origin.y}px)`
      if (move !== moved) node.style.transform = moved = move
      if (lean !== leaned) knob.style.transform = leaned = lean
    },
  }
}

/** Binds the touch controls to their markup over `canvas`: `touch` is the device to merge, `draw` runs once per frame. While the game is `paused` the stick that aims lets go. */
export const makeTouchControls = (
  document: Document,
  canvas: HTMLCanvasElement,
  paused: () => boolean,
) => {
  const root = element(document, "hud-touch"),
    walk = makeStick(element(document, "hud-stick")),
    aim = makeStick(element(document, "hud-aim"))
  const pads = Object.fromEntries(
    TOUCH_ACTIONS.map((key) => [key, element(document, `hud-touch-${key}`)]),
  ) as Record<TouchAction, HTMLElement>
  // A tap on the game is the controls' alone. The browser's click comes after the finger lifts, when a control that closed
  // under it (a place on the wheel) is gone, and would press what lies there: the minimap, which opens the full map.
  canvas.addEventListener("touchend", (event) => event.preventDefault(), { passive: false })
  // Read again on every snapshot and every new touch, so the zones follow the controls hud.css shows
  // in the current mode: a hidden one is null, and Touch lets go of it under a thumb that stays down.
  const touch = Touch.actions(surface(canvas), document.defaultView!, ({ width, height }) => ({
    sticks: {
      move: hidden(walk.node)
        ? null
        : {
            region: { left: 0, top: 0, width: width / 2, height },
            radius: walk.node.offsetWidth / 2,
          },
      aim:
        hidden(aim.node) || paused()
          ? null
          : {
              region: { left: width / 2, top: 0, width: width / 2, height },
              radius: aim.node.offsetWidth / 2,
            },
    },
    buttons: Object.fromEntries(TOUCH_ACTIONS.map((key) => [key, zone(pads[key])])) as Record<
      TouchAction,
      Touch.ButtonZone | null
    >,
  }))
  return {
    touch,
    /** Shows the buttons of the player's mode and vehicle, the action button's verb, the held controls lit and the stick under the thumb. */
    draw: (view: PlayerViewModel): void => {
      if (root.dataset.mode !== view.mode) root.dataset.mode = view.mode
      // "train" hides ◀ ▶ (hud.css): their zones turn null, and Touch lets go of a finger on one.
      const vehicle = view.vehicle?.kind ?? ""
      if (root.dataset.vehicle !== vehicle) root.dataset.vehicle = vehicle
      // With a gun in hand hud.css shows the stick that aims in the place of the blows' buttons.
      const gun = view.gun === undefined ? "" : view.gun.drawn ? "drawn" : "away"
      if (root.dataset.gun !== gun) root.dataset.gun = gun
      const shown = view.gun === undefined ? "–" : roundsShown(view.gun),
        rounds = shown === "–" ? shown : `${shown}/${view.gun!.stock}`
      if (pads.reload.textContent !== rounds) pads.reload.textContent = rounds
      const verb = actionFor(view)?.verb ?? ""
      if (pads.action.textContent !== verb) pads.action.textContent = verb
      const grab = view.dragging ? "Release" : view.nearbyPerson?.grab === true ? "Grab" : ""
      if (pads.grab.textContent !== grab) pads.grab.textContent = grab
      const insult =
        view.nearbyPerson === undefined || view.nearbyPerson.down || view.nearbyPerson.dead
          ? ""
          : "Insult"
      if (pads.insult.textContent !== insult) pads.insult.textContent = insult
      const live = touch.view()
      for (const key of TOUCH_ACTIONS) pads[key].classList.toggle("held", live.buttons[key].held)
      walk.draw(live.sticks.move)
      aim.draw(live.sticks.aim)
    },
  }
}

/**
 * On the first tap, asks for the full screen, then for landscape, which a browser grants only in
 * full screen (Android). An iPhone grants neither to a page; the page turns itself there (hud.css).
 */
export const holdLandscape = (window: Window): void => {
  // On the click, the tap's last event: the full screen uses up the tap's user activation, which
  // the speaker needs first (it starts the sound on the touchend before it).
  window.addEventListener(
    "click",
    () => {
      void Promise.resolve()
        .then(() => window.document.documentElement.requestFullscreen({ navigationUI: "hide" }))
        .then(() => window.screen.orientation.lock("landscape"))
        .catch(() => {}) // refused or unsupported: the game plays on as it is
    },
    { once: true },
  )
}
