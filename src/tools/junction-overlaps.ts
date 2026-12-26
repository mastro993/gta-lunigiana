// Where a road fitted after another meets it at a junction, the stretch of it across the earlier
// road's carriageway (its junction overlap): the fit holds it at the earlier road's level there, so
// the two lie on one surface where both are drawn and driven (profiles.ts).
import { ROAD_PAD } from "../sim/map/kinds.ts"
import { arcLengths, type V } from "./geometry.ts"
import type { Pin, Profile } from "./profile-fit.ts"

/** A road fitted before at a node: its line as written (`Dense` in profiles.ts) and its carriageway width, m. */
export interface Met {
  readonly pts: ReadonlyArray<V>
  readonly z: ReadonlyArray<number>
  readonly w: number
}

/** A segment of a road met at a junction, with its levels and how far off its centreline its surface reaches, m. */
interface Segment {
  readonly ax: number
  readonly ay: number
  readonly az: number
  readonly bx: number
  readonly by: number
  readonly bz: number
  readonly reach: number
}

/**
 * How many times the widest met surface's reach a road crosses it within, from their junction: one
 * leaving at 30° or more does. One leaving at a shallower angle runs along the road it forks from,
 * where the two carriageways overlap only because their widths are rounded up, and has no overlap:
 * held at the motorway's level for its 35 m along it, primary 157169407 then fell 15% to its own
 * ground, 3.9 m above that ground on a new embankment; held for the first 10.6 m, the on-ramp
 * 237655834 dipped 2.9 m under its own line and climbed back at 16%.
 */
const CROSS = 2

/** How finely the overlap's end is found, m. */
const FINE = 0.1

/**
 * How far past its grade limit a fit's segment by an overlap's end must climb to count as stuck: the
 * fit's rounding alone. With a point's slack, track 169640539, straight down a hillside at its limit
 * between two junctions, kept the overlap at its foot and climbed 30.7 %, 31.4 % as the map stores it.
 */
const STUCK = 1e-6

/** The cosine of the sharpest bend at a node (60°) that carries one road on as another. */
const CARRIES = 0.5

/** How far from a node a line's heading there is read, m: past samples a few centimetres apart. */
const HEADING = 2

/** The unit heading of `line` from its point `k` away into it, `dir` along it: to its first point HEADING m off, or its last. */
const headingAt = (line: ReadonlyArray<V>, k: number, dir: 1 | -1) => {
  const a = line[k]!
  let b = a
  for (let j = k + dir; j >= 0 && j < line.length; j += dir) {
    b = line[j]!
    if (Math.hypot(b.x - a.x, b.y - a.y) >= HEADING) break
  }
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1
  return { x: (b.x - a.x) / l, y: (b.y - a.y) / l }
}

/** Whether two headings away from one node carry one line on as the other: they bend by at most 60°. */
const carry = (u: { x: number; y: number }, w: { x: number; y: number }) =>
  u.x * w.x + u.y * w.y <= -CARRIES

/**
 * The roads of `met` a road through `pts` lies on at its vertex `i`. A road met there that ends
 * there is left out where the road carries it on (the next piece of one road, in a chain of its
 * own), and where the road goes on through the node (passing it, or carrying on another road
 * ending there) and no other road met carries that one on: it is a side road ending on this
 * one. The game reads a road's surface round its end too (`onSegment` in ground-model.ts), and
 * held flat on that round end at the node's level, a road split into two chains at a junction
 * stood 0.4 m under its own line on the far side, and so did a road fitted after a lane ending on
 * it.
 */
const metOn = (pts: ReadonlyArray<V>, i: number, met: ReadonlyArray<Met>): Array<Met> => {
  const v = pts[i]!,
    at = (q: V) => Math.abs(q.x - v.x) < 1e-6 && Math.abs(q.y - v.y) < 1e-6
  const leaves = ([-1, 1] as const)
    .filter((d) => i + d >= 0 && i + d < pts.length)
    .map((d) => headingAt(pts, i, d))
  // Each met road's heading away from the node where it ends there.
  const ends = met.map((m) =>
    at(m.pts[0]!)
      ? headingAt(m.pts, 0, 1)
      : at(m.pts.at(-1)!)
        ? headingAt(m.pts, m.pts.length - 1, -1)
        : undefined,
  )
  const carried = ends.map((u) => u !== undefined && leaves.some((d) => carry(u, d)))
  const through = leaves.length === 2 || carried.some(Boolean)
  return met.filter((_, k) => {
    const u = ends[k]
    if (u === undefined) return true
    if (carried[k]) return false
    return !through || ends.some((w, j) => j !== k && w !== undefined && carry(u, w))
  })
}

/** The segments of the roads in `met` that reach within `look` m of (x, y), each out to its surface's reach (w/2 + ROAD_PAD). */
const segmentsNear = (
  met: ReadonlyArray<Met>,
  x: number,
  y: number,
  look: number,
): Array<Segment> => {
  const out: Array<Segment> = []
  for (const m of met) {
    const reach = m.w / 2 + ROAD_PAD
    for (let k = 0; k + 1 < m.pts.length; k++) {
      const a = m.pts[k]!,
        b = m.pts[k + 1]!
      if (Math.sqrt(distance2(x, y, a.x, a.y, b.x, b.y).d2) > look + reach) continue
      out.push({ ax: a.x, ay: a.y, az: m.z[k]!, bx: b.x, by: b.y, bz: m.z[k + 1]!, reach })
    }
  }
  return out
}

/** The squared distance from (x, y) to segment a–b, and where along it the nearest point lies (0 at a, 1 at b). */
const distance2 = (x: number, y: number, ax: number, ay: number, bx: number, by: number) => {
  const ex = bx - ax,
    ey = by - ay,
    l2 = ex * ex + ey * ey,
    t = l2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / l2))
  return { d2: (ax + ex * t - x) ** 2 + (ay + ey * t - y) ** 2, t }
}

/** The level of the centreline of `near` nearest (x, y). */
export const levelAt = (near: ReadonlyArray<Segment>, x: number, y: number): number => {
  let best = { d2: Infinity, z: 0 }
  for (const s of near) {
    const { d2, t } = distance2(x, y, s.ax, s.ay, s.bx, s.by)
    if (d2 < best.d2) best = { d2, z: s.az + (s.bz - s.az) * t }
  }
  return best.z
}

/** Whether (x, y) lies on the surface of any road of `near`, as the game reads a road: within its reach of its centreline. */
const onAny = (near: ReadonlyArray<Segment>, x: number, y: number): boolean =>
  near.some((s) => distance2(x, y, s.ax, s.ay, s.bx, s.by).d2 <= s.reach * s.reach)

/** One junction overlap: the arc lengths along the chain of its junction (`at`) and of its far end, and the segments of the earlier roads round it. */
export interface Overlap {
  readonly at: number
  readonly end: number
  readonly near: ReadonlyArray<Segment>
}

/**
 * The junction overlaps of a chain through `pts`: from each vertex where `metAt` names roads fitted
 * before (a junction with them) that it lies on (`metOn`), along the chain either way while it lies
 * on any of their surfaces and at grade (`atGrade`, by segment), out to where it leaves the last of
 * them, found to FINE m, if it does within `cross` times the widest one's reach.
 */
export const overlapsOf = (
  pts: ReadonlyArray<V>,
  atGrade: (segment: number) => boolean,
  metAt: (id: string) => ReadonlyArray<Met>,
  cross = CROSS,
): Array<Overlap> => {
  const s = arcLengths(pts),
    total = s.at(-1) ?? 0
  /** The point at arc length `at` on segment `i`. */
  const pointOn = (i: number, at: number) => {
    const t = (at - s[i]!) / (s[i + 1]! - s[i]! || 1)
    return {
      x: pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * t,
      y: pts[i]!.y + (pts[i + 1]!.y - pts[i]!.y) * t,
    }
  }
  const out: Array<Overlap> = []
  pts.forEach((v, i) => {
    const met = v.id === undefined ? [] : metOn(pts, i, metAt(v.id))
    if (met.length === 0) return
    const longest = cross * Math.max(...met.map((m) => m.w / 2 + ROAD_PAD))
    const near = segmentsNear(met, v.x, v.y, longest)
    for (const dir of [-1, 1] as const) {
      // The segment leaving the junction this way must be at grade.
      const first = dir === 1 ? i : i - 1
      if (first < 0 || first >= pts.length - 1 || !atGrade(first)) continue
      // The overlap runs to the first point off every surface, so the road is on its level up to
      // the surfaces' edge; a deck or the chain's end stops it at the last point on one. Still on
      // one at CROSS, the road runs along it: no overlap.
      let end = s[i]!,
        crossed = false
      for (let n = 1, j = first; n * FINE <= longest; n++) {
        const at = s[i]! + dir * n * FINE
        if (at < 0 || at > total) {
          crossed = true
          break
        }
        // The segment `at` lies on, walked to from the last.
        while (dir === 1 ? j + 2 < pts.length && s[j + 1]! < at : j > 0 && s[j]! > at) j += dir
        crossed = !atGrade(j)
        if (crossed) break
        const q = pointOn(j, at)
        end = at
        crossed = !onAny(near, q.x, q.y)
        if (crossed) break
      }
      if (crossed && end !== s[i]) out.push({ at: s[i]!, end, near })
    }
  })
  return out
}

/** One junction overlap's pins, its last sample they hold, and which way along the chain it runs from its junction. */
export interface Held {
  readonly pins: ReadonlyArray<Pin>
  readonly end: number
  readonly dir: 1 | -1
}

/**
 * The pins that hold each overlap's samples of `p` at the level of the earlier road they lie on,
 * from its junction out to the sample nearest its end, each holding its own sample alone
 * (`Pin.pulls`): one `Held` for each that holds any. An overlap stops short of a sample `pins`, or
 * an overlap before it, already holds.
 */
export const overlapPins = (
  p: Profile,
  overlaps: ReadonlyArray<Overlap>,
  pins: ReadonlyArray<Pin>,
): Array<Held> => {
  if (overlaps.length === 0) return []
  const held = new Set(pins.filter((q) => q.kind === undefined).map((q) => q.k))
  /** The sample nearest arc length `s`. */
  const sampleAt = (s: number) => {
    let best = 0
    for (let k = 1; k < p.s.length; k++)
      if (Math.abs(p.s[k]! - s) < Math.abs(p.s[best]! - s)) best = k
    return best
  }
  const out: Array<Held> = []
  for (const o of overlaps) {
    const dir = o.end > o.at ? 1 : -1,
      last = sampleAt(o.end),
      these: Array<Pin> = []
    for (let k = sampleAt(o.at) + dir; dir * (last - k) >= 0 && !held.has(k); k += dir) {
      held.add(k)
      these.push({ k, z: levelAt(o.near, p.x[k]!, p.y[k]!), pulls: false })
    }
    if (these.length > 0) out.push({ pins: these, end: these.at(-1)!.k, dir })
  }
  return out
}

/**
 * The overlaps of `held` the fit of `p` broke: one holding a sample under a `min` or over a `max`
 * of `bounds` there (a bound on a pinned sample does not hold: a deck's clearance carried to its
 * end, a rail's or an overpass's), or left steeper than `grade` on any segment it holds, from the
 * sample before its first pin (its junction's) through each pin to the segment leaving its last,
 * where the road meets another level close by, a junction's or a portal's pinned or a deck's humped
 * over a bound, that its pins left it too little room to reach. Pinned on, the service road on Via
 * Emiliana (135711071), ending at a tunnel's portal 1.9 m past a junction 1.4 m above it, stepped
 * down the 1.4 m in no length at all, and service road 378584339 climbed the 5.4 m to its bridge's
 * humped deck at 120% in place of 82%.
 */
export const stuckOverlaps = (
  p: Profile,
  held: ReadonlyArray<Held>,
  grade: number,
  bounds: ReadonlyArray<Pin>,
): Array<Held> => {
  const boundsAt = new Map<number, Array<Pin>>()
  for (const b of bounds)
    if (b.kind !== undefined) boundsAt.set(b.k, [...(boundsAt.get(b.k) ?? []), b])
  return held.filter(({ pins, end, dir }) => {
    const breaks = pins.some(({ k, z }) =>
      (boundsAt.get(k) ?? []).some((b) => (b.kind === "min" ? z < b.z - 1e-6 : z > b.z + 1e-6)),
    )
    if (breaks) return true
    const from = Math.min(pins[0]!.k - dir, end + dir),
      to = Math.max(pins[0]!.k - dir, end + dir)
    for (let k = Math.max(0, from); k < Math.min(to, p.z.length - 1); k++)
      if (Math.abs(p.z[k + 1]! - p.z[k]!) > (grade + STUCK) * (p.s[k + 1]! - p.s[k]!)) return true
    return false
  })
}
