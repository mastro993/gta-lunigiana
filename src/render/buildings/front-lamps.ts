/**
 * The wall lanterns on a church's front. The map build hangs a lantern on the surveyed wall
 * (`render/sky/lamps`), reading no recipe, and the front stands ahead of that wall, so it would hold
 * the lantern's bracket, and where the wall is skewed or set back the lantern too: one there is drawn
 * hanging from the front's own face.
 *
 * @module render/buildings/front-lamps
 */
import type { Building } from "../../sim/map/index.ts"
import { placeAt, residentTile, tilesOver } from "../../sim/map/tiles.ts"
import { boxOver, type Piece } from "../geometry.ts"
import { lampPiece, type StreetLamp } from "../sky/lamps.ts"
import { churchFrontOf, THICK } from "./church-front.ts"
import { lookOf } from "./recipes.ts"

/** How far a lantern's middle hangs from what holds it, m (`ARM` in `render/sky/lamps`). */
const ARM = 0.6
/** A lantern on a church's wall hangs this near the church's outline and its front's line, m. */
const REACH = 1

/** The churches and chapels whose outline's box `lamp` hangs within REACH of; an annex has no front. */
const churchesBy = ({ x, y }: StreetLamp): Array<Building> =>
  placeAt(x, y).vectors.buildings.items.filter((b) => {
    if ((b.type !== "church" && b.type !== "chapel") || b.annexOf !== undefined) return false
    const [x0, y0, x1, y1] = boxOver(b.outer)
    return x > x0 - REACH && x < x1 + REACH && y > y0 - REACH && y < y1 + REACH
  })

/** `lamp`, or where a church's front stands over its wall, moved straight out to hang from its face. */
export const clearOfFronts = (lamp: StreetLamp): StreetLamp => {
  if (lamp.kind !== "wall") return lamp
  for (const b of churchesBy(lamp)) {
    const look = lookOf(b),
      front = churchFrontOf(b, look, look.details.rose ?? 0)
    if (front === undefined) continue
    const { wall, span } = front,
      dx = lamp.x - wall.ax,
      dy = lamp.y - wall.ay,
      s = dx * wall.dx + dy * wall.dy,
      out = dx * wall.dy - dy * wall.dx,
      // How squarely it hangs on the front: one on a side wall stays.
      facing = lamp.nx * wall.dy - lamp.ny * wall.dx
    if (facing < Math.SQRT1_2 || s < span[0] || s > span[1]) continue
    if (out < -REACH || out > THICK + ARM) continue
    const by = (THICK + ARM - out) / facing
    return { ...lamp, x: lamp.x + lamp.nx * by, y: lamp.y + lamp.ny * by }
  }
  return lamp
}

/** The lamps `hungLamp` has worked out. */
const hung = new WeakMap<StreetLamp, StreetLamp>()
/** How far round a lamp the churches it may hang on reach, m. */
const CHURCH = 100

/** Where `lamp` is drawn hanging (`clearOfFronts`), for the light under it: kept once worked out, and its place in the map while a tile round it is not in memory. */
export const hungLamp = (lamp: StreetLamp): StreetLamp => {
  const known = hung.get(lamp)
  if (known !== undefined) return known
  const { x, y } = lamp
  if (
    tilesOver(x - CHURCH, y - CHURCH, x + CHURCH, y + CHURCH).some(
      (key) => residentTile(key) === undefined,
    )
  )
    return lamp
  const clear = clearOfFronts(lamp)
  hung.set(lamp, clear)
  return clear
}

/** The street lamp `lamp` as a piece, clear of the churches' fronts, in the chunk the map holds it in. */
export const streetLampPiece = (lamp: StreetLamp): Piece => ({
  pts: [lamp.x, lamp.y],
  // Where it hangs by a church its front is worked out, which reads the ground round the whole outline.
  get reads() {
    return boxOver([lamp.x, lamp.y, ...churchesBy(lamp).flatMap(({ outer }) => outer)])
  },
  draw: (at) => lampPiece(clearOfFronts(lamp)).draw(() => at(lamp.x, lamp.y), 0, 0),
})
