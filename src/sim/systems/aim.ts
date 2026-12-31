/**
 * How far down its lane a traffic driver can aim: as far as its vehicle goes straight there without
 * meeting a wall. Aiming at a point past a bend cut the corner, into the house or the parapet on its inside.
 *
 * @module systems/aim
 */
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { crossesAny, wallsAlong } from "../body.ts"
import { segmentDistance } from "../collide.ts"

/** A driver aims at least this far ahead down its lane, m, whatever stands in the way: nearer, the wheel swings from side to side. */
export const NEAREST = 3
/** How much nearer a driver tries next where a wall stands in the way, m. */
const NEARER = 0.5
/** The room a driver leaves between its body and a wall it passes, m. TUNED: at 0.15 the body, turning in behind its aim, still met the corners. */
const ROOM = 0.3
/** How far a lane may bow and still be driven with no turning in, m: a bend's or a sidestep's needs ROOM. */
const BOW = 0.3
/** How much nearer a wall than its lane passes a driver may aim, m, as a car sways on it. */
const SWAY = 0.1
/** How finely a lane is walked for its bow and the room it leaves, m. */
const LANE_STEP = 1

/**
 * How far along its lane, m, a driver at `from` aims, wanting `ahead`: there, or nearer, down to
 * NEAREST past `along` (where it is), until its body, `half` m to either side of the straight way to
 * the lane's point there (`onLane`), keeps ROOM from every traffic wall it meets standing at
 * `ground` (m a.s.l.). Down a lane that bows by BOW at most and that its body fits, the room the lane
 * leaves is enough where that is less: a lane passing a wall's end closer than ROOM would else hold
 * the driver at a crawl on a straight road. A wall's end it already stands as near to holds nothing
 * back, so that a car against a house still steers off it.
 */
export const aimAlong = (
  from: Vec2.Vec2,
  ground: number,
  half: number,
  along: number,
  ahead: number,
  onLane: (at: number) => Vec2.Vec2,
): number => {
  const far = onLane(ahead),
    pad = half + ROOM,
    // No point of the lane between lies farther off the straight way than half the way there.
    reach = pad + (ahead - along) / 2,
    walls = wallsAlong("traffic", from.x, from.y, far.x - from.x, far.y - from.y, reach, ground)
  const start = onLane(along)
  const open = (at: number): boolean => {
    const to = onLane(at),
      way = { ax: from.x, ay: from.y, bx: to.x, by: to.y }
    /** How near the lane to there passes (x, y), m: Infinity where it bows by more than BOW. */
    const laneRoom = (x: number, y: number): number => {
      const chord = { ax: start.x, ay: start.y, bx: to.x, by: to.y }
      let room = Infinity,
        a = start
      for (let s = along; s < at; s += LANE_STEP) {
        const b = onLane(Math.min(at, s + LANE_STEP))
        if (segmentDistance(chord, b.x, b.y) > BOW) return Infinity
        room = Math.min(room, segmentDistance({ ax: a.x, ay: a.y, bx: b.x, by: b.y }, x, y))
        a = b
      }
      return room
    }
    const clears = (x: number, y: number): boolean => {
      const off = segmentDistance(way, x, y)
      if (off >= pad || off >= Ops.hypot(x - from.x, y - from.y) - 1e-6) return true
      const room = laneRoom(x, y)
      return room >= half && off >= room - SWAY
    }
    return (
      walls.every((w) => clears(w.ax, w.ay) && clears(w.bx, w.by)) && !crossesAny(walls, from, to)
    )
  }
  let at = ahead
  while (at - NEARER >= along + NEAREST && !open(at)) at -= NEARER
  return at
}
