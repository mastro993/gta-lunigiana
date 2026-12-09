/**
 * Each river and stream as a channel: per vertex its bed, its grade and the two coefficients that
 * turn the catchment's discharge per km² (`specificDischarge`) into the water's depth and mean
 * speed there. The channel is as wide as the water (`Water.w`), and where a river polygon draws it
 * wider (`Water.span`, per vertex) the depth and the speed read that width; its bed is the terrain drawn under
 * its centreline, which the map build carves `depth`/2 under the built surface `z` (the 4 m terrain
 * lies up to 0.8 m off that under the narrow streams), except under an at-grade road, where it
 * stays `depth`/2 under the culvert's dip, and under the track, out to the water's own reach past
 * the rail bed's edge, where it is no higher than that nor `depth` under the rail bed (the stream
 * runs through the track's culvert or under its deck, not over the rail bed the map build lays
 * across it nor up the bank it raises beside it). Depth and speed follow Manning's equation with
 * Jarrett's roughness for high-gradient streams (1984, J. Hydraulic Eng. 110:1519): n = 0.39 S^0.38
 * R^−0.16, fitted on 21 Colorado mountain streams of grade 0.2–5.2 %; for a wide channel (R ≈ the
 * depth h) Q = w h^1.83 S^0.12 / 0.39.
 *
 * @module water/channel
 */
import { Ops } from "@typeonce/ritmo-math"

import { segDist2, staticGrid } from "../collide.ts"
import { atGrade, terrainZ } from "../map/ground.ts"
import { MAP, type Water } from "../map/index.ts"
import { PLAIN, reachOf, TRACK } from "../map/kinds.ts"

/** Jarrett's n = 0.39 S^0.38 R^−0.16 folded into Manning's V = R^(2/3) S^(1/2) / n: V = R^DEPTH S^GRADE / ROUGH. */
const ROUGH = 0.39,
  DEPTH = 2 / 3 + 0.16,
  GRADE = 0.5 - 0.38
/** The grades Jarrett fitted: flatter reaches (a pond behind a culvert) and steeper ones (step pools) are held to them. */
const GRADES = { min: 0.002, max: 0.052 } as const
/** An at-grade road stands at least this far over the terrain under it, m (the lowest `ROAD_LIFT`, a path's 0.06 m). */
const ON_ROAD = 0.03
/** Half-width of the grade window along the water, m: bridge caps and culvert dips are local. */
const GRADE_WINDOW = 40
/** The 30 years' highest flow of the model's weather, m³/s per km² (357 m³/s at the Soliera gauge, 208 km²): the track's culverts carry it. */
const FLOOD = 1.72
/** How far under the rail's centreline its bed's edge, 2 m off it, stands at most, m (the 99th percentile of the track on the ground: 0.31 m). */
const SHOULDER = 0.3

/** Every segment of track on the ground or on a bridge (`MAP.rail`; a tunnel's runs deep under the stream), flat (ax, ay, bx, by, its bed's z at a, at b). */
const track = MAP.rail.flatMap((piece) =>
  piece.tunnel === true
    ? []
    : Array.from({ length: piece.pts.length / 2 - 1 }, (_, k) => [
        ...piece.pts.slice(2 * k, 2 * k + 4),
        piece.z[k]!,
        piece.z[k + 1]!,
      ]).flat(),
)
const trackNear = staticGrid(
  track.length / 6,
  (i) => [
    Math.min(track[6 * i]!, track[6 * i + 2]!),
    Math.min(track[6 * i + 1]!, track[6 * i + 3]!),
    Math.max(track[6 * i]!, track[6 * i + 2]!),
    Math.max(track[6 * i + 1]!, track[6 * i + 3]!),
  ],
  32,
)
/** The lowest rail bed (m a.s.l.) of the track whose centreline passes within `reach` of (x, y); undefined where none does. */
const railBedNear = (x: number, y: number, reach: number): number | undefined => {
  let low: number | undefined
  trackNear(x - reach, y - reach, x + reach, y + reach, (i) => {
    const { d2, t } = segDist2(
      x,
      y,
      track[6 * i]!,
      track[6 * i + 1]!,
      track[6 * i + 2]!,
      track[6 * i + 3]!,
    )
    if (d2 > reach * reach) return
    const z = track[6 * i + 4]! + (track[6 * i + 5]! - track[6 * i + 4]!) * t
    if (low === undefined || z < low) low = z
  })
  return low
}

/** Depth (m) and mean speed (m/s) at a vertex are `stage` × q^STAGE and `speed` × q^SPEED, q the discharge per km² (m³/s). */
export const STAGE = 1 / (1 + DEPTH),
  SPEED = 1 - STAGE

/**
 * The sea's level, m a.s.l.: its still water's (`Area.level` 0), and the least a river stands at
 * where its bed lies under it, as the sea holds it up at its mouth.
 */
export const SEA_LEVEL = 0

/** How far a river over a bed at `bed` m a.s.l. stands over it at least, m: up to the sea's level where the bed lies under it (`SEA_LEVEL`), else 0. */
export const heldBySea = (bed: number): number => Math.max(0, SEA_LEVEL - bed)

/** One water piece as a channel, per vertex. */
export interface Channel {
  /** The surface's fall over ±GRADE_WINDOW m, as a share (0.01 = 1 %). */
  readonly grade: Float64Array
  /** The bed under the centreline, m a.s.l. */
  readonly bed: Float64Array
  /** Depth (m) at 1 m³/s per km²: `stage` × q^STAGE. */
  readonly stage: Float64Array
  /** Mean speed (m/s) at 1 m³/s per km²: `speed` × q^SPEED. */
  readonly speed: Float64Array
}

/** Linear interpolation of per-vertex `z` at arc length `at`, given ascending arc lengths `s`. */
const zAlong = (s: Float64Array, z: ArrayLike<number>, at: number): number => {
  let lo = 0,
    hi = s.length - 1
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1
    if (s[mid]! <= at) lo = mid
    else hi = mid
  }
  const span = s[hi]! - s[lo]!
  return span > 0 ? z[lo]! + ((z[hi]! - z[lo]!) * (at - s[lo]!)) / span : z[lo]!
}

/**
 * The bed of `water` under its centreline per vertex (m a.s.l.): the terrain drawn there, `depth`/2
 * under the culvert's dip under an at-grade road or under ground standing more than `depth`/2 over
 * the water's surface (the carve's own gravel stands at most `depth`/4 over it: a road's fill over
 * the channel, or the bank the 4 m grid reads under a narrow stream's line, 9 of Lunigiana's 1,164
 * such vertices lying 13–506 m from any road or track), and under the track no higher than that
 * nor the deeper of `depth` and the record flood's (`FLOOD`, and the 0.3 m the bed's edge stands under its centreline) under the rail bed. It reads the
 * terrain along the whole water, so the build bakes it into the map (`Water.floor`), which
 * `channelOf` reads; `bake.map-test.ts` checks it is current. A stream beside a road on the plain
 * below Arcola (373093516) ran under the road's fill, its bed that fill 1.2–2.5 m over its surface,
 * and a spate stood on the verge of the 6 m bridge 373320292 over it. A ditch by Luni station
 * (503040141) drains 4.4 km², 2 m wide: its record flood stands 1.87 m deep, 0.5 m over its culvert
 * `depth` (1 m) under the rail bed, and stood on the track.
 * On the plain (`PLAIN`) the 4 m grid holds a narrow channel up to 0.8 m off its surface, so a bed
 * read off it rose downstream by up to 0.5 m: where the surface falls (a dip under a road or a
 * bridge, and the way back up, are left as they are) no bed stands over the one upstream of it,
 * and the water falls to the sea in a spate as at the mean flow, where its level is the bed's
 * plus the depth.
 */
export const bedOf = (water: Water | Omit<Water, "floor">): Array<number> => {
  const { pts, z } = water,
    // A vertex this near a track's centreline holds water out onto its rail bed.
    nearTrack = TRACK + reachOf(water),
    { stage } = stagesOf(water)
  // The vertices whose bed is the terrain's, where the surface is not in a dip: a bed set by a
  // culvert under a road or a deck, or by the rail, is theirs, and so is a dip's, where the surface
  // stands over a later vertex's: the least bed upstream is not.
  const free = z.map(() => true)
  let highest = -Infinity
  for (let i = z.length - 1; i >= 0; i--) {
    free[i] = highest <= z[i]!
    highest = Math.max(highest, z[i]!)
  }
  const bed = Array.from(z, (zi, i) => {
    const x = pts[2 * i]!,
      y = pts[2 * i + 1]!,
      under = terrainZ(x, y)
    const culvert = atGrade(x, y) > under + ON_ROAD || under > zi + water.depth / 2
    const rail = railBedNear(x, y, nearTrack)
    if (culvert || rail !== undefined) free[i] = false
    const bed = culvert ? zi - water.depth / 2 : under
    return rail === undefined
      ? bed
      : Math.min(
          bed,
          zi - water.depth / 2,
          rail - Math.max(water.depth, stage[i]! * Ops.pow(FLOOD, STAGE) + SHOULDER),
        )
  })
  let least = Infinity
  z.forEach((zi, i) => {
    if (zi < PLAIN && free[i]) bed[i] = least = Math.min(bed[i]!, least)
  })
  return bed
}

/** The grade (the surface's fall over ±GRADE_WINDOW m, as a share) and the depth at 1 m³/s per km² (`stage` × q^STAGE) of `water` per vertex, over its flow width: `Water.span`, else `w`. */
const stagesOf = ({ pts, z, w, area, span }: Omit<Water, "floor">) => {
  const n = pts.length / 2
  const s = new Float64Array(n)
  for (let i = 1; i < n; i++)
    s[i] = s[i - 1]! + Ops.hypot(pts[2 * i]! - pts[2 * i - 2]!, pts[2 * i + 1]! - pts[2 * i - 1]!)
  const total = s[n - 1]!
  const grade = Float64Array.from(s, (at) => {
    const lo = Math.max(0, at - GRADE_WINDOW),
      hi = Math.min(total, at + GRADE_WINDOW)
    return hi > lo ? Math.abs(zAlong(s, z, lo) - zAlong(s, z, hi)) / (hi - lo) : 0
  })
  const stage = Float64Array.from(grade, (g, i) => {
    const held = Math.min(GRADES.max, Math.max(GRADES.min, g))
    return Ops.pow((ROUGH * area[i]!) / ((span?.[i] ?? w) * Ops.pow(held, GRADE)), STAGE)
  })
  return { grade, stage }
}

/** The channel of `water`: grades over ±GRADE_WINDOW m of its surface, its bed (baked: `bedOf`), and its depth and speed per unit discharge. */
export const channelOf = (water: Water): Channel => {
  const { grade, stage } = stagesOf(water)
  return {
    grade,
    bed: Float64Array.from(water.floor),
    stage,
    speed: Float64Array.from(stage, (k, i) =>
      k > 0 ? water.area[i]! / ((water.span?.[i] ?? water.w) * k) : 0,
    ),
  }
}
