/**
 * The corner that says what gun the player carries: its name, the rounds in its magazine and in stock, and its
 * silhouette (markup in index.html). On a touch screen it is the switch too, its rounds and its silhouette buttons
 * (hud/touch.ts). It fades once the gun is away (hud.css).
 *
 * @module hud/gun
 */
import type { GunViewModel } from "../sim/index.ts"
import { element, set } from "./title.ts"

/** Binds the corner to its markup; `draw` once per frame with the player's gun, none in a game without guns. */
export const makeGunCorner = (document: Document) => {
  const root = element(document, "hud-gun"),
    name = element(document, "hud-gun-name"),
    rounds = element(document, "hud-gun-rounds"),
    stock = element(document, "hud-gun-stock")
  return {
    draw: (gun: GunViewModel | undefined, onFoot: boolean): void => {
      const shown = gun !== undefined && onFoot
      if (root.hidden === shown) root.hidden = !shown
      if (gun === undefined) return
      set(name, gun.name)
      set(rounds, gun.reloading ? "–" : String(gun.rounds))
      set(stock, String(gun.stock))
      root.classList.toggle("away", !gun.drawn)
      root.classList.toggle("empty", gun.rounds === 0 && !gun.reloading)
    },
  }
}
