/**
 * The railway's tunnels as the earth section and the walls drawn in them read them
 * (render/underground, render/bores), from its track: the sim keeps none of them in its ground, as
 * only trains go in. Tracks side by side run through one tunnel.
 *
 * @module render/underground/rail-bore
 */
import { staticGrid } from "../../sim/collide.ts"
import type { InBore } from "../../sim/map/ground-model.ts"
import { MAP } from "../../sim/map/index.ts"
import { ONE_LEVEL } from "../../sim/map/kinds.ts"
import { railPortal, SIDE_BY_SIDE } from "../mouths/shapes.ts"

/** A single track's walls stand this far either side of it, m: its portal's mouth. */
export const RAIL_HALF = railPortal().mouth[0]![0]
/** Two points nearer than this lie on one track, m: no two run closer but at a switch. */
const ONE_TRACK = 1.5
/** A track beside another lies abeam of it: at most this share of its distance ahead or behind. */
const ABEAM = 0.3
/** The grid's cells, m. */
const CELL = 32
/** The step of the look for a mouth ahead along the track, m. */
const LOOK_STEP = 2

interface Segment {
  readonly tunnel: boolean
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
  readonly za: number
  readonly zb: number
}

const SEGMENTS: ReadonlyArray<Segment> = MAP.rail.flatMap(({ pts, z, tunnel }) =>
  Array.from({ length: z.length - 1 }, (_, k) => ({
    tunnel: tunnel === true,
    ax: pts[2 * k]!,
    ay: pts[2 * k + 1]!,
    bx: pts[2 * k + 2]!,
    by: pts[2 * k + 3]!,
    za: z[k]!,
    zb: z[k + 1]!,
  })),
)
const grid = staticGrid(
  SEGMENTS.length,
  (i) => {
    const s = SEGMENTS[i]!
    return [Math.min(s.ax, s.bx), Math.min(s.ay, s.by), Math.max(s.ax, s.bx), Math.max(s.ay, s.by)]
  },
  CELL,
)

/** A point of a track near another: where it lies on it, as in a tunnel, how far off, m, and whether the track is in a tunnel there. */
interface OnTrack extends InBore {
  readonly off: number
  readonly tunnel: boolean
}

/** Calls `visit` with the nearest point of each track segment within `reach` m of (x, y) on the level of `near` (m a.s.l.). */
const tracksBy = (
  x: number,
  y: number,
  near: number,
  reach: number,
  visit: (at: OnTrack) => void,
): void => {
  grid(x - reach, y - reach, x + reach, y + reach, (i) => {
    const { tunnel, ax, ay, bx, by, za, zb } = SEGMENTS[i]!,
      dx = bx - ax,
      dy = by - ay,
      length = Math.hypot(dx, dy)
    if (length === 0) return
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (y - ay) * dy) / (length * length))),
      px = ax + dx * t,
      py = ay + dy * t,
      off = Math.hypot(x - px, y - py),
      floor = za + (zb - za) * t
    if (off > reach || Math.abs(floor - near) >= ONE_LEVEL) return
    visit({
      floor,
      grade: (zb - za) / length,
      x: px,
      y: py,
      ux: dx / length,
      uy: dy / length,
      off,
      tunnel,
    })
  })
}

/** The nearest track to (x, y) within a tunnel's walls of it, on the level of `near`, in a tunnel or out. */
const trackAt = (x: number, y: number, near: number): OnTrack | undefined => {
  let found: OnTrack | undefined
  tracksBy(x, y, near, RAIL_HALF, (at) => {
    if (found === undefined || at.off < found.off) found = at
  })
  return found
}

/** Where (x, y) lies in a railway tunnel on the level of `near` (m a.s.l.), as `boreAt` tells of a road's; undefined in none. */
export const railBoreAt = (x: number, y: number, near: number): InBore | undefined => {
  const at = trackAt(x, y, near)
  return at?.tunnel === true ? at : undefined
}

/**
 * The tracks side by side in one tunnel with the one at (x, y) on the level of `near`, which runs
 * along (ux, uy) (a unit): the nearest on its left and on its right, abeam of (x, y).
 */
export const tracksBeside = (
  x: number,
  y: number,
  near: number,
  ux: number,
  uy: number,
): { readonly left: InBore | undefined; readonly right: InBore | undefined } => {
  let left: OnTrack | undefined, right: OnTrack | undefined
  tracksBy(x, y, near, SIDE_BY_SIDE, (at) => {
    const along = (at.x - x) * ux + (at.y - y) * uy,
      aside = (at.y - y) * ux - (at.x - x) * uy
    // Ahead or behind it is the track's own next piece.
    if (!at.tunnel || at.off < ONE_TRACK || Math.abs(along) > ABEAM * at.off) return
    if (aside > 0) left = left === undefined || at.off < left.off ? at : left
    else right = right === undefined || at.off < right.off ? at : right
  })
  return { left, right }
}

/**
 * The railway tunnel a train at (x, y) on the level of `near` is in, or whose mouth lies within
 * `look` m ahead along its track the way (hx, hy) it goes; undefined for none.
 */
export const railBore = (
  x: number,
  y: number,
  near: number,
  [hx, hy]: readonly [number, number],
  look: number,
): InBore | undefined => {
  let at = trackAt(x, y, near),
    wx = hx,
    wy = hy
  for (let s = 0; at !== undefined && !at.tunnel && s < look; s += LOOK_STEP) {
    const turn = at.ux * wx + at.uy * wy < 0 ? -1 : 1
    wx = turn * at.ux
    wy = turn * at.uy
    at = trackAt(at.x + wx * LOOK_STEP, at.y + wy * LOOK_STEP, at.floor)
  }
  return at?.tunnel === true ? at : undefined
}
