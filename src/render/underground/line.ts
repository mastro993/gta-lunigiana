/**
 * The tunnel the earth section opens over (render/underground): the one the player is in, or the
 * one whose mouth they come to within a few seconds, and its line, followed step by step both ways
 * from where they meet it, round its bends and along its grade, to its mouths or as far as the
 * section reaches. A road tunnel is read off the ground model (`boreAt`), a railway's off its track
 * (render/underground/rail-bore).
 *
 * @module render/underground/line
 */
import type { InBore } from "../../sim/map/ground-model.ts"
import { boreAt, groundZ } from "../../sim/map/ground.ts"

/** The march's step along a tunnel, m, and how far apart the points it keeps lie, steps. */
const STEP = 0.5
const KEEP = 4
/** The line runs straight on this far past a mouth, m: the lip of the hill beside the approach opens with the tunnel. */
const PAST_MOUTH = 6
/** The tunnel's own floor laps its mouth by this much, m, over the gap to the approach's road. */
const LAP = 2
/** No tunnel's walls stand farther than this from its line, m. */
const WIDEST = 20
/** The step of the look for a mouth ahead, m. */
const LOOK_STEP = 1

/** Where a point lies in a tunnel on the level nearest a height, or undefined in none. */
export type BoreAt = (x: number, y: number, near: number) => InBore | undefined

/** A tunnel's line: map x and y and the floor (m a.s.l.) of each point, flat, which points lie in the tunnel (`from` … `to`, past them it runs on out of its mouths), and how far its walls stand either side, m. */
export interface BoreLine {
  readonly pts: ReadonlyArray<number>
  readonly from: number
  readonly to: number
  readonly half: number
}

/**
 * The road tunnel the player at (x, y), their feet at `near` m a.s.l., is in, or whose mouth lies
 * within `look` m ahead along (hx, hy) (a unit) on the ground they would go on (`groundZ`, each
 * step on the level of the last, as an approach can climb 3–4 m to its mouth); undefined for none.
 */
export const roadBore = (
  x: number,
  y: number,
  near: number,
  [hx, hy]: readonly [number, number],
  look: number,
): InBore | undefined => {
  let level = near,
    met = boreAt(x, y, level)
  for (let s = LOOK_STEP; met === undefined && s <= look; s += LOOK_STEP) {
    level = groundZ(x + hx * s, y + hy * s, level)
    met = boreAt(x + hx * s, y + hy * s, level)
  }
  return met
}

/** The point of `bore`'s line beside (x, y): `boreAt`'s nearest is a joint itself just past it, as the last segment's round end still holds the point there. */
const beside = (bore: InBore, x: number, y: number): InBore => {
  const off = (y - bore.y) * bore.ux - (x - bore.x) * bore.uy
  return { ...bore, x: x + off * bore.uy, y: y - off * bore.ux }
}

/**
 * Follows the tunnel met at `first`, read by `at`, along its line, `way` 1 on or −1 back, at most
 * `reach` m: calls `visit` at each step with the point of the line there, the way the line runs (a
 * unit) and the step's count. Returns how far along its mouth lies, m (`Infinity`: past `reach`).
 */
const march = (
  first: InBore,
  way: 1 | -1,
  at: BoreAt,
  reach: number,
  visit?: (here: InBore, wx: number, wy: number, step: number) => void,
): number => {
  let here = first,
    wx = way * first.ux,
    wy = way * first.uy
  for (let k = 1; k * STEP <= reach; k++) {
    const qx = here.x + wx * STEP,
      qy = here.y + wy * STEP,
      next = at(qx, qy, here.floor)
    if (next === undefined) return k * STEP
    // On the way the line runs there, the way it ran.
    const turn = next.ux * wx + next.uy * wy < 0 ? -1 : 1
    here = beside(next, qx, qy)
    wx = turn * next.ux
    wy = turn * next.uy
    visit?.(here, wx, wy, k)
  }
  return Number.POSITIVE_INFINITY
}

/** How far the nearer mouth of the road tunnel (x, y) lies in, on the level of `near` m a.s.l., is along its line, m: `Infinity` past `reach`, undefined in none. */
export const toMouth = (x: number, y: number, near: number, reach: number): number | undefined => {
  const met = boreAt(x, y, near)
  if (met === undefined) return undefined
  const first = beside(met, x, y)
  return Math.min(march(first, 1, boreAt, reach), march(first, -1, boreAt, reach))
}

/** How far either side of a road tunnel's line its walls stand at `here`, m: as far as the ground model's `boreAt` still finds it, on the nearer side where another tunnel joins it on one. */
const wallsAt = ({ x, y, floor, ux, uy }: InBore): number => {
  const side = (way: 1 | -1): number => {
    let within = 0,
      out = WIDEST
    while (out - within > 0.01) {
      const off = (within + out) / 2
      if (boreAt(x - uy * off * way, y + ux * off * way, floor) === undefined) out = off
      else within = off
    }
    return within
  }
  return Math.min(side(1), side(-1))
}

/** The line of the tunnel met at `first`, read by `at`, as far as `reach` m each way, and PAST_MOUTH m past a mouth it comes to; its walls `half` m either side, a road's as they stand at `first`. */
export const boreLine = (
  first: InBore,
  at: BoreAt,
  reach: number,
  half = wallsAt(first),
): BoreLine => {
  const follow = (way: 1 | -1): Array<readonly [number, number, number]> => {
    const points: Array<readonly [number, number, number]> = []
    let last = first,
      wx = way * first.ux,
      wy = way * first.uy
    const mouth = march(first, way, at, reach, (here, x, y, step) => {
      ;[last, wx, wy] = [here, x, y]
      if (step % KEEP === 0) points.push([here.x, here.y, here.floor])
    })
    if (mouth < Number.POSITIVE_INFINITY) {
      const { x, y, floor } = last
      for (const s of [0, LAP, PAST_MOUTH]) points.push([x + wx * s, y + wy * s, floor])
    }
    return points
  }
  const back = follow(-1).reverse(),
    on = follow(1),
    pts = [...back, [first.x, first.y, first.floor] as const, ...on],
    // The last point each way is PAST_MOUTH out of a mouth the line comes to.
    out = (end: number) => (at(pts[end]![0], pts[end]![1], pts[end]![2]) === undefined ? 1 : 0)
  return { pts: pts.flat(), from: out(0), to: pts.length - 1 - out(pts.length - 1), half }
}
