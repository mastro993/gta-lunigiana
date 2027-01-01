/**
 * The way a walker takes ahead along its line (`walkPoint`): clear of the walls it meets, and round the end of a bridge's railing.
 *
 * @module way-ahead
 */
import { Vec2 } from "@typeonce/ritmo-math"

import { clearOf, crossesAny, wallsAlong } from "./body.ts"
import type { Breach } from "./breaches.ts"
import { segmentDistance } from "./collide.ts"
import { settleFooting } from "./footing.ts"
import type { Segment } from "./map/index.ts"
import { WALL } from "./map/wall-list.ts"
import { atBridge, type Lane, railingsOf, roadOf, roadSide, walkPoint } from "./route.ts"
import type { RouteValue } from "./schema.ts"
import { PERSON_RADIUS } from "./tuning.ts"

/** Walkers aim this far ahead along their line, m. */
const LOOK = 1.5

/** How far down `lane` someone `along` m down it aims: LOOK m on, kept within the lane and short of `most` m along it. */
export const aimFrom = (lane: Lane, along: number, most = lane.length): number =>
  Math.max(0, Math.min(lane.length, most, along + LOOK))

/** How much of its verge's distance off the middle a walker keeps, tried in turn: the most that leaves the way ahead clear. */
const VERGE_SHARES = [1, 0.5, 0] as const
/** A walker's way is tried every this far for the walls beside it, m: under its own radius, so no wall falls between two tries. */
const WAY_STEP = 0.25
/** How far short of a bridge someone goes back at most to get round its railing's end, m. */
const ROUND = 2
/** A walker sliding along a wall stands this much nearer it than its radius at most, m. */
const TOUCHING = 0.05

/** How near the line of a bridge's railing a walker's way goes, m: clear of the railing as drawn (0.35 m thick), and something to spare for a corner cut. */
const RAIL_GAP = 0.25

/**
 * The railings within `reach` m of (x, y) on the level of someone standing at `z` (m a.s.l.): the parapets, which the map holds as
 * walls for the cars alone, each at its deck's level, open where a road joins on the deck. They stop nobody on foot, who may climb
 * one, but nobody walks through one by choice.
 */
export const railingsNear = (
  at: Vec2.Vec2,
  reach: number,
  z: number | undefined,
): ReadonlyArray<Segment> =>
  railingsOf(
    wallsAlong("drive", at.x, at.y, 0, 0, reach, z).filter(
      ({ level, flags }) => level !== undefined && (flags & WALL.walk) === 0,
    ),
    at,
    reach,
  )

/** Whether a person walks straight from `from` toward `to` between `walls`, `radius` m clear of them (less `slack`), LOOK m on or to `to` when nearer. */
const fits = (
  walls: ReadonlyArray<Segment>,
  from: Vec2.Vec2,
  to: Vec2.Vec2,
  radius = PERSON_RADIUS,
  slack = TOUCHING,
): boolean => {
  const way = Vec2.distance(from, to),
    steps = Math.ceil(Math.min(way, LOOK) / WAY_STEP)
  for (let k = 1; k <= steps; k++) {
    const p = Vec2.lerp(from, to, Math.min(1, (k * WAY_STEP) / way))
    if (!clearOf(walls, p.x, p.y, radius, slack)) return false
  }
  return true
}

/** A walker takes no step down of more than this by choice, m: off the edge of a road on an embankment or a wall. */
const DROP = 0.5

/** Whether someone at `from`, standing at `z` (m a.s.l.), walks straight toward `to` with no step down of more than `DROP`, LOOK m on or to `to` when nearer. */
const keepsFooting = (from: Vec2.Vec2, to: Vec2.Vec2, z: number): boolean => {
  const way = Vec2.distance(from, to),
    steps = Math.ceil(Math.min(way, LOOK) / WAY_STEP)
  let was = z
  for (let k = 1; k <= steps; k++) {
    const p = Vec2.lerp(from, to, Math.min(1, (k * WAY_STEP) / way)),
      now = settleFooting(p.x, p.y, was)
    if (was - now > DROP) return false
    was = now
  }
  return true
}

/**
 * The point a walker at `at` makes for along `route` (its lane `lane`) from `along`, standing at `z` (m a.s.l.): LOOK m on along
 * its line (`walkPoint`); where a house stands on the verge there (an alley's verge is the inside of its houses) or juts into the
 * way to it, as near the verge as the way is clear; where the way drops away under it at a bridge's end (off the edge of a
 * road on an embankment), just inside the road's edge, if that way holds; where no such way is, the spot beside the walker, nearer the middle, from which
 * the way on is; and beside a bridge's railing, whose other side its line runs on, the way back round the railing's end.
 * `undefined` where the walls leave none of them.
 */
export const clearAhead = (
  route: RouteValue,
  lane: Lane,
  along: number,
  at: Vec2.Vec2,
  z: number,
  breaches: ReadonlyArray<Breach>,
): Vec2.Vec2 | undefined => {
  // All the walls a try can meet: the spot beside the walker is a road's width off at most, the way on from it LOOK m.
  const reach = 2 * Math.abs(route.side) + LOOK + PERSON_RADIUS
  const walls = wallsAlong("walk", at.x, at.y, 0, 0, reach, z, breaches),
    railings = railingsNear(at, reach, z)
  // Someone already nearer a railing than that (shoved, or its line drawn in beside one) may walk on as near it, but no nearer.
  const gap = railings.reduce((d, s) => Math.min(d, segmentDistance(s, at.x, at.y)), RAIL_GAP)
  const clear = (from: Vec2.Vec2, to: Vec2.Vec2) =>
    fits(walls, from, to) && fits(railings, from, to, gap, 1e-3)
  const on = aimFrom(lane, along),
    ways = VERGE_SHARES.map((share) => ({ ...route, side: route.side * share }))
  for (const way of ways) {
    const ahead = walkPoint(way, lane, on)
    if (!clear(at, ahead)) continue
    if (keepsFooting(at, ahead, z) || !atBridge(way, along)) return ahead
    const side = Math.sign(way.side) * Math.min(Math.abs(way.side), roadSide(roadOf(way.edge))),
      onRoad = walkPoint({ ...way, side }, lane, on)
    return clear(at, onRoad) && keepsFooting(at, onRoad, z) ? onRoad : ahead
  }
  for (const way of ways) {
    const beside = walkPoint(way, lane, along)
    if (clear(at, beside) && clear(beside, walkPoint(way, lane, on))) return beside
  }
  if (railings.length > 0)
    for (let back = along - 1; back > -ROUND; back--) {
      const end = walkPoint(route, lane, back)
      if (clear(at, end) && !crossesAny(railings, at, end)) return end
    }
  return undefined
}
