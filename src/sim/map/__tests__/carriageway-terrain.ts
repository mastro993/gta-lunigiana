// Where a built map's terrain stands over a road's carriageway: every at-grade road's segment, its
// carriageway (w / 2 either side of its line) clipped against each triangle of the terrain's mesh
// (each 4 m cell split along its south-west to north-east diagonal, `terrainZ` in ground-model.ts),
// the terrain compared at each corner of every piece with the road's level there, as it ships. The
// mesh and the road's profile are both linear over a piece, so the worst of a piece is at one of its
// corners: the check misses no point of the carriageway.
import { Ops } from "@typeonce/ritmo-math"

import { latticeGround } from "../../../tools/build-ground.ts"
import { clipConvex, MESH_TRIANGLES } from "../../../tools/carriageway-lid.ts"
import type { JoinedMap } from "../../../tools/map-file.ts"
import { RAIL_TOL } from "../../../tools/rail-bed.ts"
import { segDist2 } from "../../collide.ts"
import { addToBuckets, bucketItems, emptyBuckets } from "../buckets.ts"
import type { Road } from "../index.ts"

/** A road at grade: on the terrain, its surface never under it (`roadZ` in ground-model.ts). Paths and steps follow the terrain. */
export const atGradeRoad = (r: Pick<Road, "cls" | "bridge" | "tunnel">): boolean =>
  r.bridge !== true && r.tunnel !== true && r.cls !== "path" && r.cls !== "steps"

/** The terrain over a road's level at a point of its carriageway: its road, the point and how far over, m. */
export interface Rise {
  readonly id: number
  readonly cls: string
  readonly w: number
  readonly x: number
  readonly y: number
  readonly rise: number
}

/**
 * A segment of an at-grade way, from (ax, ay) at za to (bx, by) at zb: a road's carriageway's
 * half-width (a rail's 0), and how far a rail's shipped profile may lie under the bed the build
 * levelled to the one it fitted (`tol`, its samples kept within RAIL_TOL, and ROUNDING).
 */
interface Segment {
  readonly road: number
  readonly ax: number
  readonly ay: number
  readonly bx: number
  readonly by: number
  readonly za: number
  readonly zb: number
  readonly half: number
  readonly tol: number
}

/** Buckets the ways are looked up in, m. */
const BUCKET = 16

/** The elevations' rounding, m: the nodes and a rail's profile ship in decimetres, each up to 0.05 m off. */
const ROUNDING = 0.1

/** Whether segment a-b runs through the square of half-side `half` round (x, y) (Liang–Barsky): half-side `cell` is a node's four cells. */
const runsThrough = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  x: number,
  y: number,
  half: number,
): boolean => {
  const dx = bx - ax,
    dy = by - ay
  let t0 = 0,
    t1 = 1
  for (const [q, r] of [
    [-dx, ax - x + half],
    [dx, x + half - ax],
    [-dy, ay - y + half],
    [dy, y + half - ay],
  ] as const) {
    if (q === 0) {
      if (r < 0) return false
    } else if (q < 0) t0 = Math.max(t0, r / q)
    else t1 = Math.min(t1, r / q)
  }
  return t0 <= t1
}

/**
 * Each at-grade road's worst point where the terrain stands more than `over` m over what it may
 * inside the road's carriageway, by road. Each corner of the mesh triangle under a point may stand
 * at the road's segment's level carried on along its line to beside the corner, or at the level of
 * an at-grade rail whose centreline runs in one of the node's cells: the rail bed keeps the track's
 * cells (`railBed` in rail-bed.ts), where a road passes a rail bridge's end or runs beside its
 * embankment, and the carriageways leave them (`lidCarriageways` in carriageway-lid.ts). Only the
 * points on the grid are judged, where the mesh is drawn (a road that runs on a metre or two past
 * the map's bounds reads the edge's nodes there, beyond the play area), and of them only the
 * `inside` ones, when given.
 */
export const terrainOverCarriageways = (
  map: Pick<JoinedMap, "roads" | "rail" | "heightmap">,
  over: number,
  inside: (x: number, y: number) => boolean = () => true,
): Array<Rise> => {
  const hm = map.heightmap,
    { cell, cols, rows } = hm,
    AX = hm.ax ?? hm.x0,
    AY = hm.ay ?? hm.y0,
    oi = Math.round((AX - hm.x0) / cell),
    oj = Math.round((AY - hm.y0) / cell),
    X1 = hm.x0 + (cols - 1) * cell,
    Y1 = hm.y0 + (rows - 1) * cell
  const { terrainZ } = latticeGround(hm, (n) => hm.data[n]!)
  const segments: Array<Segment> = [],
    buckets = emptyBuckets<Segment>(BUCKET)
  const add = (
    road: number,
    line: { readonly pts: ReadonlyArray<number>; readonly z: ReadonlyArray<number> },
    w: number,
    tol: number,
  ) => {
    for (let i = 0; i + 1 < line.z.length; i++) {
      const s: Segment = {
        road,
        ax: line.pts[2 * i]!,
        ay: line.pts[2 * i + 1]!,
        bx: line.pts[2 * i + 2]!,
        by: line.pts[2 * i + 3]!,
        za: line.z[i]!,
        zb: line.z[i + 1]!,
        half: w / 2,
        tol: tol + ROUNDING,
      }
      if (road >= 0) {
        segments.push(s)
        continue
      }
      addToBuckets(
        buckets,
        s,
        Math.min(s.ax, s.bx) - cell,
        Math.min(s.ay, s.by) - cell,
        Math.max(s.ax, s.bx) + cell,
        Math.max(s.ay, s.by) + cell,
      )
    }
  }
  map.roads.forEach((r, road) => {
    if (atGradeRoad(r)) add(road, r, r.w, 0)
  })
  for (const r of map.rail) if (r.bridge !== true && r.tunnel !== true) add(-1, r, 0, RAIL_TOL)
  /**
   * The level of the rail `s` at its point nearest (x, y), lifted by as much as the terrain on its
   * line there stands over it, up to its `tol`.
   */
  const levelOf = (s: Segment, x: number, y: number): number => {
    const { t } = segDist2(x, y, s.ax, s.ay, s.bx, s.by)
    const z = s.za + (s.zb - s.za) * t
    return (
      z +
      Math.min(Math.max(terrainZ(s.ax + (s.bx - s.ax) * t, s.ay + (s.by - s.ay) * t) - z, 0), s.tol)
    )
  }
  /**
   * The level of `s` carried on along its line to beside (x, y), past its ends too: linear over the
   * plane, as the mesh is over a triangle, so its corners' excess over it weighs into a point's.
   */
  const lineLevel = (s: Segment, x: number, y: number): number => {
    const dx = s.bx - s.ax,
      dy = s.by - s.ay
    return s.za + ((s.zb - s.za) * ((x - s.ax) * dx + (y - s.ay) * dy)) / (dx * dx + dy * dy)
  }
  /** The highest level of the rail whose line runs in a cell of the node at (x, y), by node. */
  const held = new Map<number, number>()
  const heldAt = (n: number, x: number, y: number): number => {
    let best = held.get(n)
    if (best === undefined) {
      best = -Infinity
      for (const s of bucketItems(buckets, Math.floor(x / BUCKET), Math.floor(y / BUCKET)))
        if (runsThrough(s.ax, s.ay, s.bx, s.by, x, y, cell)) best = Math.max(best, levelOf(s, x, y))
      held.set(n, best)
    }
    return best
  }
  const worst = new Map<number, Rise>()
  for (const s of segments) {
    const dx = s.bx - s.ax,
      dy = s.by - s.ay,
      len = Ops.hypot(dx, dy)
    if (len === 0) continue
    const nx = (-dy / len) * s.half,
      ny = (dx / len) * s.half
    // The carriageway's rectangle, in cells from the anchor.
    const rect = [
      s.ax + nx,
      s.ay + ny,
      s.bx + nx,
      s.by + ny,
      s.bx - nx,
      s.by - ny,
      s.ax - nx,
      s.ay - ny,
    ].map((c, k) => (c - (k % 2 === 0 ? AX : AY)) / cell)
    const us = rect.filter((_, k) => k % 2 === 0),
      vs = rect.filter((_, k) => k % 2 === 1)
    for (let fi = Math.floor(Math.min(...us)); fi <= Math.floor(Math.max(...us)); fi++)
      for (let fj = Math.floor(Math.min(...vs)); fj <= Math.floor(Math.max(...vs)); fj++) {
        const local = rect.map((c, k) => c - (k % 2 === 0 ? fi : fj))
        for (const { edges, corners } of MESH_TRIANGLES) {
          let piece = local
          for (const f of edges) if (piece.length > 0) piece = clipConvex(piece, f)
          if (piece.length === 0) continue
          const excess = corners.map(([di, dj]) => {
            const i = Math.min(cols - 1, Math.max(0, fi + di + oi)),
              j = Math.min(rows - 1, Math.max(0, fj + dj + oj)),
              n = j * cols + i,
              x = AX + (fi + di) * cell,
              y = AY + (fj + dj) * cell
            return hm.data[n]! / 10 - Math.max(lineLevel(s, x, y), heldAt(n, x, y))
          })
          for (let k = 0; k < piece.length; k += 2) {
            const u = piece[k]!,
              v = piece[k + 1]!,
              x = AX + (fi + u) * cell,
              y = AY + (fj + v) * cell
            const rise = corners.reduce(
              (sum, [, , weight], c) => sum + weight(u, v) * excess[c]!,
              0,
            )
            if (rise <= over || rise <= (worst.get(s.road)?.rise ?? -Infinity)) continue
            if (x < hm.x0 || x > X1 || y < hm.y0 || y > Y1 || !inside(x, y)) continue
            const r = map.roads[s.road]!
            worst.set(s.road, { id: r.id, cls: r.cls, w: r.w, x, y, rise })
          }
        }
      }
  }
  return [...worst.values()]
}
