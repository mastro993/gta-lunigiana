// Plane geometry for the map build: local projection, the built terrain's box and clipping rings
// to a box, ring winding and point/segment distances. The play area and clipping lines to it are
// play-area.ts's; the bucketed indexes of segments and points spatial-index.ts's.

import { Ops } from "@typeonce/ritmo-math"

import { segD2, segT } from "../sim/collide.ts"
import { latLonToGaussBoaga, latLonToUtm32 } from "./crs.ts"
import { REGION, type Rect } from "./region.ts"

/** The scatter's hash, the simulation's since the tiles store each tree from its guess. */
export { hash01 } from "../sim/hash.ts"

export type P = readonly [number, number]
/** A polyline vertex; `id` is the OSM node id, absent for points made by clipping. */
export interface V {
  readonly x: number
  readonly y: number
  readonly id?: string
  /** A vertex a road's rounded bend adds (`curveRoads`): it gives the line its shape, and the profile no sample (`resample`). */
  readonly curve?: true
}

export const ORIGIN = REGION.origin
export const M_PER_DEG = {
  lat: 111115.37,
  lon: REGION.id === "lunigiana" ? 79987.94 : 111320 * Ops.cos((ORIGIN.lat * Math.PI) / 180),
}
/** The built terrain's box, local metres: the box round every part's rectangles (region.ts), the play area (play-area.ts) inside it. */
export const BOUNDS = REGION.bounds
/** `BOUNDS` as a box [minX, minY, maxX, maxY]: what areas and land cover are clipped to (`clipRing`). */
export const TERRAIN_BOX: Rect = [BOUNDS.minX, BOUNDS.minY, BOUNDS.maxX, BOUNDS.maxY]

export const r1 = (v: number): number => Math.round(v * 10) / 10
/** Rounds to a centimetre: a road's levels, whose vertices along a curve lie 2 m apart, where 0.1 m is a step of 5%. */
export const r2 = (v: number): number => Math.round(v * 100) / 100
export const toLocal = (lat: number, lon: number): P => [
  (lon - ORIGIN.lon) * M_PER_DEG.lon,
  (lat - ORIGIN.lat) * M_PER_DEG.lat,
]
/** Inverse of `toLocal`: [lat, lon]. */
export const fromLocal = (x: number, y: number): [number, number] => [
  ORIGIN.lat + y / M_PER_DEG.lat,
  ORIGIN.lon + x / M_PER_DEG.lon,
]
/**
 * Sutherland–Hodgman clip of an open ring to a box [minX, minY, maxX, maxY]. Only a convex window
 * clips a ring right, so the play area, which may not be, is never one: rings go to the built
 * terrain's box (`TERRAIN_BOX`).
 */
export const clipRing = (ring: ReadonlyArray<P>, [X0, Y0, X1, Y1]: Rect): Array<P> => {
  let poly: ReadonlyArray<P> = ring
  const edges: ReadonlyArray<readonly [(p: P) => boolean, (a: P, b: P) => P]> = [
    [(p) => p[0] >= X0, (a, b) => [X0, a[1] + ((b[1] - a[1]) * (X0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= X1, (a, b) => [X1, a[1] + ((b[1] - a[1]) * (X1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= Y0, (a, b) => [a[0] + ((b[0] - a[0]) * (Y0 - a[1])) / (b[1] - a[1]), Y0]],
    [(p) => p[1] <= Y1, (a, b) => [a[0] + ((b[0] - a[0]) * (Y1 - a[1])) / (b[1] - a[1]), Y1]],
  ]
  for (const [ins, cut] of edges) {
    const next: Array<P> = []
    for (let i = 0; i < poly.length; i++) {
      const a = poly[(i + poly.length - 1) % poly.length]!,
        b = poly[i]!
      if (ins(b)) {
        if (!ins(a)) next.push(cut(a, b))
        next.push(b)
      } else if (ins(a)) next.push(cut(a, b))
    }
    poly = next
    if (poly.length === 0) break
  }
  return [...poly]
}

/**
 * The EPSG:3003 box [e0, n0, e1, n1] round every corner of local rectangles, widened by `pad`
 * metres. The local frame turns against Gauss-Boaga's grid, so the box holds more than the
 * rectangles.
 */
export const gaussBoagaBox = (
  rects: ReadonlyArray<Rect>,
  pad = 0,
): [number, number, number, number] => boxOfCorners(rects, pad, latLonToGaussBoaga)

/** The UTM 32N box (EPSG:25832, 6707, 7791) [e0, n0, e1, n1] round every corner of local rectangles. */
export const utm32Box = (rects: ReadonlyArray<Rect>): [number, number, number, number] =>
  boxOfCorners(rects, 0, latLonToUtm32)

/** The box round every corner of `rects`, each projected by `project`, widened by `pad`. */
const boxOfCorners = (
  rects: ReadonlyArray<Rect>,
  pad: number,
  project: (lat: number, lon: number) => [number, number],
): [number, number, number, number] => {
  const corners = rects.flatMap(([x0, y0, x1, y1]) =>
    [
      [x0, y0],
      [x1, y0],
      [x0, y1],
      [x1, y1],
    ].map(([x, y]) => project(...fromLocal(x!, y!))),
  )
  return [
    Math.min(...corners.map((c) => c[0])) - pad,
    Math.min(...corners.map((c) => c[1])) - pad,
    Math.max(...corners.map((c) => c[0])) + pad,
    Math.max(...corners.map((c) => c[1])) + pad,
  ]
}

export const signedArea = (r: ReadonlyArray<P>): number => {
  let s = 0
  for (let i = 0; i < r.length; i++) {
    const p = r[i]!,
      q = r[(i + 1) % r.length]!
    s += p[0] * q[1] - q[0] * p[1]
  }
  return s / 2
}

/** Rounds to 0.1 m, drops repeated points, returns a flat ring with the requested winding (CCW = positive area), or undefined if degenerate. */
export const flatRing = (ring: ReadonlyArray<P>, ccw: boolean): Array<number> | undefined => {
  const pts: Array<P> = []
  for (const [x, y] of ring) {
    const p: P = [r1(x), r1(y)]
    const last = pts.at(-1)
    if (last === undefined || last[0] !== p[0] || last[1] !== p[1]) pts.push(p)
  }
  while (pts.length > 1 && pts[0]![0] === pts.at(-1)![0] && pts[0]![1] === pts.at(-1)![1]) pts.pop()
  const area = signedArea(pts)
  if (pts.length < 3 || Math.abs(area) < 0.5) return undefined
  if (area > 0 !== ccw) pts.reverse()
  return pts.flatMap(([x, y]) => [x, y])
}

export const flatLine = (pts: ReadonlyArray<V>): Array<number> =>
  pts.flatMap((p) => [r1(p.x), r1(p.y)])

/** Vertex mean of a flat ring. */
export const centroid = (ring: ReadonlyArray<number>): P => {
  let cx = 0,
    cy = 0
  for (let i = 0; i < ring.length; i += 2)
    [cx, cy] = [cx + (2 * ring[i]!) / ring.length, cy + (2 * ring[i + 1]!) / ring.length]
  return [cx, cy]
}

/** Bounding box [x0, y0, x1, y1] of a flat ring or polyline. */
export const ringBox = (ring: ReadonlyArray<number>): [number, number, number, number] => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let i = 0; i + 1 < ring.length; i += 2) {
    x0 = Math.min(x0, ring[i]!)
    y0 = Math.min(y0, ring[i + 1]!)
    x1 = Math.max(x1, ring[i]!)
    y1 = Math.max(y1, ring[i + 1]!)
  }
  return [x0, y0, x1, y1]
}

export { fillPolygon, inRings, pointInRing, segD2, segDist2 } from "../sim/collide.ts"

/** Arc length at each vertex. */
export const arcLengths = (pts: ReadonlyArray<V>): Array<number> => {
  const s = [0]
  for (let i = 1; i < pts.length; i++)
    s.push(s[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.y - pts[i - 1]!.y))
  return s
}

/** Linear interpolation of per-vertex values `z` at arc length `at` (arc lengths `s`). */
export const along = (s: ReadonlyArray<number>, z: ArrayLike<number>, at: number): number => {
  let i = 1
  while (i < s.length - 1 && s[i]! < at) i++
  const t = Math.max(0, Math.min(1, (at - s[i - 1]!) / (s[i]! - s[i - 1]! || 1)))
  return z[i - 1]! + (z[i]! - z[i - 1]!) * t
}

/** Bounding box [minX, minY, maxX, maxY] of a polyline. */
export const lineBox = (l: ReadonlyArray<V>): [number, number, number, number] => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  // Each bound on its own: an array a vertex made 9 GB of garbage in Lunigiana's sources stage.
  for (const p of l) {
    x0 = Math.min(x0, p.x)
    y0 = Math.min(y0, p.y)
    x1 = Math.max(x1, p.x)
    y1 = Math.max(y1, p.y)
  }
  return [x0, y0, x1, y1]
}

/** Side of the squares `nearBoxes` marks, m. */
const NEAR_CELL = 64

/**
 * Whether a [minX, minY, maxX, maxY] box may meet any of `boxes`: true for every box that does, from
 * the NEAR_CELL m squares they cover, and for a few that only share such a square with one. An
 * index needs only the features that can meet its queries' boxes: those of every road took about a
 * gigabyte at the walls stage's start, where the parapets and the walls under the decks ask near
 * the bridges alone.
 */
export const nearBoxes = (
  boxes: ReadonlyArray<readonly [number, number, number, number]>,
): ((x0: number, y0: number, x1: number, y1: number) => boolean) => {
  const squares = new Set<number>()
  const key = (i: number, j: number) => (i + 4096) * 8192 + (j + 4096)
  for (const [x0, y0, x1, y1] of boxes)
    for (let i = Math.floor(x0 / NEAR_CELL); i <= Math.floor(x1 / NEAR_CELL); i++)
      for (let j = Math.floor(y0 / NEAR_CELL); j <= Math.floor(y1 / NEAR_CELL); j++)
        squares.add(key(i, j))
  return (x0, y0, x1, y1) => {
    for (let i = Math.floor(x0 / NEAR_CELL); i <= Math.floor(x1 / NEAR_CELL); i++)
      for (let j = Math.floor(y0 / NEAR_CELL); j <= Math.floor(y1 / NEAR_CELL); j++)
        if (squares.has(key(i, j))) return true
    return false
  }
}

/** `box` grown by `r` on every side. */
export const grownBox = (
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  r: number,
): [number, number, number, number] => [x0 - r, y0 - r, x1 + r, y1 + r]

/**
 * The point of polyline `pts` (arc lengths `arc`) nearest (x, y): its distance and arc length, and
 * whether (x, y) lies on the line's left there.
 */
export const nearestAlong = (
  pts: ReadonlyArray<V>,
  arc: ReadonlyArray<number>,
  x: number,
  y: number,
): { readonly d: number; readonly s: number; readonly left: boolean } => {
  let d = Infinity,
    s = 0,
    left = false
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]!,
      ex = pts[k + 1]!.x - a.x,
      ey = pts[k + 1]!.y - a.y,
      l2 = ex * ex + ey * ey,
      t = l2 > 0 ? Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / l2)) : 0,
      e = Math.hypot(a.x + ex * t - x, a.y + ey * t - y)
    if (e < d)
      [d, s, left] = [e, arc[k]! + (arc[k + 1]! - arc[k]!) * t, ex * (y - a.y) - ey * (x - a.x) > 0]
  }
  return { d, s, left }
}

export interface Crossing {
  readonly x: number
  readonly y: number
  readonly sa: number
  readonly sb: number
}

/** Whether two [minX, minY, maxX, maxY] boxes overlap (touching counts): where `crossings` can find any. */
export const boxesMeet = (
  a: readonly [number, number, number, number],
  b: readonly [number, number, number, number],
): boolean => !(a[0] > b[2] || b[0] > a[2] || a[1] > b[3] || b[1] > a[3])

/** How far off the line it was worked out on a point can lie, m: far past a coordinate's last digits, far under the map's decimetre. */
const HAIR = 1e-6

/** Points where polylines a and b meet (shared vertices included, duplicates dropped), with the arc length along each. */
export const crossings = (a: ReadonlyArray<V>, b: ReadonlyArray<V>): Array<Crossing> => {
  const out: Array<Crossing> = [],
    box = lineBox(b)
  if (!boxesMeet(lineBox(a), box)) return out
  const la = arcLengths(a),
    lb = arcLengths(b)
  for (let i = 0; i + 1 < a.length; i++) {
    const p = a[i]!,
      q = a[i + 1]!
    // A segment off b's box meets none of its; one cut where it meets b can end a hair short of it.
    if (Math.max(p.x, q.x) < box[0] - HAIR || Math.min(p.x, q.x) > box[2] + HAIR) continue
    if (Math.max(p.y, q.y) < box[1] - HAIR || Math.min(p.y, q.y) > box[3] + HAIR) continue
    for (let j = 0; j + 1 < b.length; j++) {
      const r = b[j]!,
        s = b[j + 1]!
      const ex = q.x - p.x,
        ey = q.y - p.y,
        fx = s.x - r.x,
        fy = s.y - r.y,
        den = ex * fy - ey * fx
      if (den === 0) continue
      const t = ((r.x - p.x) * fy - (r.y - p.y) * fx) / den,
        u = ((r.x - p.x) * ey - (r.y - p.y) * ex) / den
      if (t < 0 || t > 1 || u < 0 || u > 1) continue
      const x = p.x + ex * t,
        y = p.y + ey * t
      if (out.some((c) => Math.abs(c.x - x) < 0.05 && Math.abs(c.y - y) < 0.05)) continue
      out.push({
        x,
        y,
        sa: la[i]! + t * (la[i + 1]! - la[i]!),
        sb: lb[j]! + u * (lb[j + 1]! - lb[j]!),
      })
    }
  }
  return out
}

/**
 * The ends of polyline `a` (its first and last vertex) lying within `reach` of polyline `b`, square
 * to it between its ends (not past its first or last vertex), with the arc length along each, as
 * `crossings` gives a meeting.
 */
export const endsUnder = (
  a: ReadonlyArray<V>,
  b: ReadonlyArray<V>,
  reach: number,
): Array<Crossing> => {
  if (a.length < 2) return []
  const out: Array<Crossing> = []
  const lb = arcLengths(b)
  for (const [p, sa] of [
    [a[0]!, 0],
    [a.at(-1)!, arcLengths(a).at(-1)!],
  ] as const) {
    let best = reach * reach,
      sb: number | undefined
    for (let j = 0; j + 1 < b.length; j++) {
      const t = segT(p.x, p.y, b[j]!.x, b[j]!.y, b[j + 1]!.x, b[j + 1]!.y),
        d2 = segD2(p.x, p.y, b[j]!.x, b[j]!.y, b[j + 1]!.x, b[j + 1]!.y, t)
      if ((t <= 0 && j === 0) || (t >= 1 && j + 2 === b.length) || d2 > best) continue
      ;[best, sb] = [d2, lb[j]! + t * (lb[j + 1]! - lb[j]!)]
    }
    if (sb !== undefined) out.push({ x: p.x, y: p.y, sa, sb })
  }
  return out
}

/** Point and unit tangent at arc length `at` along a polyline with precomputed arc lengths. */
export const pointAt = (
  pts: ReadonlyArray<V>,
  s: ReadonlyArray<number>,
  at: number,
): { x: number; y: number; tx: number; ty: number } => {
  let i = 1
  while (i < pts.length - 1 && s[i]! < at) i++
  const a = pts[i - 1]!,
    b = pts[i]!,
    len = s[i]! - s[i - 1]! || 1
  const t = Math.max(0, Math.min(1, (at - s[i - 1]!) / len))
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    tx: (b.x - a.x) / len,
    ty: (b.y - a.y) / len,
  }
}
