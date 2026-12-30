/**
 * The road tunnel the see-through cut opens over: the one the player is in, or the one whose mouth
 * lies a little way ahead of them on their level, as they head into it (`boreAt`, the ground
 * model's). The bore is followed along its own line, both ways from where the player meets it, to
 * its mouths or as far as the cut can reach, so a player heading across it, or round its bend,
 * keeps its walls cut; its floor is read where the cut stands, half the cut's radius past the
 * player or past the mouth ahead along their heading.
 *
 * @module render/bore-ahead
 */
import type { InBore } from "../sim/map/ground-model.ts"
import { boreAt, groundZ } from "../sim/map/ground.ts"

/** The cut looks for a tunnel's mouth up to this many of its radii ahead of the player: 27–43 m, two to three seconds at the speeds of each zoom. */
const LOOK = 4
/** The cut stands this many of its radii past the player, or past the mouth ahead, into the tunnel: the player stays inside it, 0.5 radii (3.4–5.4 m) from its edge at most. */
export const AHEAD = 0.5
/** The bore is followed this many radii past where the cut stands, and behind where it meets the player's way: as far along the ground as the circle reaches at 30° (two radii) and a half more. */
export const REACH = 2.5
/** The march's step along the bore, m. */
const STEP = 0.5
/** The step of the look for a mouth ahead, m. */
const LOOK_STEP = 1

/** A road tunnel under the cut: where the cut stands in it, and its stretch and floor along its line, m along from the player. */
export interface BoreAhead {
  /** How far past the player along their heading the cut stands. */
  readonly ahead: number
  /** The way the bore's line runs where the player meets it (a unit), turned the way they head. */
  readonly ux: number
  readonly uy: number
  /** Where along (ux, uy) the bore starts and ends (its mouths, a step past them at most), from the player; ±Infinity where it runs on past the cut's reach. */
  readonly from: number
  readonly to: number
  /** The plane of its floor where the cut stands: its height level with the player along (ux, uy), m a.s.l., and its grade along (ux, uy). */
  readonly floor: number
  readonly grade: number
}

/** A point of the bore's line the march reached: how far along (ux, uy) from the player, and its floor and grade along (ux, uy) there. */
interface Station {
  readonly along: number
  readonly floor: number
  readonly grade: number
}

/**
 * The road tunnel under the cut for a player at (x, y), their feet at `near` m a.s.l., heading
 * (hx, hy) (a unit, or (0, 0) while it is not known), under a cut `radius` m across on screen: the
 * bore they are in, or whose mouth lies within LOOK radii ahead on the ground they would go on
 * (`groundZ`, each step on the level of the last), as an approach climbs to a mouth 3–4 m over the
 * ground 20–30 m out of it (the SR445's east one by Groppoli); undefined out of every one. Its line is followed step by step from the nearest point to where the player meets
 * it, each step on the level of the last and along the way the line runs there, so a graded bore
 * is followed past ONE_LEVEL of the player's feet and a bent one round its bend.
 */
export const boreAhead = (
  x: number,
  y: number,
  near: number,
  hx: number,
  hy: number,
  radius: number,
): BoreAhead | undefined => {
  // The way in: the first point in a bore on the ground the player goes on, here or ahead.
  const known = hx !== 0 || hy !== 0,
    look = known ? LOOK * radius : 0
  let mouth = 0,
    level = near,
    met = boreAt(x, y, level)
  while (met === undefined && mouth + LOOK_STEP <= look) {
    mouth += LOOK_STEP
    level = groundZ(x + hx * mouth, y + hy * mouth, level)
    met = boreAt(x + hx * mouth, y + hy * mouth, level)
  }
  if (met === undefined) return undefined
  const first = met,
    turn = (b: InBore) => (b.ux * hx + b.uy * hy < 0 ? -1 : 1),
    ux = turn(first) * first.ux,
    uy = turn(first) * first.uy,
    alongOf = (px: number, py: number) => ux * (px - x) + uy * (py - y),
    stations: Station[] = [
      { along: alongOf(first.x, first.y), floor: first.floor, grade: turn(first) * first.grade },
    ]
  // Along its line from there, `way` 1 ahead or −1 behind, at most `most` m: where it leaves the bore, along (ux, uy).
  const follow = (way: 1 | -1, most: number): number => {
    let [px, py, wx, wy, on] = [first.x, first.y, way * ux, way * uy, first.floor]
    for (let s = STEP; s <= most; s += STEP) {
      const qx = px + wx * STEP,
        qy = py + wy * STEP,
        next = boreAt(qx, qy, on)
      if (next === undefined) return alongOf(qx, qy)
      // On the way the line runs there, the way it ran, brought back onto it only sideways: just
      // past a joint the last segment's round end still holds the step, its nearest point the joint.
      const k = next.ux * wx + next.uy * wy < 0 ? -1 : 1,
        off = (qy - next.y) * next.ux - (qx - next.x) * next.uy
      ;[px, py, wx, wy, on] = [
        qx + off * next.uy,
        qy - off * next.ux,
        k * next.ux,
        k * next.uy,
        next.floor,
      ]
      stations.push({ along: alongOf(px, py), floor: on, grade: turn(next) * next.grade })
    }
    return way * Number.POSITIVE_INFINITY
  }
  const to = follow(1, (AHEAD + REACH) * radius),
    from = follow(-1, REACH * radius),
    cos = ux * hx + uy * hy
  // Where the cut stands: AHEAD radii past the mouth along the heading, short of the far mouth; on the player while they have none.
  const ahead = known ? Math.min(mouth + AHEAD * radius, to / Math.max(cos, 1e-6)) : 0,
    stand = ahead * cos
  let at = stations[0]!
  for (const s of stations) if (Math.abs(s.along - stand) < Math.abs(at.along - stand)) at = s
  return { ahead, ux, uy, from, to, floor: at.floor - at.grade * at.along, grade: at.grade }
}
