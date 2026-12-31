/**
 * The check the rail-deck tests run on the rail bridges of a built map, with the map loaded: someone walking the track onto a rail
 * deck from short of one of its outer ends is stopped there, or stays on the deck's level over it (`railDeckFalls`). No rail deck
 * is ground (src/sim/map/ground-model.ts): over one the game's ground is the ground under it, so a walker who passed its end
 * stepped down onto that. It walks the game's own lookups: `walkBy` with the walls the body meets on its level, and
 * `settleFooting` as `FindFooting` settles a body.
 *
 * @module sim/__tests__/rail-decks
 */
import { Vec2 } from "@typeonce/ritmo-math"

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
/** How far off the track's line each walk runs, m: on it, and over the rail bed either side of it. */
const ACROSS = [0, 1.2, -1.2]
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
 * Each rail deck end of `rails` (the map's rail, `MAP.rail` or a joined map's) where a walker walking the track onto the deck sinks
 * more than ON_DECK under its top while over it: from WALK.from m short of each outer end (one no other piece on its level joins,
 * `jointsOf`), on the track's line and ACROSS it, standing on the ground there within ON_DECK of the end's top (on the track's level),
 * toward WALK.to m in along the end's first segment, until they step down off that level short of the deck (where the ground falls
 * before its end, they walk down it, not off the deck). One line per end, its deepest. With `keep`, only at the pieces it keeps.
 */
export const railDeckFalls = (
  rails: ReadonlyArray<Rail>,
  keep: (rail: Rail) => boolean = () => true,
): Array<string> => {
  const bridges = rails.filter((r) => r.bridge === true),
    slabs = bridges.map(railSlab),
    joints = jointsOf(slabs)
  // The decks: the pieces joined at their ends, each under its first piece's index.
  const deckOf = slabs.map((_, i) => i)
  const root = (i: number): number => (deckOf[i] === i ? i : (deckOf[i] = root(deckOf[i]!)))
  joints.forEach(([first, last], i) => {
    for (const j of [...first, ...last]) deckOf[root(j)] = root(i)
  })
  const pieces = new Map<number, Array<Slab>>()
  slabs.forEach((slab, i) => pieces.set(root(i), [...(pieces.get(root(i)) ?? []), slab]))
  return bridges.flatMap((rail, i) => {
    if (!keep(rail)) return []
    const slab = slabs[i]!,
      deck = pieces.get(root(i))!
    return [0, slab.z.length - 1].flatMap((k, end) => {
      if (joints[i]![end]!.length > 0) return []
      const tip = { x: slab.pts[2 * k]!, y: slab.pts[2 * k + 1]! },
        next = end === 0 ? 1 : -1,
        way = Vec2.normalizeOr(
          Vec2.subtract({ x: slab.pts[2 * (k + next)]!, y: slab.pts[2 * (k + next) + 1]! }, tip),
          Vec2.zero,
        ),
        top = slab.z[k]! + slab.lift
      /** The point `along` m in from the end along its first segment and `left` m to its left. */
      const at = (along: number, left: number): Vec2.Vec2 => ({
        x: tip.x + way.x * along - way.y * left,
        y: tip.y + way.y * along + way.x * left,
      })
      let deepest = ON_DECK,
        line: string | undefined
      for (const left of ACROSS) {
        let here = at(-WALK.from, left),
          z = atGrade(here.x, here.y)
        if (Math.abs(z - top) > ON_DECK || !standClear(here, z)) continue
        const goal = at(WALK.to, left)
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
          const over = topOver(deck, here.x, here.y)
          // Down off the track's level short of the deck, where the ground falls before its end: walking the ground, not the deck.
          if (over === undefined && top - z > ON_DECK) break
          if (over !== undefined && over - z > deepest) {
            deepest = over - z
            line = `rail bridge ${rail.id}: its ${end === 0 ? "first" : "last"} end, at (${tip.x.toFixed(1)}, ${tip.y.toFixed(1)}), a walker ${left} m off the track sinks ${deepest.toFixed(2)} m under its top at (${here.x.toFixed(1)}, ${here.y.toFixed(1)})`
          }
        }
      }
      return line === undefined ? [] : [line]
    })
  })
}
