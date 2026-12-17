// Where terrain stands over the profile of the roads at grade of a built map (issue #211): the
// measure behind road-edges.map-test.ts.
import { Ops } from "@typeonce/ritmo-math"

import { BLEND } from "../../../tools/grid-claims.ts"
import { ROAD_PASSES } from "../../../tools/profiles.ts"
import type { Road } from "../index.ts"

/** The classes the road passes profile: a path's or steps' profile follows the terrain by construction. */
const PROFILED: ReadonlySet<string> = new Set(ROAD_PASSES.flatMap((p) => p.classes))

/** Metres between the cross-sections along a road, and between the points across each. */
const ALONG = 1,
  ACROSS = 0.5

/** The map's elevations are rounded to 0.1 m (nodes and profiles alike): the most terrain may stand over a profile. */
export const ROUNDING = 0.1

/** Metres between the points that stand for a road in the index of neighbours, and its buckets' side. */
const STEP = 2,
  BUCKET = 32

/**
 * Whether a point lies within reach of another road: closer than that road's half-width and the blend
 * (the grid there takes the other road's claims, and where its rank wins, its level, not this road's).
 */
const neighbours = (roads: ReadonlyArray<Road>) => {
  const buckets = new Map<string, Array<{ id: number; x: number; y: number; reach: number }>>()
  const key = (x: number, y: number) => `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)}`
  for (const r of roads) {
    if (r.tunnel === true) continue
    const reach = r.w / 2 + BLEND + STEP / 2
    for (let k = 0; k + 1 < r.z.length; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        dx = r.pts[2 * k + 2]! - ax,
        dy = r.pts[2 * k + 3]! - ay,
        n = Math.max(1, Math.ceil(Ops.hypot(dx, dy) / STEP))
      for (let i = 0; i <= n; i++) {
        const x = ax + (dx * i) / n,
          y = ay + (dy * i) / n,
          b = key(x, y)
        let list = buckets.get(b)
        if (list === undefined) buckets.set(b, (list = []))
        list.push({ id: r.id, x, y, reach })
      }
    }
  }
  return (id: number, x: number, y: number): boolean => {
    const bx = Math.floor(x / BUCKET),
      by = Math.floor(y / BUCKET)
    for (let j = by - 1; j <= by + 1; j++)
      for (let i = bx - 1; i <= bx + 1; i++)
        for (const p of buckets.get(`${i},${j}`) ?? [])
          if (p.id !== id && Ops.hypot(p.x - x, p.y - y) <= p.reach) return true
    return false
  }
}

/** A place the terrain stands over a road's profile: the road, where, and by how much. */
export interface Lift {
  readonly road: Road
  readonly x: number
  readonly y: number
  readonly by: number
}

/**
 * The road's profile (m) at the point nearest (x, y) that lies within `half` of it, or undefined when
 * (x, y) is out of its carriageway or the nearest stretch is not near segment `k` along the road (a
 * hairpin's other leg: two carriageways overlap there, and the grid holds one of them).
 */
const levelAt = (road: Road, half: number, x: number, y: number, k: number): number | undefined => {
  let d = Infinity,
    z = 0,
    at = -1
  for (let j = 0; j + 1 < road.z.length; j++) {
    const ax = road.pts[2 * j]!,
      ay = road.pts[2 * j + 1]!,
      bx = road.pts[2 * j + 2]!,
      by = road.pts[2 * j + 3]!
    if (x < Math.min(ax, bx) - half || x > Math.max(ax, bx) + half) continue
    if (y < Math.min(ay, by) - half || y > Math.max(ay, by) + half) continue
    const dx = bx - ax,
      dy = by - ay,
      l2 = dx * dx + dy * dy,
      t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2)),
      dist = Ops.hypot(ax + dx * t - x, ay + dy * t - y)
    if (dist < d) {
      d = dist
      z = road.z[j]! + (road.z[j + 1]! - road.z[j]!) * t
      at = j
    }
  }
  return d <= half && Math.abs(at - k) <= 2 ? z : undefined
}

/**
 * Where the terrain (`terrain`, as the game draws it) stands more than ROUNDING over the profile of
 * a road of `roads` at grade, inside its carriageway (every ACROSS m across it every ALONG m along
 * it, against the profile at the nearest point of the road): the highest of each road.
 * Left out: a place within reach of another road, and a cross-section whose centreline is itself off
 * its profile (a deck's end, a junction another rank owns): the grid there holds another claim.
 */
export const liftsOver = (
  roads: ReadonlyArray<Road>,
  terrain: (x: number, y: number) => number,
): Array<Lift> => {
  const out: Array<Lift> = []
  const crowded = neighbours(roads)
  for (const road of roads) {
    if (road.bridge === true || road.tunnel === true || !PROFILED.has(road.cls)) continue
    const half = road.w / 2,
      across = Math.max(1, Math.ceil(road.w / ACROSS))
    let worst: Lift | undefined
    for (let k = 0; k + 1 < road.z.length; k++) {
      const ax = road.pts[2 * k]!,
        ay = road.pts[2 * k + 1]!,
        dx = road.pts[2 * k + 2]! - ax,
        dy = road.pts[2 * k + 3]! - ay,
        l = Ops.hypot(dx, dy)
      if (l === 0) continue
      const n = Math.max(1, Math.ceil(l / ALONG))
      for (let i = 0; i <= n; i++) {
        const t = i / n,
          cx = ax + dx * t,
          cy = ay + dy * t
        const z0 = levelAt(road, half, cx, cy, k)
        if (z0 === undefined || Math.abs(terrain(cx, cy) - z0) > ROUNDING) continue
        for (let b = 0; b <= across; b++) {
          const o = -half + (road.w * b) / across,
            x = cx - (dy / l) * o,
            y = cy + (dx / l) * o,
            z = levelAt(road, half, x, y, k)
          if (z === undefined) continue
          const by = terrain(x, y) - z
          if (by > ROUNDING && by > (worst?.by ?? 0) && !crowded(road.id, x, y))
            worst = { road, x, y, by }
        }
      }
    }
    if (worst !== undefined) out.push(worst)
  }
  return out
}
