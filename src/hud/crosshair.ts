/**
 * The crosshair over the picture (markup in index.html, look in hud.css): a dot with the ring of the
 * gun's spread round it, red while a person stands in it, and a cross for a moment on a hit. It lies
 * under the pointer itself, so it never trails it, and else where the simulation has the gun point.
 *
 * @module hud/crosshair
 */
import type { Vec2 } from "@typeonce/ritmo-math"

import type { GunViewModel } from "../sim/index.ts"
import { type DrawnPlayer, type Picture, pxOf } from "./aim.ts"
import { element } from "./title.ts"

/** The ring's radius with no spread, CSS px: it clears the dot, and near the player, where a spread is a few pixels, it still widens with every cause. */
const LEAST = 6
/** How high over a person's feet the crosshair stands on them, m. */
const CHEST = 1

/** The player as the simulation has them, whose aim it is. */
interface Aimed {
  readonly pose: Vec2.Vec2
  readonly aim: NonNullable<GunViewModel["aim"]>
}

/**
 * Where the crosshair lies on `picture`, and its ring's radius, CSS px: under the `pointer` while it points within the gun's range,
 * else where the gun points, moved with the player as drawn between two steps.
 */
export const crosshairOn = (
  picture: Picture,
  { pose, aim }: Aimed,
  player: DrawnPlayer,
  pointer: Vec2.Vec2 | undefined,
): { readonly at: Vec2.Vec2; readonly ring: number } => ({
  at:
    pointer !== undefined && !aim.far
      ? pointer
      : pxOf(
          picture,
          { x: aim.x - pose.x + player.x, y: aim.y - pose.y + player.y },
          aim.ground + (aim.person ? CHEST : 0),
        ),
  ring: Math.hypot(LEAST, aim.radius / picture.metresPerPx),
})

/** Binds the crosshair to its markup: `draw` once per frame, with nothing while it does not show. */
export const makeCrosshair = (document: Document) => {
  const root = element(document, "hud-crosshair"),
    ring = root.querySelector<HTMLElement>(".ring")!
  let size = ""
  return {
    draw: (
      shown:
        | (ReturnType<typeof crosshairOn> & { readonly person: boolean; readonly hit: boolean })
        | undefined,
    ): void => {
      if (root.hidden !== (shown === undefined)) root.hidden = shown === undefined
      if (shown === undefined) return
      root.style.transform = `translate(${shown.at.x}px, ${shown.at.y}px)`
      const wide = `${(2 * shown.ring).toFixed(1)}px`
      if (wide !== size) ring.style.width = ring.style.height = size = wide
      root.classList.toggle("person", shown.person)
      root.classList.toggle("hit", shown.hit)
    },
  }
}
