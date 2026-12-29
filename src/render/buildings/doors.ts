/**
 * Where a building's door is drawn on its column of openings (`facades.ts`), if the ground outside
 * leaves it room.
 *
 * @module render/buildings/doors
 */
import type { Building } from "../../sim/map/index.ts"
import { terrainY } from "../ground.ts"
import { type Column, rhythmOf } from "./facades.ts"
import { pointOn, type Wall } from "./walls.ts"

/** The least height a door is drawn at, m: where the ground outside climbs nearer the eaves it has none. */
const LEAST = 1.7
/** Wall kept between an opening and the ground, the eaves, the floor over it or a door under it, m. */
export const MARGIN = 0.2
/** How far an opening stands out from its wall, and what covers it (a lit pane, a roller shutter), m. */
export const OUT = { wall: 0.05, over: 0.08 } as const

/** A door as drawn: half its width, m, and the render y of its foot, on the ground outside, and its head. */
interface Door {
  readonly half: number
  readonly ground: number
  readonly head: number
}

/** The door at the foot of `column` of `wall`, `b`'s eaves at render y `eave`; undefined where the column has none or it has no room. */
export const doorOf = (
  b: Building,
  wall: Wall,
  { s, half, door: isDoor }: Column,
  eave: number,
): Door | undefined => {
  const { door } = rhythmOf(b)
  if (!isDoor || door === undefined) return undefined
  const ground = terrainY(...pointOn(wall, s, 1)),
    head = Math.min(ground + door.h, eave - MARGIN)
  return head - ground < LEAST ? undefined : { half: Math.min(half, door.w / 2), ground, head }
}
