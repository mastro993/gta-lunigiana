/**
 * The corner that says what gun the player has in hand: its name, the rounds in its magazine and in stock, and its
 * silhouette; and the wheel of guns, while it is open (markup in index.html). On a touch screen the corner is the switch
 * too, its rounds and its silhouette buttons (hud/touch.ts). It fades once the gun is away (hud.css).
 *
 * @module hud/gun
 */
import { HANDS, WHEEL } from "../sim/carried.ts"
import type { Gun } from "../sim/guns.ts"
import type { GunViewModel } from "../sim/index.ts"
import { element, set } from "./title.ts"

/** The rounds in the magazine as shown: a dash while a whole magazine is on its way, the shells counted as they go in. */
export const roundsShown = ({ rounds, reloading, shells }: GunViewModel): string =>
  reloading && !shells ? "–" : String(rounds)

/** The wheel's buttons, in `WHEEL`'s order. */
const PLACES = ["firstGun", "secondGun", "thirdGun", "fourthGun", "handsFree"] as const

/** Draws `gun`'s silhouette in the `<use>` under `node`. */
const silhouette = (node: Element, gun: Gun | undefined): void => {
  const use = node.querySelector("use")
  if (use === null) return
  const href = gun === undefined ? "" : `#gun-${gun}`
  if (use.getAttribute("href") !== href) use.setAttribute("href", href)
}

/** Binds the wheel to its markup; `draw` once per frame with the player's guns, nothing while it is shut. */
const makeWheel = (document: Document) => {
  const root = element(document, "hud-wheel"),
    places = PLACES.map((action) => element(document, `hud-touch-${action}`))
  return (gun: GunViewModel | undefined): void => {
    const shown = gun?.wheel !== undefined
    if (root.hidden === shown) root.hidden = !shown
    if (gun?.wheel === undefined) return
    const picked = gun.wheel.pick ?? gun.held
    WHEEL.forEach((slot, i) => {
      const place = places[i]!,
        carried = slot === HANDS ? undefined : gun.slots[slot]
      place.classList.toggle("empty", carried === null)
      place.classList.toggle("picked", slot === picked)
      if (slot === HANDS) return
      silhouette(place, carried?.gun)
      set(place.querySelector("span")!, carried?.name ?? "")
    })
  }
}

/** Binds the corner to its markup; `draw` once per frame with the player's gun, none in a game without guns. */
export const makeGunCorner = (document: Document) => {
  const root = element(document, "hud-gun"),
    name = element(document, "hud-gun-name"),
    rounds = element(document, "hud-gun-rounds"),
    stock = element(document, "hud-gun-stock"),
    icons = [element(document, "hud-gun"), element(document, "hud-touch-gunWheel")],
    wheel = makeWheel(document)
  return {
    draw: (gun: GunViewModel | undefined, onFoot: boolean): void => {
      const shown = gun !== undefined && onFoot
      if (root.hidden === shown) root.hidden = !shown
      wheel(onFoot ? gun : undefined)
      if (gun === undefined) return
      for (const icon of icons) silhouette(icon, gun.gun)
      set(name, gun.name)
      set(rounds, roundsShown(gun))
      set(stock, String(gun.stock))
      root.classList.toggle("away", !gun.drawn)
      root.classList.toggle("empty", gun.rounds === 0 && !gun.reloading)
    },
  }
}
