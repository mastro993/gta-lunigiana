/**
 * The check the rail-deck tests run on the rail bridges of a built map, with the map loaded: someone on the track's level short of
 * one of a rail deck's outer ends, heading onto the deck straight, at an angle or round its end's tips, is stopped by its walls, or
 * stays on the deck's level over it (`railDeckFalls`). No rail deck is ground (src/sim/map/ground-model.ts): over one the game's
 * ground is the ground under it, so a walker who passed its end, or came in from beside it, stepped down onto that. It walks the
 * game's own lookups: `walkBy` with the walls the body meets on its level, and `settleFooting` as `FindFooting` settles a body.
 *
 * @module sim/__tests__/rail-decks
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { jointsOf, railSlab, type Slab } from "../../tools/deck-ground.ts"
import { standClear, walkBy } from "../body.ts"
import { segDist2 } from "../collide.ts"
import { settleFooting } from "../footing.ts"
import { atGrade } from "../map/ground.ts"
import type { Rail } from "../map/index.ts"
import { ON_DECK } from "../map/kinds.ts"
import { PERSON_RADIUS } from "../tuning.ts"

/** How far short of a deck's end each walk starts, and how far past it, along the track, it heads, m. */
const WALK = { from: 3, to: 12 }
/** How far off the track's line each walk starts, m: on it, and over the rail bed either side of it. */
const ACROSS = [0, 1.2, -1.2]
/** The headings each walk holds, rad off the way in along the end's first segment: straight in, and every 5° out to 45° either side. */
const HEADINGS = Array.from({ length: 19 }, (_, k) => ((k - 9) * 5 * Math.PI) / 180)
/**
 * A walk round one of an end's tips: from the track's line WALK.from m short of the end to `past` m in past the end, `off` m off the
 * line, outside the end's wall; back onto the line `back` m in; then on along it to WALK.to m in, m.
 */
const ROUND = { past: 0.8, off: 2.9, back: 3 }
/** How far round an end the rail decks are read, m: a walk ends within WALK.from + WALK.to of its start. */
const NEAR = WALK.from + WALK.to + 5
/** A walker's step, m: about what `FindFooting` sees it move in one step at a walk. */
const STEP = 0.05

/** The top of the slab of the piece nearest (x, y) among `pieces`, where (x, y) lies over it, abeam of its line; else undefined. */
const topOver = (pieces: ReadonlyArray<Slab>, x: number, y: number): number | undefined => {
  let best = Infinity,
    top: number | undefined
  for (const { pts, z, half, lift } of pieces)
    for (let k = 0; k + 1 < z.length; k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        bx = pts[2 * k + 2]!,
        by = pts[2 * k + 3]!,
        { d2, t } = segDist2(x, y, ax, ay, bx, by)
      if (d2 >= best) continue
      best = d2
      const l2 = (bx - ax) ** 2 + (by - ay) ** 2,
        u = l2 > 0 ? ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / l2 : 0,
        abeam = (k > 0 || u >= 0) && (k + 2 < z.length || u <= 1)
      top = abeam && d2 <= half * half ? z[k]! + (z[k + 1]! - z[k]!) * t + lift : undefined
    }
  return top
}

/**
 * Each rail deck end of `rails` (the map's rail, `MAP.rail` or a joined map's) where a walker on the track's level sinks more than
 * ON_DECK under the top of a rail deck while over it: from WALK.from m short of each outer end (one no other piece on its level joins,
 * `jointsOf`), on the track's line and ACROSS it, standing on the ground there within ON_DECK of the end's top, holding each of
 * HEADINGS for WALK.from + WALK.to m, and from the line round each of the end's tips (ROUND), sliding along the walls as in the game,
 * until they step down off that level short of a deck (where the ground falls before its end or beside it, they walk down it, not off
 * the deck). One line per end, its deepest. With `keep`, only at the pieces it keeps.
 */
export const railDeckFalls = (
  rails: ReadonlyArray<Rail>,
  keep: (rail: Rail) => boolean = () => true,
): Array<string> => {
  const bridges = rails.filter((r) => r.bridge === true),
    slabs = bridges.map(railSlab),
    joints = jointsOf(slabs)
  return bridges.flatMap((rail, i) => {
    if (!keep(rail)) return []
    const slab = slabs[i]!
    return [0, slab.z.length - 1].flatMap((k, end) => {
      if (joints[i]![end]!.length > 0) return []
      const tip = { x: slab.pts[2 * k]!, y: slab.pts[2 * k + 1]! },
        next = end === 0 ? 1 : -1,
        way = Vec2.normalizeOr(
          Vec2.subtract({ x: slab.pts[2 * (k + next)]!, y: slab.pts[2 * (k + next) + 1]! }, tip),
          Vec2.zero,
        ),
        top = slab.z[k]! + slab.lift,
        // The rail decks a walk from this end can reach.
        near = slabs.filter(({ pts }) => {
          for (let m = 0; m + 1 < pts.length; m += 2)
            if (Math.abs(pts[m]! - tip.x) < NEAR && Math.abs(pts[m + 1]! - tip.y) < NEAR)
              return true
          for (let m = 0; m + 3 < pts.length; m += 2)
            if (
              segDist2(tip.x, tip.y, pts[m]!, pts[m + 1]!, pts[m + 2]!, pts[m + 3]!).d2 <
              NEAR * NEAR
            )
              return true
          return false
        })
      /** The point `along` m in from the end along its first segment and `left` m to its left. */
      const at = (along: number, left: number): Vec2.Vec2 => ({
        x: tip.x + way.x * along - way.y * left,
        y: tip.y + way.y * along + way.x * left,
      })
      let deepest = ON_DECK,
        line: string | undefined
      /** Walks `path` (`how`), from its first point on to each next one in turn, the next once it reaches one or a wall stops it. */
      const walk = (path: ReadonlyArray<Vec2.Vec2>, how: string) => {
        let here = path[0]!,
          z = atGrade(here.x, here.y)
        if (Math.abs(z - top) > ON_DECK || !standClear(here, z)) return
        for (const goal of path.slice(1))
          for (
            let q = 0;
            q < (2 * (WALK.from + WALK.to)) / STEP && Vec2.distance(here, goal) > STEP;
            q++
          ) {
            const step = Vec2.scale(Vec2.subtract(goal, here), STEP / Vec2.distance(here, goal)),
              there = walkBy(here, step, PERSON_RADIUS, z).position
            if (Vec2.distance(there, here) < STEP / 25) break
            z = settleFooting(there.x, there.y, z)
            here = there
            const over = topOver(near, here.x, here.y)
            // Down off the track's level short of a deck, where the ground falls before its end or beside it: walking the
            // ground, not a deck.
            if (over === undefined && top - z > ON_DECK) return
            if (over !== undefined && over - z > deepest) {
              deepest = over - z
              line = `rail bridge ${rail.id}: its ${end === 0 ? "first" : "last"} end, at (${tip.x.toFixed(1)}, ${tip.y.toFixed(1)}), a walker ${how} sinks ${deepest.toFixed(2)} m under a deck's top at (${here.x.toFixed(1)}, ${here.y.toFixed(1)})`
            }
          }
      }
      for (const left of ACROSS)
        for (const turn of HEADINGS) {
          const start = at(-WALK.from, left),
            c = Ops.cos(turn),
            s = Ops.sin(turn),
            reach = WALK.from + WALK.to
          walk(
            [
              start,
              {
                x: start.x + (way.x * c - way.y * s) * reach,
                y: start.y + (way.x * s + way.y * c) * reach,
              },
            ],
            `${left} m off the track heading ${Math.round((turn * 180) / Math.PI)}° to its left`,
          )
        }
      for (const side of [1, -1])
        walk(
          [at(-WALK.from, 0), at(ROUND.past, side * ROUND.off), at(ROUND.back, 0), at(WALK.to, 0)],
          `round its ${side === 1 ? "left" : "right"} tip`,
        )
      return line === undefined ? [] : [line]
    })
  })
}
