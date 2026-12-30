/**
 * A wall, a fence or a hedge along a line of the map, as a piece the streamed world draws chunk by
 * chunk (render/city-walls, render/enclosures): bands one over another, each a box along the line
 * that follows the terrain under it, mitred at the line's corners.
 *
 * @module render/wall-line
 */
import type { Piece, Point3, Triangles } from "./geometry.ts"
import { terrainY } from "./ground.ts"

/** The most a corner's mitre widens the wall, times. */
const MITRE = 2

/** One band of a wall: a box `half` m either side of the line from `low` to `high` m over the terrain there, its sides and its top in their colours. */
interface Band {
  readonly half: number
  readonly low: number
  readonly high: number
  readonly side: number
  /** None leaves the top open: a rail too thin to show one. */
  readonly top?: number
}

/** What stands along a line: its bands, the longest stretch drawn straight, m, and what stands at each stretch's start. */
export interface WallLook {
  readonly bands: ReadonlyArray<Band>
  readonly step: number
  readonly post?: (tris: Triangles, x: number, y: number) => void
}

/** Whether a wall's line ends where it starts. */
const isRing = (pts: ReadonlyArray<number>): boolean =>
  pts[0] === pts.at(-2) && pts[1] === pts.at(-1)

/** From the line's vertex `k` to the left of a wall 1 m thick each way: square to the segments beside it, mitred between two (a ring's last and first too). */
const outAt = (pts: ReadonlyArray<number>, k: number): readonly [number, number] => {
  const left = (i: number): readonly [number, number] => {
    const dx = pts[2 * i + 2]! - pts[2 * i]!,
      dy = pts[2 * i + 3]! - pts[2 * i + 1]!,
      l = Math.hypot(dx, dy) || 1
    return [-dy / l, dx / l]
  }
  const last = pts.length / 2 - 2,
    ring = isRing(pts),
    a = left(k > 0 ? k - 1 : ring ? last : 0),
    b = left(k <= last ? k : ring ? 0 : last),
    mx = a[0] + b[0],
    my = a[1] + b[1],
    l = Math.hypot(mx, my)
  if (l < 1e-6) return b
  // cos of half the turn is l / 2: the mitre's length over the wall's half thickness is its inverse.
  const out = Math.min(MITRE, 2 / l) / l
  return [mx * out, my * out]
}

/** A point of the line, the terrain under it and the way to its left face. */
interface Station {
  readonly x: number
  readonly y: number
  readonly ground: number
  readonly ox: number
  readonly oy: number
}

/** Band `band`'s corner at `s`, on its `side` (1 left, −1 right), `h` m over the ground. */
const corner = (s: Station, band: Band, side: 1 | -1, h: number): Point3 => [
  s.x + side * band.half * s.ox,
  s.ground + h,
  -(s.y + side * band.half * s.oy),
]

/** The sides and the top of `band` between two stations, `(dx, dy)` the way from `a` to `b`. */
const stretch = (
  tris: Triangles,
  band: Band,
  a: Station,
  b: Station,
  dx: number,
  dy: number,
): void => {
  const at = (s: Station, side: 1 | -1, h: number) => corner(s, band, side, h),
    { low, high, side, top } = band
  tris.face(at(a, 1, low), at(b, 1, low), at(b, 1, high), at(a, 1, high), [-dy, 0, -dx], side)
  tris.face(at(a, -1, low), at(b, -1, low), at(b, -1, high), at(a, -1, high), [dy, 0, dx], side)
  if (top !== undefined)
    tris.face(at(a, -1, high), at(b, -1, high), at(b, 1, high), at(a, 1, high), [0, 1, 0], top)
}

/** The end of `band` at `s`, facing `(dx, dy)`. */
const end = (tris: Triangles, band: Band, s: Station, dx: number, dy: number): void => {
  const at = (side: 1 | -1, h: number) => corner(s, band, side, h)
  tris.face(
    at(1, band.low),
    at(-1, band.low),
    at(-1, band.high),
    at(1, band.high),
    [dx, 0, -dy],
    band.side,
  )
}

/** Which stretches of the segment (ax, ay)–(bx, by) stand, as shares of it from its start (`standing` in src/sim/breaches.ts). */
export type Spans = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
) => ReadonlyArray<readonly [number, number]>

/** The whole of a segment, for a wall nothing breaks. */
const WHOLE: ReadonlyArray<readonly [number, number]> = [[0, 1]]

/**
 * The piece of what stands along `pts` as `look`, in the solid layer: the stretches of each segment
 * `spans` says, read as it is drawn, the whole of it by default. A segment is cut in the same steps
 * whatever stands of it, each drawn in the chunk its middle lies in, so a gap changes only the steps
 * it reaches, and the chunks those lie in (`setBreaches` in render/pieces).
 */
export const wallLinePiece = (
  pts: ReadonlyArray<number>,
  { bands, step, post }: WallLook,
  spans: Spans = () => WHOLE,
): Piece => ({
  pts,
  draw: (at, k0, k1) => {
    const last = pts.length / 2 - 2,
      ring = isRing(pts)
    for (let k = Math.max(0, k0); k <= Math.min(last, k1); k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        dx = pts[2 * k + 2]! - ax,
        dy = pts[2 * k + 3]! - ay,
        length = Math.hypot(dx, dy) || 1,
        square = [-dy / length, dx / length] as const
      const station = (t: number): Station => {
        const x = ax + dx * t,
          y = ay + dy * t,
          [ox, oy] = t === 0 ? outAt(pts, k) : t === 1 ? outAt(pts, k + 1) : square
        return { x, y, ground: terrainY(x, y), ox, oy }
      }
      const n = Math.max(1, Math.ceil(length / step))
      for (const [t0, t1] of spans(ax, ay, ax + dx, ay + dy)) {
        const start = Math.floor(t0 * n)
        let from = station(t0)
        for (let j = start; j < n && j / n < t1; j++) {
          const t = Math.min(t1, (j + 1) / n),
            to = station(t),
            mid = (j + 0.5) / n,
            tris = at(ax + dx * mid, ay + dy * mid).solid
          for (const band of bands) {
            stretch(tris, band, from, to, dx, dy)
            // Its ends: where the line stops or is broken; a ring has none.
            if (j === start && (t0 > 0 || (!ring && k === 0))) end(tris, band, from, -dx, -dy)
            if (t === t1 && (t1 < 1 || (!ring && k === last))) end(tris, band, to, dx, dy)
          }
          post?.(tris, from.x, from.y)
          if (t === t1 && (t1 < 1 || k === last)) post?.(tris, to.x, to.y)
          from = to
        }
      }
    }
  },
})
