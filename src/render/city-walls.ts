/**
 * The city walls (a town's walls, a fortress's ring) as pieces the streamed world draws chunk by
 * chunk: a wall of stone along its line, its top `height` over the terrain there, its foot sunk
 * under it. And whether one stands across a sight line, for the see-through cut (render/sightline).
 *
 * @module render/city-walls
 */
import { type Barrier } from "../sim/map/index.ts"
import { tilesOver, tileVectors } from "../sim/map/tiles.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import type { Piece, Point3, Triangles } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { PALETTE } from "./palette.ts"

/** Half a wall's thickness, m: a person's radius, so someone against the collision wall on its line stands against its face. */
const HALF = PERSON_RADIUS
/** How far the wall's foot goes under the terrain on its line, m: a face stands over a slope of 70° yet. */
const SUNK = 1
/** The longest stretch drawn with a straight top, m: the terrain's cells are 4 m. */
const STEP = 2
/** The most a corner's mitre widens the wall, times. */
const MITRE = 2

/** Whether a wall's line ends where it starts. */
const isRing = (pts: ReadonlyArray<number>): boolean =>
  pts[0] === pts.at(-2) && pts[1] === pts.at(-1)

/** From the line's vertex `k` to its left face, m: square to the segments beside it, mitred between two (a ring's last and first too). */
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
  if (l < 1e-6) return [b[0] * HALF, b[1] * HALF]
  // cos of half the turn is l / 2: the mitre's length over the wall's half thickness is its inverse.
  const out = (HALF * Math.min(MITRE, 2 / l)) / l
  return [mx * out, my * out]
}

/** A wall's section across its line at map (x, y): its left and right foot, then its left and right top. */
type Section = readonly [Point3, Point3, Point3, Point3]

const sectionAt = (x: number, y: number, ox: number, oy: number, height: number): Section => {
  const ground = terrainY(x, y),
    corner = (side: 1 | -1, h: number): Point3 => [x + side * ox, ground + h, -(y + side * oy)]
  return [corner(1, -SUNK), corner(-1, -SUNK), corner(1, height), corner(-1, height)]
}

/** The faces and the top between two sections, `(dx, dy)` the way from `a` to `b`. */
const stretch = (tris: Triangles, a: Section, b: Section, dx: number, dy: number): void => {
  const hex = PALETTE.stoneMid
  tris.face(a[0], b[0], b[2], a[2], [-dy, 0, -dx], hex)
  tris.face(a[1], b[1], b[3], a[3], [dy, 0, dx], hex)
  tris.face(a[3], b[3], b[2], a[2], [0, 1, 0], hex)
}

/** City wall `wall`'s piece, in the solid layer. */
export const cityWallPiece = ({ pts, height = 0 }: Barrier): Piece => ({
  pts,
  draw: (at, k0, k1) => {
    const last = pts.length / 2 - 2,
      ring = isRing(pts)
    for (let k = Math.max(0, k0); k <= Math.min(last, k1); k++) {
      const ax = pts[2 * k]!,
        ay = pts[2 * k + 1]!,
        dx = pts[2 * k + 2]! - ax,
        dy = pts[2 * k + 3]! - ay,
        length = Math.hypot(dx, dy),
        n = Math.max(1, Math.ceil(length / STEP)),
        square = [(-dy / (length || 1)) * HALF, (dx / (length || 1)) * HALF] as const
      const section = (j: number): Section => {
        const [ox, oy] = j === 0 ? outAt(pts, k) : j === n ? outAt(pts, k + 1) : square
        return sectionAt(ax + (dx * j) / n, ay + (dy * j) / n, ox, oy, height)
      }
      let from = section(0)
      for (let j = 0; j < n; j++) {
        const to = section(j + 1),
          tris = at(ax + (dx * (j + 0.5)) / n, ay + (dy * (j + 0.5)) / n).solid
        stretch(tris, from, to, dx, dy)
        // The wall's two ends, at a gate or where OSM's line stops; a ring has none.
        if (!ring && k === 0 && j === 0)
          tris.face(from[0], from[1], from[3], from[2], [-dx, 0, dy], PALETTE.stoneMid)
        if (!ring && k === last && j === n - 1)
          tris.face(to[0], to[1], to[3], to[2], [dx, 0, -dy], PALETTE.stoneMid)
        from = to
      }
    }
  },
})

/** A line in the map's frame: at `t` along, (x + dx t, y + dy t) at render height h + dh t. */
interface Line {
  readonly x: number
  readonly y: number
  readonly h: number
  readonly dx: number
  readonly dy: number
  readonly dh: number
}

/** Whether `line` crosses a city wall, between its foot and its top, short of `reach` along; it reads the tiles under that stretch. */
export const crossesCityWall = ({ x, y, h, dx, dy, dh }: Line, reach: number): boolean => {
  const ex = x + dx * reach,
    ey = y + dy * reach
  for (const key of tilesOver(Math.min(x, ex), Math.min(y, ey), Math.max(x, ex), Math.max(y, ey)))
    for (const { kind, height = 0, pts } of tileVectors(key).barriers.items) {
      if (kind !== "city_wall") continue
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const ax = pts[k]! - x,
          ay = pts[k + 1]! - y,
          sx = pts[k + 2]! - pts[k]!,
          sy = pts[k + 3]! - pts[k + 1]!,
          across = dx * sy - dy * sx,
          t = (ax * sy - ay * sx) / across,
          u = (ax * dy - ay * dx) / across
        // Parallel to the wall, `t` and `u` are no numbers and nothing is met.
        if (!(t > 0 && t <= reach && u >= 0 && u <= 1)) continue
        const over = h + dh * t - terrainY(x + dx * t, y + dy * t)
        if (over > -SUNK && over < height) return true
      }
    }
  return false
}
