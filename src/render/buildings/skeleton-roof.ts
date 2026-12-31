/**
 * The roof over a footprint that splits into no wings: a slope rises from every wall at the recipe's
 * pitch and meets the others at hips and ridges (the footprint's straight skeleton, `skeleton.ts`),
 * and reaches out past each wall no other building stands against by the recipe's eaves, falling on
 * in its own plane. Two eaves meet on the line halfway between their walls, and one beside a wall
 * with none runs on to that wall's line; at an outer corner sharper than a right angle each ends
 * square, as a slope between them would be steeper than its pitch, and so does one in a notch beside
 * a wall with none that runs on ahead of it.
 *
 * @module render/buildings/skeleton-roof
 */
import type { Building } from "../../sim/map/index.ts"
import { type Knot, skeletonOf } from "./skeleton.ts"

/** A corner of a slope: map x and y, m, and its height over the eaves, m. */
export type Corner3 = readonly [number, number, number]

/** Where a hipped roof peaks: from (ax, ay) `len` m along (ux, uy), the longest stretch of it at its height, or a point there. */
export interface Peak {
  readonly ax: number
  readonly ay: number
  readonly ux: number
  readonly uy: number
  readonly len: number
}

/** How near its peak's height a knot stands on the ridge, m. */
const LEVEL = 1e-6

/** The farthest an eave's corner lies from its walls' outer corner, as a share of the overhang: one sharper than a right angle ends square, so no eave reaches past its walls farther than a rectangle's corners do. In a notch two eaves always meet, as square ends there would cross each other and the walls. */
const MITER = Math.SQRT2 * (1 + 1e-9)

type Point = readonly [number, number]

/** One wall of a face, anticlockwise round the footprint: its ends, its way, its inward normal and its overhang, m. */
interface Side {
  readonly a: Point
  readonly b: Point
  readonly dx: number
  readonly dy: number
  readonly nx: number
  readonly ny: number
  readonly out: number
}

/** Where `side`'s eave ends by its corner `v` with `other`, `notch` where that corner points into the footprint: on the line halfway between their walls, on `other`'s line where that has no overhang, or square. */
const eaveEnd = (side: Side, other: Side, [vx, vy]: Point, notch: boolean): Point => {
  const o = side.out,
    square: Point = [vx - o * side.nx, vy - o * side.ny]
  if (other.out === o) {
    const sx = side.nx + other.nx,
      sy = side.ny + other.ny,
      // 1 + n · n', and the corner lies o √(2 / h) out.
      h = (sx * sx + sy * sy) / 2
    return !notch && 2 / h > MITER * MITER ? square : [vx - (o * sx) / h, vy - (o * sy) / h]
  }
  const across = side.nx * other.dx + side.ny * other.dy
  // In a notch `other` runs on ahead, clear of a square end, or turns back across the eave, which ends on its line.
  return (notch ? side.dx * other.dx + side.dy * other.dy > 0 : Math.abs(across) * MITER < 1)
    ? square
    : [vx - (o / across) * other.dx, vy - (o / across) * other.dy]
}

/** The point where the segments from `p` to `q` and from `r` to `s` cross; undefined where they do not. */
const crossing = (p: Point, q: Point, r: Point, s: Point): Point | undefined => {
  const ux = q[0] - p[0],
    uy = q[1] - p[1],
    wx = s[0] - r[0],
    wy = s[1] - r[1],
    det = ux * wy - uy * wx
  if (Math.abs(det) < 1e-12) return undefined
  const k = ((r[0] - p[0]) * wy - (r[1] - p[1]) * wx) / det,
    j = ((r[0] - p[0]) * uy - (r[1] - p[1]) * ux) / det
  return k >= 0 && k <= 1 && j >= 0 && j <= 1 ? [p[0] + k * ux, p[1] + k * uy] : undefined
}

/**
 * The slopes over `b`, each a flat polygon anticlockwise, rising `pitch` m a metre from its walls and
 * reaching `eaves` m past those no building stands against, and their highest point over the eaves,
 * m; undefined where the footprint's skeleton cannot be settled, or its ridge would stand `deepest`
 * m or more in from the walls.
 */
export const hippedOver = (
  b: Building,
  pitch: number,
  eaves: number,
  deepest: number,
):
  | {
      readonly facets: ReadonlyArray<ReadonlyArray<Corner3>>
      readonly rise: number
      readonly peak: Peak
    }
  | undefined => {
  const skeleton = skeletonOf(b.outer)
  if (skeleton === undefined || skeleton.peak >= deepest) return undefined
  const { knots, faces } = skeleton,
    // Each face's wall, by the knot it starts from.
    sides = new Map<number, Side & { readonly face: ReadonlyArray<number> }>()
  for (const [k, face] of faces.entries()) {
    if (face.length < 3) continue
    const [ax, ay] = knots[face[0]!]!,
      [bx, by] = knots[face[1]!]!,
      len = Math.hypot(bx - ax, by - ay),
      [dx, dy] = [(bx - ax) / len, (by - ay) / len]
    sides.set(face[0]!, {
      a: [ax, ay],
      b: [bx, by],
      dx,
      dy,
      nx: -dy,
      ny: dx,
      out: b.shared?.includes(k) === true ? 0 : eaves,
      face,
    })
  }
  const before = new Map([...sides.values()].map((side) => [side.face[1]!, side])),
    facets: Array<ReadonlyArray<Corner3>> = []
  for (const side of sides.values()) {
    const { face, out, a, nx, ny } = side,
      slope = face.map((k): Corner3 => [knots[k]![0], knots[k]![1], knots[k]![2] * pitch])
    const prev = before.get(face[0]!),
      next = sides.get(face[1]!)
    if (out === 0 || prev === undefined || next === undefined) {
      facets.push(slope)
      continue
    }
    const onPlane = ([x, y]: Point): Corner3 => [x, y, pitch * ((x - a[0]) * nx + (y - a[1]) * ny)],
      start = eaveEnd(side, prev, side.a, prev.dx * side.dy < prev.dy * side.dx),
      end = eaveEnd(side, next, side.b, side.dx * next.dy < side.dy * next.dx),
      ahead = (end[0] - start[0]) * side.dx + (end[1] - start[1]) * side.dy,
      // A wall shorter than its eave's ends are apart: they close to a point past it.
      eave = ahead > 0 ? [start, end] : [crossing(side.a, start, side.b, end)]
    facets.push([slope[0]!, ...eave.filter((p) => p !== undefined).map(onPlane), ...slope.slice(1)])
  }
  return {
    facets,
    rise: skeleton.peak * pitch,
    peak: peakOf(skeleton.knots, faces, [...sides.values()]),
  }
}

/** The longest edge of `faces` along which their `knots` stand at the highest, else the highest knot alone, along the longest of `sides`. */
const peakOf = (
  knots: ReadonlyArray<Knot>,
  faces: ReadonlyArray<ReadonlyArray<number>>,
  sides: ReadonlyArray<Side>,
): Peak => {
  const top = Math.max(...knots.map(([, , t]) => t)),
    [ax, ay] = knots.find(([, , t]) => t === top)!,
    wall = sides.reduce((a, c) =>
      Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1]) > Math.hypot(a.b[0] - a.a[0], a.b[1] - a.a[1])
        ? c
        : a,
    )
  let peak: Peak = { ax, ay, ux: wall.dx, uy: wall.dy, len: 0 }
  for (const face of faces)
    for (const [k, i] of face.entries()) {
      const [x0, y0, t0] = knots[i]!,
        [x1, y1, t1] = knots[face[(k + 1) % face.length]!]!,
        len = Math.hypot(x1 - x0, y1 - y0)
      if (t0 >= top - LEVEL && t1 >= top - LEVEL && len > peak.len)
        peak = { ax: x0, ay: y0, ux: (x1 - x0) / len, uy: (y1 - y0) / len, len }
    }
  return peak
}
