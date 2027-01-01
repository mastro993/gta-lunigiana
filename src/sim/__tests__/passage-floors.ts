/**
 * The check the passage-floor tests run on the building passages of a built map, with the map loaded: someone walking off a
 * passage's floor, sideways or out of its ends, never falls more than a level in one step (`passageFalls`). A passage's floor holds
 * its road's level out to its walkers' reach (`footReach`), past its house too, where nothing stands over it: in Gragnola the
 * floor of 700763260 stood 5 m over the stream's bank beside Via Borgo Lucido's bridge, and a walker fleeing along it stepped off
 * its side. It walks the game's own lookups: `walkBy` with the walls the body meets on its level, and `settleFooting` as
 * `FindFooting` settles a body.
 *
 * @module sim/__tests__/passage-floors
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { LEVEL_STEP } from "../../tools/wall-pieces.ts"
import { standClear, walkBy } from "../body.ts"
import { segDist2 } from "../collide.ts"
import { settleFooting } from "../footing.ts"
import { roadLevel } from "../map/ground.ts"
import type { Road } from "../map/index.ts"
import { footReach, ON_DECK, ONE_LEVEL } from "../map/kinds.ts"
import { PERSON_RADIUS } from "../tuning.ts"

/** How far apart along a passage's segments the walks sideways start, m. */
const ALONG = 1
/** The headings out of each end of a passage, rad off its way out: straight on and fanned to square either side. */
const FAN = [-90, -60, -30, 0, 30, 60, 90].map((deg) => (deg * Math.PI) / 180)
/** How far past the floor's reach each walk heads, m. */
const PAST = 1.5
/** A walker's step, m: about what `FindFooting` sees it move in one step at a walk. */
const STEP = 0.05
/**
 * The most a step off a floor may fall, m: a level and the levels' rounding, the walls' own rule (passage-edges.ts). Nearer a
 * level, a wall at the floor's level (to 0.1 m, sloping LEVEL_STEP along its piece) could stop whoever is on the ground under it.
 */
const FALL = ONE_LEVEL + LEVEL_STEP

/** How far (x, y) lies from the line `pts`, m. */
const offLine = (pts: ReadonlyArray<number>, x: number, y: number): number => {
  let best = Infinity
  for (let k = 0; k + 3 < pts.length; k += 2)
    best = Math.min(best, segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2)
  return Math.sqrt(best)
}

/**
 * Each building passage of `roads` (with their indexes into the map's roads) off whose floor a walker falls more than FALL in one
 * step: from its line, standing on its floor clear of the walls, square to each segment either side every ALONG m and out of each
 * end on FAN's headings, toward PAST m past the floor's reach, from a step that starts on the floor (within its reach, within
 * ON_DECK of its level). One line per passage, its deepest fall.
 */
export const passageFalls = (
  roads: ReadonlyArray<Road & { readonly index: number }>,
): Array<string> =>
  roads.flatMap((r) => {
    if (r.tunnel !== true || r.passage !== true) return []
    const reach = footReach(r.cls, r.w, r.verge),
      { pts } = r
    let deepest = FALL,
      line: string | undefined
    const walk = (from: Vec2.Vec2, way: Vec2.Vec2) => {
      let here = from,
        z = roadLevel(r.index, from.x, from.y)
      if (z === undefined || !standClear(here, z)) return
      const goal = Vec2.add(from, Vec2.scale(way, reach + PAST))
      for (let q = 0; q < (2 * (reach + PAST)) / STEP && Vec2.distance(here, goal) > STEP; q++) {
        const step = Vec2.scale(Vec2.subtract(goal, here), STEP / Vec2.distance(here, goal)),
          there = walkBy(here, step, PERSON_RADIUS, z).position
        if (Vec2.distance(there, here) < STEP / 25) return
        const next = settleFooting(there.x, there.y, z),
          floor = roadLevel(r.index, here.x, here.y)
        if (
          z - next > deepest &&
          floor !== undefined &&
          Math.abs(z - floor) < ON_DECK &&
          offLine(pts, here.x, here.y) <= reach
        ) {
          deepest = z - next
          line = `passage ${r.id}: a walker from (${from.x.toFixed(1)}, ${from.y.toFixed(1)}) falls ${deepest.toFixed(2)} m off its floor at (${here.x.toFixed(1)}, ${here.y.toFixed(1)})`
        }
        z = next
        here = there
      }
    }
    const n = pts.length / 2
    for (let k = 0; k + 1 < n; k++) {
      const a = { x: pts[2 * k]!, y: pts[2 * k + 1]! },
        d = Vec2.subtract({ x: pts[2 * k + 2]!, y: pts[2 * k + 3]! }, a),
        len = Vec2.length(d)
      if (len === 0) continue
      const u = Vec2.scale(d, 1 / len)
      for (let s = ALONG / 2; s < len; s += ALONG)
        for (const side of [1, -1])
          walk(Vec2.add(a, Vec2.scale(u, s)), { x: -u.y * side, y: u.x * side })
    }
    for (const [k, j] of [
      [0, 1],
      [n - 1, n - 2],
    ] as const) {
      const tip = { x: pts[2 * k]!, y: pts[2 * k + 1]! },
        out = Vec2.normalizeOr(
          Vec2.subtract(tip, { x: pts[2 * j]!, y: pts[2 * j + 1]! }),
          Vec2.zero,
        )
      for (const turn of FAN) {
        const c = Ops.cos(turn),
          s = Ops.sin(turn)
        walk(tip, { x: out.x * c - out.y * s, y: out.x * s + out.y * c })
      }
    }
    return line === undefined ? [] : [line]
  })
