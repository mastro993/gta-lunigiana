// The walls along a building passage's floor where the ground past its edge falls a level. A passage
// (OSM `tunnel=building_passage`) holds its road's level out to its walkers' reach (`footReach`),
// as a bore's floor does, but no bore's walls stand along it (bore-walls.ts): its house's walls do,
// and OSM draws its way on a metre or two past the house. There the floor stood in the air, 5 m over
// the stream's bank beside Via Borgo Lucido's bridge in Gragnola (700763260), and a walker fleeing
// along it stepped off its side. A wall stands on the floor's edge, its outline round its segments
// and its ends, at the floor's level, wherever the footing just past it lies more than a level
// under it, so that whoever is on that lower ground never meets it. Where a way goes on at the
// floor's level, or the ground past it lies within a level of it, none stands: a walker steps off
// there as off any road.
import { Ops } from "@typeonce/ritmo-math"

import { segDist2 } from "../sim/collide.ts"
import type { Ground } from "../sim/map/ground-model.ts"
import { footReach, ONE_LEVEL } from "../sim/map/kinds.ts"
import type { RoadF } from "./features.ts"
import { LEVEL_STEP, pushLevelled, runs } from "./wall-pieces.ts"
import type { Levelled } from "./walls.ts"

/** What the walls read of the game's ground: the footing at a point, and a road's surface. */
export type EdgeGround = Pick<Ground, "footZ" | "roadLevel">

/**
 * How far past the floor's edge the footing beyond it is read, m: where a walker stepping off it lands, a running step (0.075 m)
 * past the outline's points, which lie within 0.07 m of the edge (rounded to 0.1 m). Read 0.4 m out, the ground beside Cesena's
 * passage 1442543982 lay 1.88 m under its floor, yet 2.31 m under it where a walker stepped off.
 */
const OUT = 0.1
/** A point of the outline this far (m) inside the floor of another of its segments is inside the floor: the inside of a bend, a vertex's round end along the next segment. */
const SLACK = 0.15
/** The round end at each vertex is drawn in chords of this angle, rad: under 1% of the 3.8 m reach of a 5 m street. */
const ARC = Math.PI / 12

/**
 * The walls along the floors of `roads`' building passages (`lines` their shipped lines, by index) on `ground`: on each floor's edge,
 * `footReach` either side of its segments and round each vertex, where the footing OUT m past it lies more than ONE_LEVEL (and the
 * levels' rounding, LEVEL_STEP) under the floor; each at the floor's level there.
 */
export const passageEdges = (
  ground: EdgeGround,
  roads: ReadonlyArray<RoadF>,
  lines: ReadonlyArray<{ readonly pts: ReadonlyArray<number> }>,
): Levelled => {
  const walls: Array<number> = [],
    levels: Array<number> = []
  roads.forEach((r, i) => {
    if (r.tunnel !== true || r.passage !== true) return
    const { pts } = lines[i]!,
      reach = footReach(r.cls, r.w),
      floor = (x: number, y: number) => ground.roadLevel(i, x, y) ?? Number.NaN
    /**
     * Whether the floor's edge at (x, y) stands over a fall of more than a level: the footing past it, away from the nearest point
     * of the line. Round a vertex (`round`) only where that point is a vertex: past a segment's side the side's own wall stands.
     */
    const overFall = (x: number, y: number, round: boolean): boolean => {
      let best = Infinity,
        nx = 0,
        ny = 0,
        atVertex = false
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const ax = pts[k]!,
          ay = pts[k + 1]!,
          bx = pts[k + 2]!,
          by = pts[k + 3]!,
          { d2, t } = segDist2(x, y, ax, ay, bx, by)
        if (d2 < best)
          [best, nx, ny, atVertex] = [
            d2,
            x - (ax + (bx - ax) * t),
            y - (ay + (by - ay) * t),
            t <= 0 || t >= 1,
          ]
      }
      const d = Math.sqrt(best),
        level = floor(x, y)
      if (d < reach - SLACK || d === 0 || (round && !atVertex) || Number.isNaN(level)) return false
      return (
        level - ground.footZ(x + (nx / d) * OUT, y + (ny / d) * OUT, level) > ONE_LEVEL + LEVEL_STEP
      )
    }
    const sides: Array<ReadonlyArray<number>> = [],
      rounds: Array<ReadonlyArray<number>> = []
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k]!,
        ay = pts[k + 1]!,
        bx = pts[k + 2]!,
        by = pts[k + 3]!,
        len = Math.hypot(bx - ax, by - ay)
      if (len === 0) continue
      const px = (-(by - ay) / len) * reach,
        py = ((bx - ax) / len) * reach
      sides.push([ax + px, ay + py, bx + px, by + py], [bx - px, by - py, ax - px, ay - py])
    }
    for (let k = 0; k + 1 < pts.length; k += 2) {
      const ring: Array<number> = []
      for (let a = 0; a <= 2 * Math.PI + 1e-9; a += ARC)
        ring.push(pts[k]! + Ops.cos(a) * reach, pts[k + 1]! + Ops.sin(a) * reach)
      rounds.push(ring)
    }
    for (const [lines, round] of [
      [sides, false],
      [rounds, true],
    ] as const)
      for (const line of lines)
        pushLevelled(
          walls,
          levels,
          runs(line, (x, y) => (overFall(x, y, round) ? 0 : -1)),
          floor,
        )
  })
  return { walls, levels }
}
