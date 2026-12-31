// Smoothing of the rail. The CTR's tracks are fitted as the curves their vertices sample
// (`smoothTrack`). Where no CTR track guides the rail between two stretches it does (tunnels),
// OSM draws those curves with few vertices (a 16° bend at the Terma tunnel's north portal), so the
// displaced OSM line is replaced by a smoothing spline that keeps its ends and, through two anchor
// points beyond each end, the CTR track's heading there. Elsewhere OSM's own corners are rounded
// along a curve through its vertices, or, between straights too long to curve through within
// OSM's accuracy, by an arc inside the corner (`roundCorners`).
import { Ops } from "@typeonce/ritmo-math"

import { arcLengths, type P, pointAt as pointOnLine, type V } from "./geometry.ts"
import { footOn, lineOf, pointOn, simplifyLine } from "./rail-match.ts"

/**
 * Resampling step (m), weight of the distance to OSM's line against the squared second
 * differences, and the anchors' spacing beyond each end (m). The weight sets the spline's reach,
 * step × weight^(−1/4) = 50 m: OSM's bends spread over about 100 m, a radius well over 300 m.
 */
const SMOOTH = { step: 5, fit: 1e-4, anchor: 5, radius: 320, rounds: 30 }

/** Solves the symmetric banded system `a` (rows of 5: columns i−2…i+2) · x = b by elimination (`a` positive definite). */
const solveBand = (a: Array<Float64Array>, b: Float64Array): Float64Array => {
  const n = b.length
  for (let i = 0; i < n; i++)
    for (let j = i + 1; j <= Math.min(n - 1, i + 2); j++) {
      const f = a[j]![2 + i - j]! / a[i]![2]!
      for (let c = i; c <= Math.min(n - 1, i + 2); c++)
        a[j]![2 + c - j] = a[j]![2 + c - j]! - f * a[i]![2 + c - i]!
      b[j] = b[j]! - f * b[i]!
    }
  const x = new Float64Array(n)
  for (let i = n - 1; i >= 0; i--) {
    let s = b[i]!
    for (let c = i + 1; c <= Math.min(n - 1, i + 2); c++) s -= a[i]![2 + c - i]! * x[c]!
    x[i] = s / a[i]![2]!
  }
  return x
}

/**
 * The polyline `pts` resampled every ~SMOOTH.step m and smoothed: its first and last points stay;
 * `before` and `after` (the points SMOOTH.anchor and 2 × SMOOTH.anchor m beyond that end, nearest
 * first; empty at a free end) hold the CTR track's heading there. The energy is the squared second
 * differences, each weighted, plus SMOOTH.fit × the squared distance to `pts`; where the curve
 * bends tighter than SMOOTH.radius, its weights grow and the fit is solved again (up to
 * SMOOTH.rounds times), spreading the bend.
 */
export const smoothRun = (
  pts: ReadonlyArray<P>,
  before: ReadonlyArray<P>,
  after: ReadonlyArray<P>,
  radius = SMOOTH.radius,
  fit = SMOOTH.fit,
): Array<P> => {
  const line = lineOf(pts),
    len = line.s.at(-1)!
  const n = Math.max(1, Math.round(len / SMOOTH.step))
  const target = Array.from({ length: n + 1 }, (_, k) => pointOn(line, (k * len) / n))
  if (n < 2) return target
  // The whole sequence: anchors before (farthest first), the run, anchors after.
  const seq: Array<[number, number]> = [...[...before].reverse(), ...target, ...after].map((p) => [
    p[0],
    p[1],
  ])
  const first = before.length,
    last = first + n
  const free = (k: number) => k > first && k < last
  const m = last - first - 1,
    col = (k: number) => k - first - 1
  const weight = new Float64Array(seq.length).fill(1)
  const h = len / n,
    bend = (h * h) / radius
  for (let round = 0; round < SMOOTH.rounds; round++) {
    for (const axis of [0, 1] as const) {
      const a = Array.from({ length: m }, () => new Float64Array(5))
      const b = new Float64Array(m)
      for (let k = first + 1; k < last; k++) {
        a[col(k)]![2] = a[col(k)]![2]! + fit
        b[col(k)] = b[col(k)]! + fit * target[k - first]![axis]
      }
      // Each second difference z[j−1] − 2 z[j] + z[j+1] adds its weighted square to the energy.
      for (let j = 1; j + 1 < seq.length; j++) {
        const terms = [
          [j - 1, 1],
          [j, -2],
          [j + 1, 1],
        ] as const
        if (!terms.some(([k]) => free(k))) continue
        let fixed = 0
        for (const [k, c] of terms) if (!free(k)) fixed += c * seq[k]![axis]
        for (const [r, cr] of terms) {
          if (!free(r)) continue
          b[col(r)] = b[col(r)]! - weight[j]! * cr * fixed
          for (const [c, cc] of terms)
            if (free(c))
              a[col(r)]![2 + col(c) - col(r)] =
                a[col(r)]![2 + col(c) - col(r)]! + weight[j]! * cr * cc
        }
      }
      const x = solveBand(a, b)
      for (let k = first + 1; k < last; k++) seq[k]![axis] = x[col(k)]!
    }
    let tight = false
    for (let j = 1; j + 1 < seq.length; j++) {
      const d = Math.hypot(
        seq[j - 1]![0] - 2 * seq[j]![0] + seq[j + 1]![0],
        seq[j - 1]![1] - 2 * seq[j]![1] + seq[j + 1]![1],
      )
      if (d > bend) [weight[j], tight] = [weight[j]! * (d / bend) ** 2, true]
    }
    if (!tight) break
  }
  return seq.slice(first, last + 1)
}

/**
 * How closely a surveyed track's curve keeps to its vertices (`smoothRun`'s fit): at 0.03 the curve lies 0.13 m off them at
 * p90 and 0.47 m at most, inside the CTR's 1:2000 accuracy, and takes the digitising's wobble out with the corners. A looser
 * fit (0.01) strays 0.67 m for no smaller a turn, as the map's 0.1 m grid turns a vertex up to about 2.5° on its own.
 */
const TRACK_FIT = 0.03

/** A surveyed track `pts` as the curve it samples, simplified to `keep` m: its ends stay, and no vertex is a corner. */
export const smoothTrack = (pts: ReadonlyArray<P>, keep: number): Array<P> =>
  simplifyLine(smoothRun(simplifyLine(pts, keep), [], [], 1, TRACK_FIT), keep)

/**
 * Replaces the sorted `items` strictly between chain keys `lo` and `hi` by a smoothing spline from
 * the item at `lo` to the one at `hi`, simplified to `keep` m like the CTR's vertices; the items
 * with an id move onto it (and their `moves` with them).
 */
export const smoothGap = (
  items: Array<{ key: number; v: V }>,
  lo: number,
  hi: number,
  moves: Map<string, V>,
  keep: number,
  radius = SMOOTH.radius,
  fit = SMOOTH.fit,
): void => {
  const i0 = items.findIndex((it) => it.key >= lo - 1e-9)
  let i1 = items.length - 1
  while (i1 > 0 && items[i1]!.key > hi + 1e-9) i1--
  if (i1 - i0 < 1) return
  const run = items.slice(i0, i1 + 1).map((it): P => [it.v.x, it.v.y])
  const span = lineOf(run).s.at(-1)!
  if (span < 2 * SMOOTH.step) return
  /** Points SMOOTH.anchor and twice that beyond item `i`, walking away from the run (`dir` −1 back, 1 ahead). */
  const anchors = (i: number, dir: -1 | 1): Array<P> => {
    const side = (dir < 0 ? items.slice(0, i + 1).reverse() : items.slice(i)).map((it): P => [
      it.v.x,
      it.v.y,
    ])
    const l = lineOf(side)
    return l.s.at(-1)! < 2 * SMOOTH.anchor
      ? []
      : [pointOn(l, SMOOTH.anchor), pointOn(l, 2 * SMOOTH.anchor)]
  }
  const curve = simplifyLine(smoothRun(run, anchors(i0, -1), anchors(i1, 1), radius, fit), keep)
  const shape = lineOf(curve),
    k0 = items[i0]!.key,
    k1 = items[i1]!.key
  const keyAt = (sAt: number) => k0 + ((k1 - k0) * sAt) / shape.s.at(-1)!
  const inner: Array<{ key: number; v: V }> = curve
    .slice(1, -1)
    .map(([x, y], j) => ({ key: keyAt(shape.s[j + 1]!), v: { x, y } }))
  for (const it of items.slice(i0 + 1, i1)) {
    if (it.v.id === undefined) continue
    const f = footOn(shape, it.v.x, it.v.y)
    const v = { x: f.x, y: f.y, id: it.v.id }
    moves.set(it.v.id, v)
    inner.push({ key: keyAt(f.s), v })
  }
  inner.sort((a, b) => a.key - b.key)
  items.splice(i0 + 1, i1 - i0 - 1, ...inner)
}

/**
 * A vertex of OSM's line where no survey guides it turning more than this is a corner to round, degrees: about what a vertex
 * of a smooth curve turns once the map holds it (2.3° between `keep` = 0.05 m chords of a 250 m bend, and the 0.1 m grid's
 * noise on that). OSM draws the Pontremolese's bends with a vertex turning 3–6° every 15–30 m, and the track showed each.
 */
const ROUND_TURN = 3
/**
 * How far a rounded segment may bow off OSM's, m: within OSM's own accuracy (it lies 0.68 m from the CTR at the median, 3.11 m
 * at p90). Farther, OSM's vertices lie too far apart to say where the track bends, and it takes an arc inside the corner,
 * which passes it within ROUND_OFF (`roundThrough`).
 */
const ROUND_OFF = 1.5
/** The widest arc a corner takes, m: a train feels none wider, and at ROUND_OFF alone a 4° corner moved 1.5 m for an arc of 2.4 km. */
const ROUND_RADIUS = 500
/**
 * A vertex nearer a sharper corner beside it than this, m, sets the curve no heading: OSM's nodes lie 0.68 m off the track at
 * the median, so a chord this short gives its heading to about ±5.5° (√2 × 0.68 m over 10 m), as much as a
 * whole corner of the bends OSM draws. Those bends' own vertices, 15–30 m apart, are out of its reach and stay. It slides onto
 * the curve through the others instead: held there, the Pontremolese's bridge 842172344, 4.3 m on from an 11.4° corner and in
 * line with the straight after it, took the whole turn in its 4.3 m, a bend of 107.4 m over 20 m chords.
 */
const ROUND_NEAR = 10
/** The spline is sampled every this many m or less before it is simplified. */
const ROUND_SAMPLE = 1

/** The point at t of the centripetal Catmull–Rom spline through p0…p3 at knots t0…t3 (Barry and Goldman's pyramid). */
const catmullRom = (
  p: readonly [V, V, V, V],
  [t0, t1, t2, t3]: readonly [number, number, number, number],
  t: number,
) => {
  const mix = (
    a: { x: number; y: number },
    b: { x: number; y: number },
    ta: number,
    tb: number,
  ) => ({
    x: ((tb - t) * a.x + (t - ta) * b.x) / (tb - ta),
    y: ((tb - t) * a.y + (t - ta) * b.y) / (tb - ta),
  })
  const a1 = mix(p[0], p[1], t0, t1),
    a2 = mix(p[1], p[2], t1, t2),
    a3 = mix(p[2], p[3], t2, t3)
  return mix(mix(a1, a2, t0, t2), mix(a2, a3, t1, t3), t1, t2)
}

/** How far the line turns at `v` between `a` and `b`, degrees. */
const turnOf = (a: V, v: V, b: V) => {
  const h0 = Ops.atan2(v.y - a.y, v.x - a.x),
    h1 = Ops.atan2(b.y - v.y, b.x - v.x)
  return Math.abs(Ops.atan2(Ops.sin(h1 - h0), Ops.cos(h1 - h0))) * (180 / Math.PI)
}

/**
 * `pts` with each segment one of whose ends `rounds` allows (OSM's own vertices no survey guides) and turns more than
 * ROUND_TURN followed along the centripetal Catmull–Rom spline through its vertices, simplified to `keep` m like the CTR's
 * vertices, where it bows no more than ROUND_OFF m off it, else along an arc inside the corner (`roundThrough`), and the track
 * keeps no corner. Every vertex stays where it is, ids and all, but such a corner, and one `rounds` allows lying within
 * ROUND_NEAR of a sharper corner beside it: each goes to its foot on the curve, within ROUND_OFF of where it was (else the
 * near one stays a vertex of the curve). OSM draws curves no survey maps with few vertices: Aulla's tunnel 140772193 turned
 * 11.4° between 41 and 52 m segments, a bend of 100.9 m over 20 m chords.
 */
export const roundCorners = (
  pts: ReadonlyArray<V>,
  rounds: (i: number) => boolean,
  keep: number,
): Array<V> => {
  const n = pts.length
  const turn = (i: number) => (i <= 0 || i >= n - 1 ? 0 : turnOf(pts[i - 1]!, pts[i]!, pts[i + 1]!))
  const slides = new Set<number>()
  for (let i = 1; i + 1 < n; i++)
    for (const j of [i - 1, i + 1])
      if (
        rounds(i) &&
        rounds(j) &&
        turn(j) > ROUND_TURN &&
        turn(j) > turn(i) &&
        Math.hypot(pts[j]!.x - pts[i]!.x, pts[j]!.y - pts[i]!.y) < ROUND_NEAR
      )
        slides.add(i)
  for (;;) {
    const { line, slid } = roundThrough(pts, rounds, keep, slides)
    const far = [...slid].filter(
      ([i, at]) => slides.has(i) && Math.hypot(at.x - pts[i]!.x, at.y - pts[i]!.y) > ROUND_OFF,
    )
    if (far.length === 0) return line
    for (const [i] of far) slides.delete(i)
  }
}

/**
 * `roundCorners`'s line through the vertices of `pts` but those `slides` holds, and where each of those lands on it (`slid`,
 * by its index in `pts`). A corner whose curve through its neighbours would bow more than ROUND_OFF off a segment of it is
 * no point on the track OSM traced but where two of its straights meet, too long to say where the track bends between them:
 * the track follows an arc inside it from one straight to the other, the widest up to ROUND_RADIUS that passes the corner
 * within ROUND_OFF and takes at most half of either straight, and the corner goes to its foot on it (`slid` too). The
 * Pontremolese's tunnels north of Aulla turn 9° at 946219202 and 3810624666 between straights of 143–257 m, which no curve
 * through their far vertices rounds within ROUND_OFF: left at a point, the turn was a bend of 127.6 m over 20 m chords.
 */
const roundThrough = (
  pts: ReadonlyArray<V>,
  rounds: (i: number) => boolean,
  keep: number,
  slides: ReadonlySet<number>,
) => {
  const base = pts.flatMap((v, at) => (slides.has(at) ? [] : [{ v, at }]))
  const nb = base.length
  const free = (j: number) => rounds(base[j]!.at)
  const corner = (j: number) =>
    j > 0 &&
    j < nb - 1 &&
    free(j) &&
    turnOf(base[j - 1]!.v, base[j]!.v, base[j + 1]!.v) > ROUND_TURN
  /** The arc inside corner j: its two ends on the straights either side, and its points between them. */
  const arcOf = (j: number) => {
    const a = base[j - 1]!.v,
      v = base[j]!.v,
      b = base[j + 1]!.v
    const l0 = Math.hypot(v.x - a.x, v.y - a.y),
      l1 = Math.hypot(b.x - v.x, b.y - v.y)
    const u0 = { x: (v.x - a.x) / l0, y: (v.y - a.y) / l0 },
      u1 = { x: (b.x - v.x) / l1, y: (b.y - v.y) / l1 }
    const turn = Ops.atan2(u0.x * u1.y - u0.y * u1.x, u0.x * u1.x + u0.y * u1.y)
    const half = Math.abs(turn) / 2
    // The arc's tangent length: its middle ROUND_OFF from the corner, its radius ROUND_RADIUS, or half the shorter straight.
    const widest = Math.min(ROUND_OFF / (1 / Ops.cos(half) - 1), ROUND_RADIUS)
    const t = Math.min(widest * Ops.tan(half), l0 / 2, l1 / 2)
    const r = t / Ops.tan(half),
      side = Math.sign(turn)
    const from = { x: v.x - u0.x * t, y: v.y - u0.y * t },
      to = { x: v.x + u1.x * t, y: v.y + u1.y * t }
    const centre = { x: from.x - u0.y * r * side, y: from.y + u0.x * r * side }
    const steps = Math.max(2, Math.ceil((r * Math.abs(turn)) / ROUND_SAMPLE))
    const along = Array.from({ length: steps + 1 }, (_, k): P => {
      const phi = (turn * k) / steps,
        dx = from.x - centre.x,
        dy = from.y - centre.y
      return [
        centre.x + dx * Ops.cos(phi) - dy * Ops.sin(phi),
        centre.y + dx * Ops.sin(phi) + dy * Ops.cos(phi),
      ]
    })
    return { from, to, pts: simplifyLine(along, keep) }
  }
  /** The corners the track rounds by an arc inside them, by their place in `base`. */
  const arcs = new Map<number, ReturnType<typeof arcOf>>()
  for (;;) {
    // The control points: OSM's vertices (`at`, their index in `pts`), each corner with an arc in place of its ends (`arc`).
    const c = base.flatMap((q, j): Array<{ v: V; at: number; of: number; arc: boolean }> => {
      const arc = arcs.get(j)
      return arc === undefined
        ? [{ v: q.v, at: q.at, of: j, arc: false }]
        : [
            { v: arc.from, at: -1, of: j, arc: true },
            { v: arc.to, at: -1, of: j, arc: true },
          ]
    })
    const m = c.length
    const rounded = (k: number) => !c[k]!.arc && corner(c[k]!.of)
    const segs: Array<ReadonlyArray<P>> = []
    let more = false
    for (let k = 0; k + 1 < m; k++) {
      const q1 = c[k]!,
        q2 = c[k + 1]!,
        p1 = q1.v,
        p2 = q2.v,
        len = Math.hypot(p2.x - p1.x, p2.y - p1.y)
      const steps = Math.ceil(len / ROUND_SAMPLE)
      if (q1.arc && q2.arc && q1.of === q2.of) {
        segs.push(arcs.get(q1.of)!.pts)
        continue
      }
      const straight: Array<P> = [
        [p1.x, p1.y],
        [p2.x, p2.y],
      ]
      const open = (q: (typeof c)[number]) => q.arc || free(q.of)
      if (!(open(q1) && open(q2) && (rounded(k) || rounded(k + 1)) && steps > 1)) {
        segs.push(straight)
        continue
      }
      // Past either end of the line, or into an arc, its control point mirrors the next one: the spline leaves straight.
      const p0 = (q1.arc ? undefined : c[k - 1]?.v) ?? { x: 2 * p1.x - p2.x, y: 2 * p1.y - p2.y },
        p3 = (q2.arc ? undefined : c[k + 2]?.v) ?? { x: 2 * p2.x - p1.x, y: 2 * p2.y - p1.y }
      const knot = (a: V, b: V) => Math.sqrt(Math.hypot(b.x - a.x, b.y - a.y)) || 1e-9
      const t1 = knot(p0, p1),
        t2 = t1 + knot(p1, p2),
        t3 = t2 + knot(p2, p3)
      const curve = Array.from({ length: steps - 1 }, (_, j) =>
        catmullRom([p0, p1, p2, p3], [0, t1, t2, t3], t1 + ((t2 - t1) * (j + 1)) / steps),
      )
      const off = (q: { x: number; y: number }) =>
        Math.abs((p2.x - p1.x) * (q.y - p1.y) - (p2.y - p1.y) * (q.x - p1.x)) / len
      if (curve.every((q) => off(q) <= ROUND_OFF)) {
        segs.push(
          simplifyLine([[p1.x, p1.y], ...curve.map((q): P => [q.x, q.y]), [p2.x, p2.y]], keep),
        )
        continue
      }
      // An arc inside each corner of it whose straights either side OSM draws (`rounds`), and the curves through again.
      for (const q of [q1, q2])
        if (!q.arc && corner(q.of) && free(q.of - 1) && free(q.of + 1)) {
          arcs.set(q.of, arcOf(q.of))
          more = true
        }
      segs.push(straight)
    }
    if (more) continue
    // The curve, and where each control point lies on it.
    const curve: Array<V> = [c[0]!.v],
      on = [0]
    segs.forEach((seg, k) => {
      curve.push(...seg.slice(1, -1).map(([x, y]) => ({ x, y })), c[k + 1]!.v)
      on.push(curve.length - 1)
    })
    // Between two of OSM's vertices that stay, the curve, and each vertex sliding onto it at its foot.
    const kept = c.flatMap((q, k) => (q.arc ? [] : [{ at: q.at, on: on[k]! }]))
    const line: Array<V> = [curve[0]!]
    const slid = new Map<number, V>()
    for (let g = 0; g + 1 < kept.length; g++) {
      const run = curve.slice(kept[g]!.on, kept[g + 1]!.on + 1)
      const shape = lineOf(run.map((v): P => [v.x, v.y]))
      const inner = run.slice(1, -1).map((v, j) => ({ s: shape.s[j + 1]!, v }))
      for (let i = kept[g]!.at + 1; i < kept[g + 1]!.at; i++) {
        const f = footOn(shape, pts[i]!.x, pts[i]!.y),
          v = { ...pts[i]!, x: f.x, y: f.y }
        slid.set(i, v)
        inner.push({ s: f.s, v })
      }
      inner.sort((a, b) => a.s - b.s)
      line.push(...inner.map((it) => it.v), run.at(-1)!)
    }
    return { line, slid }
  }
}

/**
 * The bends `easeBends` finds: tighter than `below` m over 40 m chords, as the lines' curvature check measures them
 * (`rail.map-test.ts`), eased to a spline bending `to` m at least, over `reach` m of the line either side of them, its fit 100
 * times `smoothGap`'s so it keeps to OSM's line: OSM draws the Pontremolese's tunnel north of Pontremoli, which no survey maps, in
 * bends of 173 m and 191 m; eased to 215 m the spline lies 0.6 m off OSM at most over a 600 m stretch (OSM lies 0.68 m from the
 * CTR at the median), where `smoothGap`'s own fit, spreading the bend to 230 m, lay 2.9 m off.
 */
const EASE = { below: 205, to: 215, fit: 1e-2, reach: 250, chord: 40, step: 2 } as const

/** The radius of the circle through three points, m (Infinity on a straight). */
const circumradius = (a: P, b: P, c: P): number => {
  const area2 = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]))
  return area2 < 1e-9
    ? Infinity
    : (Math.hypot(b[0] - a[0], b[1] - a[1]) *
        Math.hypot(c[0] - b[0], c[1] - b[1]) *
        Math.hypot(c[0] - a[0], c[1] - a[1])) /
        (2 * area2)
}

/**
 * Smooths the sorted `items` (as `smoothGap` has them) where a bend of OSM's own vertices (`free`: no survey guides them)
 * is tighter than the 200 m every line keeps, as `smoothGap` does between two matched runs: the stretch round it, `EASE.reach` m
 * either side or up to the nearest vertex `free` refuses, is replaced by a spline of at least `EASE.to` m bends, holding the
 * line's heading at both ends and the ids it carries on the curve (`moves` follow). A bend among vertices `free` refuses is
 * the survey's, and stays.
 */
export const easeBends = (
  items: Array<{ key: number; v: V }>,
  free: (v: V) => boolean,
  moves: Map<string, V>,
  keep: number,
): void => {
  const pts = items.map((it) => it.v),
    s = arcLengths(pts),
    total = s.at(-1)!
  const at = (d: number): P => {
    const p = pointOnLine(pts, s, d)
    return [p.x, p.y]
  }
  /** The last vertex at or before arc length d, and the first at or after it (the line's ends beyond it). */
  const before = (d: number) => {
      let i = 0
      while (i + 1 < s.length && s[i + 1]! <= d) i++
      return i
    },
    after = (d: number) => {
      let i = s.length - 1
      while (i > 0 && s[i - 1]! >= d) i--
      return i
    }
  // A vertex the survey holds stays: no window runs past it.
  const held = (i: number) => !free(pts[i]!)
  // The windows round the tight bends, merged where they meet: by item index.
  const windows: Array<[number, number]> = []
  for (let d = EASE.chord; d <= total - EASE.chord; d += EASE.step) {
    if (circumradius(at(d - EASE.chord), at(d), at(d + EASE.chord)) >= EASE.below) continue
    let lo = before(d - EASE.reach),
      hi = after(d + EASE.reach)
    // A bend with a held vertex within a chord of it is theirs.
    if (s.some((x, i) => Math.abs(x - d) <= EASE.chord && held(i))) continue
    for (let i = before(d); i > lo; i--)
      if (held(i)) {
        lo = i
        break
      }
    for (let i = after(d); i < hi; i++)
      if (held(i)) {
        hi = i
        break
      }
    // No free vertex between the ends the survey holds: its bend stays.
    if (hi - lo < 2) continue
    const last = windows.at(-1)
    if (last !== undefined && lo <= last[1]) last[1] = Math.max(last[1], hi)
    else windows.push([lo, hi])
  }
  // From the last, so the items before are where they were. A stretch the spline would move more than ROUND_OFF off OSM's line
  // (a 20° kink between 500 m straights, which only an arc inside the corner, `roundCorners`, keeps within OSM's accuracy) is
  // left as it is.
  for (const [lo, hi] of windows.toReversed()) {
    const trial = items.map((it) => ({ ...it })),
      tried = new Map(moves)
    const from = items.slice(lo, hi + 1).map((it): P => [it.v.x, it.v.y])
    smoothGap(trial, items[lo]!.key, items[hi]!.key, tried, keep, EASE.to, EASE.fit)
    const osm = lineOf(from)
    const near = trial
      .slice(lo, trial.length - (items.length - hi - 1))
      .every((it) => footOn(osm, it.v.x, it.v.y).d <= ROUND_OFF)
    if (!near) continue
    items.splice(0, items.length, ...trial)
    for (const [id, v] of tried) moves.set(id, v)
  }
}
