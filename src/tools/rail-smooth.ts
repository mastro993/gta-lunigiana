// Smoothing of the rail. The CTR's tracks are fitted as the curves their vertices sample
// (`smoothTrack`). Where no CTR track guides the rail between two stretches it does (tunnels),
// OSM draws those curves with few vertices (a 16° bend at the Terma tunnel's north portal), so the
// displaced OSM line is replaced by a smoothing spline that keeps its ends and, through two anchor
// points beyond each end, the CTR track's heading there. Elsewhere OSM's own corners are rounded
// along a curve through its vertices, or, between straights too long to curve through within
// OSM's accuracy, by an arc inside the corner (`roundCorners`).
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
 * How `roundCorners` rounds OSM's own rail where no survey guides it:
 * - `turn`: about what a vertex of a smooth curve turns once the map holds it (2.3° between `keep` = 0.05 m chords of a 250 m
 *   bend, and the 0.1 m grid's noise on that). OSM draws the Pontremolese's bends with a vertex turning 3–6° every 15–30 m, and
 *   the track showed each.
 * - `off`: within OSM's own accuracy (it lies 0.68 m from the CTR at the median, 3.11 m at p90).
 * - `radius`: a train feels none wider, and at `off` alone a 4° corner moved 1.5 m for an arc of 2.4 km.
 * - `near`: OSM's nodes lie 0.68 m off the track at the median, so a chord this short gives its heading to about ±5.5°
 *   (√2 × 0.68 m over 10 m), as much as a whole corner of the bends OSM draws. Those bends' own vertices, 15–30 m apart, are out
 *   of its reach and stay. Held there, the Pontremolese's bridge 842172344, 4.3 m on from an 11.4° corner and in line with the
 *   straight after it, took the whole turn in its 4.3 m, a bend of 107.4 m over 20 m chords.
 */
export const RAIL_ROUNDING = { turn: 3, off: 1.5, radius: 500, near: 10 } as const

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
  // From the last, so the items before are where they were. A stretch the spline would move more than `RAIL_ROUNDING.off` off OSM's line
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
      .every((it) => footOn(osm, it.v.x, it.v.y).d <= RAIL_ROUNDING.off)
    if (!near) continue
    items.splice(0, items.length, ...trial)
    for (const [id, v] of tried) moves.set(id, v)
  }
}
