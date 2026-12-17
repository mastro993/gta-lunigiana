// Where terrain stands over the profile of the roads at grade of a built map (issue #211): the
// measure behind road-edges.map-test.ts.
import { Ops } from "@typeonce/ritmo-math"

import { BLEND } from "../../../tools/grid-claims.ts"
import { ROAD_PASSES } from "../../../tools/profiles.ts"
import type { Rail, Road, Water } from "../index.ts"

/** The classes the road passes profile: a path's or steps' profile follows the terrain by construction. */
const PROFILED: ReadonlySet<string> = new Set(ROAD_PASSES.flatMap((p) => p.classes))

/** Metres between the cross-sections along a road, and between the points across each. */
const ALONG = 1,
  ACROSS = 0.5

/**
 * The most (m) the terrain's lift over the profile may differ across a carriageway: what rolls a vehicle is
 * one side standing higher than the other, not the whole width standing over the profile by the same
 * (the road's line is the claim's profile thinned to 0.25 m, so the terrain the cap holds at the claim's
 * level stands that much over or under it all across). The cap itself leaves 0.05 m (`HELD` in
 * bank-cap.ts) and the map rounds each elevation to 0.1 m.
 */
export const TOLERANCE = 0.3

/** How far (m) along a road another point of it counts as another leg of it: a hairpin's legs, 12 m, a cell's three. */
const NEAR_LEGS = 12

/** The narrowest stream (m) whose nodes the grid protects from the roads' claims (`wetOf` in build-grid.ts). */
const WET_WIDTH = 4

/** The width (m) of the rail's claim. */
const RAIL_WIDTH = 4

/** Metres between the points that stand for a road in the index of neighbours, and its buckets' side. */
const STEP = 2,
  BUCKET = 32

/**
 * Whether a point lies within reach of another road, or another leg of its own: closer than that road's half-width and the blend
 * (the grid there takes the other road's claims, and where its rank wins, its level, not this road's).
 */
const neighbours = (
  roads: ReadonlyArray<Road>,
  rails: ReadonlyArray<Rail>,
  water: ReadonlyArray<Water>,
) => {
  const buckets = new Map<
    string,
    Array<{ id: number; s: number; x: number; y: number; reach: number }>
  >()
  const key = (x: number, y: number) => `${Math.floor(x / BUCKET)},${Math.floor(y / BUCKET)}`
  // The rail's claim is 4 m wide, and its ids are not the roads'.
  const lines = [
    ...roads.map((r) => ({ id: r.id, pts: r.pts, z: r.z, w: r.w, tunnel: r.tunnel })),
    ...rails.map((r) => ({ id: -r.id - 1, pts: r.pts, z: r.z, w: RAIL_WIDTH, tunnel: r.tunnel })),
    ...water
      .filter((r) => r.w >= WET_WIDTH)
      .map((r) => ({ id: -r.id - 1e12, pts: r.pts, z: r.z, w: r.w, tunnel: undefined })),
  ]
  for (const r of lines) {
    if (r.tunnel === true) continue
    const reach = r.w / 2 + BLEND + STEP / 2
    let along = 0
    for (let k = 0; k + 1 < r.z.length; k++) {
      const ax = r.pts[2 * k]!,
        ay = r.pts[2 * k + 1]!,
        dx = r.pts[2 * k + 2]! - ax,
        dy = r.pts[2 * k + 3]! - ay,
        l = Ops.hypot(dx, dy),
        n = Math.max(1, Math.ceil(l / STEP))
      for (let i = 0; i <= n; i++) {
        const x = ax + (dx * i) / n,
          y = ay + (dy * i) / n,
          b = key(x, y)
        let list = buckets.get(b)
        if (list === undefined) buckets.set(b, (list = []))
        list.push({ id: r.id, s: along + (l * i) / n, x, y, reach })
      }
      along += l
    }
  }
  return (id: number, s: number, x: number, y: number): boolean => {
    const bx = Math.floor(x / BUCKET),
      by = Math.floor(y / BUCKET)
    for (let j = by - 1; j <= by + 1; j++)
      for (let i = bx - 1; i <= bx + 1; i++)
        for (const p of buckets.get(`${i},${j}`) ?? [])
          if (
            (p.id !== id || Math.abs(p.s - s) > NEAR_LEGS) &&
            Ops.hypot(p.x - x, p.y - y) <= p.reach
          )
            return true
    return false
  }
}

/** How far (m) from a road's end, past its half-width, the ground still belongs to the road ahead of it: a 4 m cell. */
const REACH = 4

/** The road's turn (radians), summed over its vertices within `reach` m along it of the point at fraction `t` of its segment `k`. */
const bendNear = (road: Road, k: number, t: number, reach: number): number => {
  const seg = (j: number) =>
    Ops.hypot(road.pts[2 * j + 2]! - road.pts[2 * j]!, road.pts[2 * j + 3]! - road.pts[2 * j + 1]!)
  const turn = (j: number): number => {
    if (j <= 0 || j + 1 >= road.z.length) return 0
    const ax = road.pts[2 * j]! - road.pts[2 * j - 2]!,
      ay = road.pts[2 * j + 1]! - road.pts[2 * j - 1]!,
      bx = road.pts[2 * j + 2]! - road.pts[2 * j]!,
      by = road.pts[2 * j + 3]! - road.pts[2 * j + 1]!
    return Math.abs(Ops.atan2(ax * by - ay * bx, ax * bx + ay * by))
  }
  let sum = 0
  for (let j = k, away = t * seg(k); j >= 0 && away <= reach; away += seg(--j)) sum += turn(j)
  for (let j = k + 1, away = (1 - t) * seg(k); j < road.z.length && away <= reach; away += seg(j++))
    sum += turn(j)
  return sum
}

/** A bend sharper than this (radians, 40°) within a carriageway's reach folds it onto itself: a hairpin's two legs overlap, and the grid holds one of them. */
const SHARP = 0.7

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
 * Where the terrain (`terrain`, as the game draws it) stands higher over the profile of a road of `roads` at grade on one side
 * of its carriageway than on the other by more than TOLERANCE (every ACROSS m across it every ALONG m along it, against the
 * profile at the nearest point of the road): the worst of each road.
 * Left out: a place within reach of another road, a rail, a wide stream or another leg of its own, a sharp bend, a road's
 * ends and a cross-section whose centreline is itself off its profile: the grid there holds another claim.
 */
export const liftsOver = (
  roads: ReadonlyArray<Road>,
  rails: ReadonlyArray<Rail>,
  water: ReadonlyArray<Water>,
  terrain: (x: number, y: number) => number,
): Array<Lift> => {
  const out: Array<Lift> = []
  const crowded = neighbours(roads, rails, water)
  for (const road of roads) {
    if (road.bridge === true || road.tunnel === true || !PROFILED.has(road.cls)) continue
    const half = road.w / 2,
      across = Math.max(1, Math.ceil(road.w / ACROSS))
    let worst: Lift | undefined,
      along = 0
    const length = Array.from({ length: road.z.length - 1 }, (_, k) =>
      Ops.hypot(
        road.pts[2 * k + 2]! - road.pts[2 * k]!,
        road.pts[2 * k + 3]! - road.pts[2 * k + 1]!,
      ),
    ).reduce((a, b) => a + b, 0)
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
        // A road's end (the ground ahead of it is no road's): a carriageway's half-width and a cell in.
        if (along + l * t < half + REACH || length - along - l * t < half + REACH) continue
        if (bendNear(road, k, t, half + BLEND) > SHARP) continue
        // A centreline far off its profile is a node another claim holds (a deck's end, a junction another rank owns).
        const mid = levelAt(road, half, cx, cy, k)
        if (mid === undefined || Math.abs(terrain(cx, cy) - mid) > TOLERANCE) continue
        let hi = -Infinity,
          lo = Infinity,
          at: { x: number; y: number } | undefined,
          crowd = false
        for (let b = 0; b <= across && !crowd; b++) {
          const o = -half + (road.w * b) / across,
            x = cx - (dy / l) * o,
            y = cy + (dx / l) * o,
            level = levelAt(road, half, x, y, k)
          if (level === undefined) continue
          crowd = crowded(road.id, along + l * t, x, y)
          // A road never dips under its profile (`roadZ`), so what stands under it lifts nothing.
          const lift = Math.max(0, terrain(x, y) - level)
          if (lift > hi) {
            hi = lift
            at = { x, y }
          }
          lo = Math.min(lo, lift)
        }
        if (!crowd && at !== undefined && hi - lo > TOLERANCE && hi - lo > (worst?.by ?? 0))
          worst = { road, ...at, by: hi - lo }
      }
      along += l
    }
    if (worst !== undefined) out.push(worst)
  }
  return out
}
