/**
 * How far down its lane a traffic driver can aim: as far as its vehicle goes straight there without
 * meeting a wall or dropping a wheel off the road's edge. Aiming at a point past a bend cut the corner, into the house or the
 * parapet on its inside, or over the bank there.
 *
 * @module systems/aim
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { crossesAny, wallsAlong } from "../body.ts"
import { segmentDistance } from "../collide.ts"
import { groundZ } from "../map/ground.ts"

/** A driver aims at least this far ahead down its lane, m, whatever stands in the way: nearer, the wheel swings from side to side. */
export const NEAREST = 3
/** How much nearer a driver tries next where a wall or a drop is in the way, m. */
const NEARER = 0.5
/**
 * The room a driver leaves between its body and a wall or a drop it passes, m. TUNED: at 0.15 the body, turning in behind its aim,
 * still met the corners, and with none to a drop a car's inside rear wheel, tracking inside its middle, went over it at (−575, 752).
 */
const ROOM = 0.3
/**
 * How far off a driver's straight way its lane may run and still be driven with no turning in, m: a bend, a sidestep or a car not
 * yet back on its lane needs ROOM. TUNED: at 0.3 a van past a sidestep still met the house at (−19601, 22597) at 5 m/s, 2 at 0.2.
 */
const BOW = 0.2
/** How much nearer a wall than its lane passes a driver may aim, m, as a car sways on it. */
const SWAY = 0.1
/**
 * The most the ground under one side of a body may stand over the other's on a driver's way, m: past it, a wheel off the road's
 * edge or up a bank rolls the vehicle over. TUNED: at 0.35 drivers aimed short of steps they take, and more cars overturned.
 */
const DROP = 0.5
/** How finely a lane is walked for its bow and the room it leaves, and a way for its drops, m. */
const LANE_STEP = 1

/** Whether a body `half` m to either side of the straight way `from` -> `to`, starting on ground at `ground` (m a.s.l.), comes to a DROP. */
const drops = (from: Vec2.Vec2, to: Vec2.Vec2, ground: number, half: number): boolean => {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    length = Ops.hypot(dx, dy),
    steps = Math.ceil(length / LANE_STEP),
    px = (-dy / length) * half,
    py = (dx / length) * half
  let level = ground
  for (let k = 0; k <= steps; k++) {
    const x = from.x + (dx * k) / steps,
      y = from.y + (dy * k) / steps
    level = groundZ(x, y, level)
    if (Math.abs(groundZ(x + px, y + py, level) - groundZ(x - px, y - py, level)) > DROP)
      return true
  }
  return false
}

/**
 * How far along its lane, m, a driver at `from` aims (`at`), wanting `ahead`: there, or nearer, down to
 * NEAREST past `place` (where it is, negative short of the lane's start), until its body, `half` m to either side of the straight way to
 * the lane's point there (`onLane`), keeps ROOM from every traffic wall it meets standing at
 * `ground` (m a.s.l.), and comes to no DROP within ROOM. Down a lane that keeps within BOW of that way and that its body fits, the
 * room the lane leaves is enough where that is less: a lane passing a wall's end closer than ROOM
 * would else hold the driver at a crawl on a straight road. A wall's end it already stands as near
 * to holds nothing back, so that a car against a house still steers off it. The ground is read only where the lane leaves the
 * way by more than BOW: elsewhere the way is the lane's own. `walled`: a wall, and not only a drop, held it nearer.
 */
export const aimAlong = (
  from: Vec2.Vec2,
  ground: number,
  half: number,
  place: number,
  ahead: number,
  onLane: (at: number) => Vec2.Vec2,
): { readonly at: number; readonly walled: boolean } => {
  const along = Math.max(0, place),
    far = onLane(ahead),
    pad = half + ROOM,
    // No point of the lane between lies farther off the straight way than half the way there.
    reach = pad + (ahead - along) / 2,
    walls = wallsAlong("traffic", from.x, from.y, far.x - from.x, far.y - from.y, reach, ground)
  const start = onLane(along)
  /** What stands in the way to `at`, if anything. */
  const blocked = (at: number): "wall" | "drop" | undefined => {
    const to = onLane(at),
      way = { ax: from.x, ay: from.y, bx: to.x, by: to.y }
    /** Whether the lane to there runs more than BOW off the way. */
    const bows = (): boolean => {
      if (segmentDistance(way, start.x, start.y) > BOW) return true
      for (let s = along; s < at; s += LANE_STEP) {
        const p = onLane(Math.min(at, s + LANE_STEP))
        if (segmentDistance(way, p.x, p.y) > BOW) return true
      }
      return false
    }
    const bowed = bows()
    /** How near the lane to there passes (x, y), m. */
    const laneRoom = (x: number, y: number): number => {
      let room = Infinity,
        a = start
      for (let s = along; s < at; s += LANE_STEP) {
        const b = onLane(Math.min(at, s + LANE_STEP))
        room = Math.min(room, segmentDistance({ ax: a.x, ay: a.y, bx: b.x, by: b.y }, x, y))
        a = b
      }
      return room
    }
    const clears = (x: number, y: number): boolean => {
      const off = segmentDistance(way, x, y)
      if (off >= pad || off >= Ops.hypot(x - from.x, y - from.y) - 1e-6) return true
      if (bowed) return false
      const room = laneRoom(x, y)
      return room >= half && off >= room - SWAY
    }
    if (
      !walls.every((w) => clears(w.ax, w.ay) && clears(w.bx, w.by)) ||
      crossesAny(walls, from, to)
    )
      return "wall"
    return bowed && drops(from, to, ground, pad) ? "drop" : undefined
  }
  const nearest = Math.max(0, place + NEAREST)
  let at = ahead,
    walled = false
  while (at - NEARER >= nearest) {
    const by = blocked(at)
    if (by === undefined) break
    walled ||= by === "wall"
    at -= NEARER
  }
  return { at, walled }
}
