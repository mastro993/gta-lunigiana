/**
 * A tunnel's bore as drawn: its dark walls along the whole tunnel, on its cross-section's sides
 * (`boreOf` in render/mouths/shapes, which its portals are sized to; a track's, `RAIL_HALF`), either side of the road or
 * the track, which render/lines and render/rail draw at the tunnel's floor. The walls stand under the hill, never out of
 * it: the terrain hides them, and they cast no shadow (the chunk's `buried` layer), as the hill over them casts none. The
 * earth section (render/underground), open while the player is in the tunnel, shows them as its lining. A building passage
 * has none: its house stands over its road.
 *
 * @module render/bores
 */
import { ROAD_LIFT } from "../sim/map/ground.ts"
import { MAP, type Road, roadClassOf } from "../sim/map/index.ts"
import { anchorOf } from "../sim/map/kinds.ts"
import type { Piece, Triangles } from "./geometry.ts"
import { terrainY, yOf } from "./ground.ts"
import { leftOf, mitre } from "./mitre.ts"
import { boreOf, UNDER } from "./mouths/shapes.ts"
import { PALETTE } from "./palette.ts"
import { RAIL_HALF, tracksBeside } from "./underground/rail-bore.ts"
import { ROOF } from "./underground/section.ts"

/** The walls reach this far under the road's surface, m. */
const FOOT = 0.3
/** The walls are cut into stretches of at most this length, m. */
const STEP = 2

/** A three-space point. */
type Point3 = readonly [number, number, number]

const hm = MAP.heightmap,
  { x: AX, y: AY } = anchorOf(hm)

/**
 * Where (as fractions of the way) the line from (x0, y0) to (x1, y1) crosses a fold of the terrain
 * mesh: the 4 m cells' sides and their south-west to north-east diagonals (`terrainZ`), between
 * which the terrain under it is straight.
 */
const foldsAlong = (x0: number, y0: number, x1: number, y1: number): Array<number> => {
  const out: Array<number> = []
  // Where u(t), from u0 to u1 along the line, crosses a whole number of cells.
  const cross = (u0: number, u1: number) => {
    if (u0 === u1) return
    for (let m = Math.ceil(Math.min(u0, u1)); m <= Math.floor(Math.max(u0, u1)); m++)
      out.push((m - u0) / (u1 - u0))
  }
  const i0 = (x0 - AX) / hm.cell,
    j0 = (y0 - AY) / hm.cell,
    i1 = (x1 - AX) / hm.cell,
    j1 = (y1 - AY) / hm.cell
  cross(i0, i1)
  cross(j0, j1)
  cross(i0 - j0, i1 - j1)
  return out
}

/** Road `road`'s bore walls (`walls`), on its cross-section's sides. */
export const borePiece = (road: Road): Piece =>
  walls(road, boreOf(road).half, ROAD_LIFT[roadClassOf(road)])

/** The walls (`walls`) of the railway tunnel the track `line` runs through, none between it and another track side by side with it. */
export const railBorePiece = (line: Line): Piece =>
  walls(line, RAIL_HALF, 0, (x, y, floor, ux, uy, side) => {
    const { left, right } = tracksBeside(x, y, floor, ux, uy)
    return (side === 1 ? left : right) !== undefined
  })

/** A tunnel's line: its points and their elevations. */
interface Line {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
}

/** Whether a tunnel has no wall on a side, 1 its left and −1 its right, of the point (x, y) of its line, its floor there `floor`, where it runs along (ux, uy). */
type Open = (x: number, y: number, floor: number, ux: number, uy: number, side: number) => boolean

/**
 * The walls of the tunnel along `line`, dark, `half` m either side of it, from FOOT under its floor
 * (`lift` over the line) up to ROOF over it, where the earth section cuts them, or UNDER the terrain over them where that is lower; none where the hill is
 * lower still, as over a road under a bridge, nor where `open` holds (`Open`). Each segment's wall is cut at most every STEP m, and
 * wherever its line crosses a fold of the terrain mesh, its top meets ROOF, or it runs out
 * under the ground, so its top runs straight between cuts under ground that is straight there: it
 * never stands out of the hill, between the cuts as at them. The stretches face the tunnel's inside and go into
 * the `buried` layer of the chunk of their middle on the centreline, so a chunk drawing some of the segments gets the
 * very triangles a whole build gives it.
 */
const walls = ({ pts, z }: Line, half: number, lift: number, open: Open = () => false): Piece => {
  return {
    pts,
    draw: (at, k0, k1) => {
      for (let k = k0; k <= k1 && k + 1 < z.length; k++) {
        const ax = pts[2 * k]!,
          ay = pts[2 * k + 1]!,
          dx = pts[2 * k + 2]! - ax,
          dy = pts[2 * k + 3]! - ay,
          length = Math.hypot(dx, dy) || 1,
          n = Math.ceil(length / STEP),
          [nx, ny] = leftOf(pts, k),
          from = mitre(pts, z.length, k),
          to = mitre(pts, z.length, k + 1)
        for (const side of [-1, 1]) {
          // The wall's ends, mitred: it meets the next segment's round a bend, with no gap on its outside.
          const x0 = ax + from[0] * half * side,
            y0 = ay + from[1] * half * side,
            x1 = ax + dx + to[0] * half * side,
            y1 = ay + dy + to[1] * half * side,
            outward: Point3 = [-nx * side, 0, ny * side],
            // How far along the segment each end stands, 0 … 1 or past it outside a bend.
            along = (x: number, y: number) => ((x - ax) * dx + (y - ay) * dy) / length ** 2,
            s0 = along(x0, y0),
            s1 = along(x1, y1)
          // A point t of the way along the segment on this side's wall: map x, y, the floor, how
          // far the terrain stands over the springing and over the wall's foot (UNDER under it), and
          // the wall's foot and top, render y.
          const wall = (t: number) => {
            const x = x0 + (x1 - x0) * t,
              y = y0 + (y1 - y0) * t,
              // The floor beside it, level past the segment's ends.
              beside = Math.min(1, Math.max(0, s0 + (s1 - s0) * t)),
              floor = yOf(z[k]! + (z[k + 1]! - z[k]!) * beside + lift),
              ground = terrainY(x, y) - UNDER
            return {
              t,
              x,
              y,
              over: ground - floor - ROOF,
              room: ground - floor + FOOT,
              bottom: floor - FOOT,
              top: Math.min(floor + ROOF, ground),
            }
          }
          const cuts = [
            ...Array.from({ length: n + 1 }, (_, j) => j / n),
            ...foldsAlong(x0, y0, x1, y1),
            ...[0, 1].map((s) => (s - s0) / (s1 - s0)).filter((t) => t > 0 && t < 1),
          ].sort((p, q) => p - q)
          let a = wall(0)
          for (const t of cuts) {
            if (t - a.t < 1e-9) continue
            const b = wall(t)
            // Between a and b the ground and the floor are straight: cut where the top meets the
            // springing or the wall runs out under the ground.
            const mids = [
              ...(a.over * b.over < 0 ? [a.t + ((b.t - a.t) * a.over) / (a.over - b.over)] : []),
              ...(a.room * b.room < 0 ? [a.t + ((b.t - a.t) * a.room) / (a.room - b.room)] : []),
            ].sort((p, q) => p - q)
            for (const c of [...mids.map(wall), b]) {
              const t = (a.t + c.t) / 2,
                mx = ax + dx * t,
                my = ay + dy * t
              if (open(mx, my, z[k]! + (z[k + 1]! - z[k]!) * t, ny, -nx, side)) {
                a = c
                continue
              }
              const sink = at(mx, my).buried,
                upA = a.top - a.bottom > 1e-6,
                upC = c.top - c.bottom > 1e-6
              const pa: Point3 = [a.x, a.bottom, -a.y],
                pc: Point3 = [c.x, c.bottom, -c.y],
                ta: Point3 = [a.x, a.top, -a.y],
                tc: Point3 = [c.x, c.top, -c.y]
              if (upA && upC) sink.face(pa, pc, tc, ta, outward, PALETTE.tunnelDark)
              else if (upA) facing(sink, pa, pc, ta, outward)
              else if (upC) facing(sink, pa, pc, tc, outward)
              a = c
            }
          }
        }
      }
    },
  }
}

/** The dark triangle a-b-c, wound so its front faces `outward` (as `Triangles.face` winds a quad). */
const facing = (tris: Triangles, a: Point3, b: Point3, c: Point3, outward: Point3): void => {
  const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]],
    [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]],
    front =
      (uy * vz - uz * vy) * outward[0] +
        (uz * vx - ux * vz) * outward[1] +
        (ux * vy - uy * vx) * outward[2] >=
      0,
    [p, q] = front ? [b, c] : [c, b]
  tris.tri(a[0], a[1], a[2], p[0], p[1], p[2], q[0], q[1], q[2], PALETTE.tunnelDark)
}
