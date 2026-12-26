// The walls that close a path's or steps' bridge where it ends indoors in the air: at a lift whose
// shaft, which the map does not draw, stands under it (indoor-ends.ts). No way goes on there on the
// bridge's level, unless another bridge does, so its end is a drop straight ahead, where every other deck's end meets the ground
// or the next deck. Each wall is at its deck's level, so whoever is under it never meets it.
import { footReach, isDrivable, ONE_LEVEL } from "../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import type { RoadF } from "./features.ts"
import { r1, type V } from "./geometry.ts"
import { isIndoor } from "./indoor-ends.ts"
import { pushLevelled } from "./wall-pieces.ts"
import type { Levelled } from "./walls.ts"

/** How far back along the deck a wall runs either side of its end, m, at most half the deck: whoever presses on into it stays in it, and never slides off its side. */
const BACK = 2

/**
 * The walls round the indoor ends of the bridges of `roads` that no car drives, each end ONE_LEVEL or
 * more over the `terrain`: across it, a body's radius past its last point so a walker reaches that,
 * as wide as walkers are on the deck, and BACK m back along both its sides. None where another of
 * those bridges meets it there: the deck goes on. `level` is a road's surface by its index
 * (`parapets`).
 */
export const liftEnds = (
  roads: ReadonlyArray<RoadF>,
  level: (road: number, x: number, y: number) => number,
  terrain: (x: number, y: number) => number,
): Levelled => {
  const walls: Array<number> = [],
    levels: Array<number> = []
  const isDeck = (r: RoadF) => r.bridge === true && !isDrivable(r.cls)
  /** How many of those bridges pass each indoor node. */
  const decks = new Map<string, number>()
  for (const r of roads)
    if (isDeck(r))
      for (const id of new Set(r.pts.map((v) => v.id)))
        if (id !== undefined && isIndoor(id)) decks.set(id, (decks.get(id) ?? 0) + 1)
  roads.forEach((r, i) => {
    if (!isDeck(r)) return
    const close = (end: V, before: V) => {
      if (end.id === undefined || decks.get(end.id) !== 1) return
      if (level(i, end.x, end.y) - terrain(end.x, end.y) < ONE_LEVEL) return
      const len = Math.hypot(end.x - before.x, end.y - before.y) || 1,
        ux = (end.x - before.x) / len,
        uy = (end.y - before.y) / len,
        side = footReach(r.cls, r.w),
        back = Math.min(BACK, len / 2)
      /** The point `along` m past the end and `off` m left of the deck's line. */
      const at = (along: number, off: number) => [
        r1(end.x + ux * along - uy * off),
        r1(end.y + uy * along + ux * off),
      ]
      const pts = [
        ...at(-back, side),
        ...at(PERSON_RADIUS, side),
        ...at(PERSON_RADIUS, -side),
        ...at(-back, -side),
      ]
      pushLevelled(walls, levels, [{ pts }], (x, y) => level(i, x, y))
    }
    close(r.pts[0]!, r.pts[1]!)
    close(r.pts.at(-1)!, r.pts.at(-2)!)
  })
  return { walls, levels }
}
