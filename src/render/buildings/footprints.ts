/**
 * Footprints as roofs read them: the oriented rectangle round one, whether the footprint nearly
 * fills it, and the rectangles a footprint of right-angled wings (an L, a T, a U, a Z) splits into.
 * The map build measures a house's squareness by the same rectangle (src/tools/building-types.ts),
 * so this module reads no recipe.
 *
 * @module render/buildings/footprints
 */
import { pointInRing } from "../../sim/collide.ts"
import { clipRing, type P, signedArea } from "../../tools/geometry.ts"

/** An oriented rectangle: centre, unit long axis (ux, uy), half sizes a ≥ b. */
export interface OrientedBox {
  readonly cx: number
  readonly cy: number
  readonly ux: number
  readonly uy: number
  readonly a: number
  readonly b: number
}

/** Minimum-area rectangle over a flat `[x0, y0, x1, y1, ...]` ring, tried along each edge direction. */
export const orientedBox = (ring: ReadonlyArray<number>): OrientedBox => {
  const n = ring.length / 2
  let best: OrientedBox = { cx: ring[0] ?? 0, cy: ring[1] ?? 0, ux: 1, uy: 0, a: 0, b: 0 }
  let bestArea = Number.MAX_VALUE
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n
    const ex = ring[2 * j]! - ring[2 * i]!,
      ey = ring[2 * j + 1]! - ring[2 * i + 1]!,
      l = Math.hypot(ex, ey)
    if (l < 1e-6) continue
    const ux = ex / l,
      uy = ey / l
    let minU = Number.MAX_VALUE,
      maxU = -Number.MAX_VALUE,
      minV = Number.MAX_VALUE,
      maxV = -Number.MAX_VALUE
    for (let k = 0; k < n; k++) {
      const x = ring[2 * k]!,
        y = ring[2 * k + 1]!
      const u = x * ux + y * uy,
        v = -x * uy + y * ux
      minU = Math.min(minU, u)
      maxU = Math.max(maxU, u)
      minV = Math.min(minV, v)
      maxV = Math.max(maxV, v)
    }
    const area = (maxU - minU) * (maxV - minV)
    if (area >= bestArea) continue
    bestArea = area
    const mu = (minU + maxU) / 2,
      mv = (minV + maxV) / 2,
      a = (maxU - minU) / 2,
      b = (maxV - minV) / 2
    best =
      a >= b
        ? { cx: mu * ux - mv * uy, cy: mu * uy + mv * ux, ux, uy, a, b }
        : { cx: mu * ux - mv * uy, cy: mu * uy + mv * ux, ux: -uy, uy: ux, a: b, b: a }
  }
  return best
}

/** The corners of a flat ring in the frame of `box`, m from its centre: along its long axis, and to the left of it. */
const framed = (ring: ReadonlyArray<number>, { cx, cy, ux, uy }: OrientedBox): Array<P> => {
  const points: Array<P> = []
  for (let k = 0; k < ring.length; k += 2) {
    const dx = ring[k]! - cx,
      dy = ring[k + 1]! - cy
    points.push([dx * ux + dy * uy, dy * ux - dx * uy])
  }
  return points
}
/** Area of a ring, m², whichever way it runs. */
const areaOf = (ring: ReadonlyArray<P>): number => Math.abs(signedArea(ring))

/** Share of the rectangles under its roof a footprint fills at least: less, and the roof would hang over open ground. */
const FILL = 0.78

/** Whether a footprint nearly fills its rectangle `box`. */
export const fillsBox = (ring: ReadonlyArray<number>, box: OrientedBox): boolean =>
  box.b > 0 && areaOf(framed(ring, box)) / (4 * box.a * box.b) > FILL

/** A rectangle of a split footprint in its box's frame, m from the centre: u along the long axis, v to its left. */
export interface Rect {
  readonly u0: number
  readonly u1: number
  readonly v0: number
  readonly v1: number
}

/** The most rectangles a footprint splits into. */
const MOST = 3
/** Edges shorter than this are the surveys' noise, m. */
const NOISE = 0.5
/**
 * The most an edge of a wing turns from its box's axes, as a tangent: 20°. The surveys' old houses
 * are seldom square: at 10° 34% of Lunigiana's footprints that do not fill their rectangle split, and
 * 16% of its borgo houses', at 20° 47% and 35%.
 */
const SQUARE = 0.364
/** Walls no farther apart than this are one, m: a jog in a wall is not a wing. */
const JOG = 1
/** The most of a footprint its wings may leave bare, along walls that are not quite square: half of them leave under 2%. */
const BARE = 0.08

/** The straight walls of the ring `corners`, given in its box's frame, each across (`h`) or along the other axis, at `at` m and `len` m long; undefined where a wall is neither. */
const wallsOf = (
  corners: ReadonlyArray<P>,
): Array<{ h: boolean; at: number; len: number }> | undefined => {
  const points: Array<P> = []
  for (const p of corners) {
    const last = points.at(-1)
    if (last === undefined || Math.hypot(p[0] - last[0], p[1] - last[1]) >= NOISE) points.push(p)
  }
  const walls: Array<{ h: boolean; at: number; len: number }> = []
  for (const [k, [u, v]] of points.entries()) {
    const [nu, nv] = points[(k + 1) % points.length]!,
      du = Math.abs(nu - u),
      dv = Math.abs(nv - v),
      h = dv <= SQUARE * du
    if (!h && du > SQUARE * dv) {
      if (du + dv < NOISE) continue
      return undefined
    }
    const at = h ? (v + nv) / 2 : (u + nu) / 2,
      len = Math.max(du, dv),
      last = walls.at(-1)
    if (last?.h === h) join(last, at, len)
    else walls.push({ h, at, len })
  }
  // The ring closes on its first wall.
  if (walls.length > 1 && walls[0]!.h === walls.at(-1)!.h) {
    const { at, len } = walls.pop()!
    join(walls[0]!, at, len)
  }
  return walls
}

/** Joins a stretch `len` m long at `at` to `wall`, which runs on the same way. */
const join = (wall: { at: number; len: number }, at: number, len: number): void => {
  wall.at = (wall.at * wall.len + at * len) / (wall.len + len)
  wall.len += len
}

/** The lines the walls at `at` stand on, ascending: those within JOG of the one before are one, at their mean. */
const linesOf = (at: ReadonlyArray<number>): Array<number> => {
  const groups: Array<Array<number>> = []
  for (const x of at.toSorted((a, b) => a - b)) {
    const last = groups.at(-1)
    if (last !== undefined && x - last.at(-1)! < JOG) last.push(x)
    else groups.push([x])
  }
  return groups.map((g) => g.reduce((sum, x) => sum + x, 0) / g.length)
}

/** The index of the line nearest `x`. */
const nearest = (lines: ReadonlyArray<number>, x: number): number =>
  lines.reduce((best, line, k) => (Math.abs(line - x) < Math.abs(lines[best]! - x) ? k : best), 0)

/**
 * The rectangles, at most three, a footprint made of right-angled wings splits into, in the frame
 * of its rectangle `box`: the deepest first, each wing after it whole up to the ones before; undefined
 * for any other footprint.
 */
export const wingsOf = (
  ring: ReadonlyArray<number>,
  box: OrientedBox,
): ReadonlyArray<Rect> | undefined => {
  const outline = framed(ring, box),
    walls = wallsOf(outline)
  if (walls === undefined || walls.length < 4) return undefined
  const us = linesOf(walls.filter((w) => !w.h).map((w) => w.at)),
    vs = linesOf(walls.filter((w) => w.h).map((w) => w.at))
  if (us.length < 2 || vs.length < 2) return undefined
  // Walls take turns, so each meets the next at a corner on the lines.
  const corners = walls.flatMap((w, k) => {
    const next = walls[(k + 1) % walls.length]!
    const [across, along] = w.h ? [next, w] : [w, next]
    return [us[nearest(us, across.at)]!, vs[nearest(vs, along.at)]!]
  })
  const cols = us.length - 1,
    rows = vs.length - 1,
    free = Array.from({ length: cols * rows }, (_, n) => {
      const i = n % cols,
        j = Math.floor(n / cols)
      return pointInRing((us[i]! + us[i + 1]!) / 2, (vs[j]! + vs[j + 1]!) / 2, corners)
    })
  const wings: Array<Rect> = []
  while (free.includes(true)) {
    if (wings.length === MOST) return undefined
    let best: Rect | undefined,
      cells: ReadonlyArray<number> = []
    for (let i0 = 0; i0 < cols; i0++)
      for (let i1 = i0; i1 < cols; i1++)
        for (let j0 = 0; j0 < rows; j0++)
          for (let j1 = j0; j1 < rows; j1++) {
            const rect = { u0: us[i0]!, u1: us[i1 + 1]!, v0: vs[j0]!, v1: vs[j1 + 1]! }
            if (best !== undefined && !deeper(rect, best)) continue
            const held: Array<number> = []
            for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) held.push(j * cols + i)
            if (held.every((n) => free[n])) [best, cells] = [rect, held]
          }
    wings.push(best!)
    for (const n of cells) free[n] = false
  }
  let under = 0,
    covered = 0
  for (const { u0, u1, v0, v1 } of wings) {
    under += (u1 - u0) * (v1 - v0)
    covered += areaOf(clipRing(outline, [u0, v0, u1, v1]))
  }
  return covered > FILL * under && covered > (1 - BARE) * areaOf(outline) ? wings : undefined
}

/** Whether `a` is the deeper rectangle, or as deep (to NOISE) and larger. */
const deeper = (a: Rect, b: Rect): boolean => {
  const depth = (r: Rect) => Math.min(r.u1 - r.u0, r.v1 - r.v0),
    area = (r: Rect) => (r.u1 - r.u0) * (r.v1 - r.v0),
    more = depth(a) - depth(b)
  return Math.abs(more) < NOISE ? area(a) > area(b) : more > 0
}
