// The profile fit for the map build: a line resampled into a profile every few metres (`resample`),
// smoothed, fitted to a grade limit through hard pins and bounds (`fitProfile`), and thinned to the
// samples whose straight lines keep within a tolerance of it (`keepSamples`). terrain.ts writes the
// fitted profiles into the terrain grid.
import { arcLengths, pointAt, type V } from "./geometry.ts"

/** A polyline resampled every ~`step` m: positions, arc lengths and the sample index of each original vertex (a curve's own, the sample nearest it). */
export interface Profile {
  readonly x: Array<number>
  readonly y: Array<number>
  readonly s: Array<number>
  readonly z: Float64Array
  readonly vertexSample: Array<number>
}

/**
 * An `extra` arc length this near a vertex takes the vertex's sample, and this near an even sample
 * moves that sample to it, m: the map stores points to 0.1 m, so a sample nearer another would be
 * written onto it.
 */
const EXTRA_GAP = 0.5

/**
 * Resamples `pts` every ~`step` m, each vertex a sample but a curve's own (`V.curve`), which the samples follow: with a sample
 * at each, a metre or two apart, the smoothing, a mean of samples, leant to the bends, and the bumps written between vertices
 * that close took trucks off 130 km of road. Plus a sample at each of the `extra` arc
 * lengths along it (a junction overlap's end, junction-overlaps.ts), its level `zAt` there.
 */
export const resample = (
  pts: ReadonlyArray<V>,
  step: number,
  zAt: (x: number, y: number) => number,
  extra: ReadonlyArray<number> = [],
): Profile => {
  const s = arcLengths(pts)
  const x: Array<number> = [],
    y: Array<number> = [],
    ss: Array<number> = [],
    vertexSample: Array<number> = []
  for (let i = 0, next = 1; i < pts.length; i = next) {
    vertexSample[i] = x.length
    x.push(pts[i]!.x)
    y.push(pts[i]!.y)
    ss.push(s[i]!)
    if (i + 1 === pts.length) break
    next = i + 1
    while (pts[next]!.curve === true) next++
    const curved = next > i + 1,
      len = s[next]! - s[i]!,
      n = curved ? Math.round(len / step) : Math.floor(len / step),
      from = x.length - 1
    // The even samples between the two vertices, and the `extra` arc lengths strictly between them,
    // each in place of the even sample within EXTRA_GAP of it.
    const even = Array.from({ length: Math.max(0, n - 1) }, (_, k) => ((k + 1) / n) * len),
      added: Array<number> = []
    for (const e of extra) {
      const o = e - s[i]!
      if (o <= EXTRA_GAP || o >= len - EXTRA_GAP) continue
      if (added.some((a) => Math.abs(a - o) <= EXTRA_GAP)) continue
      const j = even.findIndex((a) => Math.abs(a - o) <= EXTRA_GAP)
      if (j >= 0) even.splice(j, 1)
      added.push(o)
    }
    for (const o of [...even, ...added].sort((a, b) => a - b)) {
      const t = o / len
      const at = curved
        ? pointAt(pts, s, s[i]! + o)
        : {
            x: pts[i]!.x + (pts[i + 1]!.x - pts[i]!.x) * t,
            y: pts[i]!.y + (pts[i + 1]!.y - pts[i]!.y) * t,
          }
      x.push(at.x)
      y.push(at.y)
      ss.push(s[i]! + o)
    }
    // The next vertex's sample is the one after these.
    for (let v = i + 1, k = from; v < next; v++) {
      const d = (q: number) => Math.abs((ss[q] ?? s[next]!) - s[v]!)
      while (k < x.length && d(k + 1) < d(k)) k++
      vertexSample[v] = k
    }
  }
  return { x, y, s: ss, z: Float64Array.from(x, (xi, k) => zAt(xi, y[k]!)), vertexSample }
}

/** Linear interpolation from a (t = 0) to b (t = 1). */
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** What a road's level is written to, m. */
const CM = 0.01

/**
 * Samples of `p` to keep between samples `from` and `to` so that straight lines between kept
 * samples stay within `tol` m of the profile: the `fixed` samples (OSM vertices) plus a
 * Douglas-Peucker pick in (s, z) between each pair of them, and each sample that keeps a maximum of
 * `bounds` the line there would pass: within `tol` of its profile, Cesena's underpass 74378012 stood
 * 0.15 m short of its clearance.
 */
export const keepSamples = (
  p: Profile,
  fixed: ReadonlyArray<number>,
  tol = 0.25,
  bounds: ReadonlyArray<Pin> = [],
): Array<number> => {
  const keep = new Set(fixed),
    caps = new Map(bounds.flatMap((b) => (b.kind === "max" ? [[b.k, b.z] as const] : [])))
  const rec = (a: number, b: number) => {
    let worst = tol,
      at = -1
    for (let k = a + 1; k < b; k++) {
      const line = lerp(p.z[a]!, p.z[b]!, (p.s[k]! - p.s[a]!) / (p.s[b]! - p.s[a]! || 1)),
        over = line > Math.max(p.z[k]!, caps.get(k) ?? Infinity) + CM,
        d = over ? Infinity : Math.abs(p.z[k]! - line)
      if (d > worst) [worst, at] = [d, k]
    }
    if (at < 0) return
    keep.add(at)
    rec(a, at)
    rec(at, b)
  }
  for (let i = 0; i + 1 < fixed.length; i++) rec(fixed[i]!, fixed[i + 1]!)
  return [...keep].sort((x, y) => x - y)
}

/** Moving average over +-`half` m of arc length (window shrinks at the ends). */
export const smooth = (p: Profile, half: number): void => {
  const out = new Float64Array(p.z.length)
  let lo = 0,
    hi = 0,
    sum = 0
  for (let k = 0; k < p.z.length; k++) {
    while (hi < p.z.length && p.s[hi]! <= p.s[k]! + half) sum += p.z[hi++]!
    while (p.s[lo]! < p.s[k]! - half) sum -= p.z[lo++]!
    out[k] = sum / (hi - lo)
  }
  p.z.set(out)
}

/** Hard elevation at sample `k`; `min`/`max` make it a bound that only binds when the fit crosses it. */
export interface Pin {
  readonly k: number
  readonly z: number
  readonly kind?: "min" | "max"
  /**
   * Whether a hard pin, or a bound the fit broke, pulls the profile round it toward its level before the fit (over FADE m):
   * false holds its own sample alone. A junction overlap's pins hold so (junction-overlaps.ts): a
   * few side by side pulled with their full weight, and the road past them, dragged toward the
   * junction's level for 30 m, fell 2 m below its own line and climbed back at 25%. So do the bounds
   * of a road all along a deck's edge (`Bound.pulls`).
   */
  readonly pulls?: false
}

const FADE = 30 // m over which a pin pulls the profile before the grade fit
const CAP = 4 // m a fitted profile may stray from the smoothed ground before its grade limit is relaxed there
/** Largest factor a fit raises a grade limit by, unless its pass sets its own (tertiary 15%, rail 3.75%). */
export const RELAX = 1.5
/** How far around a stray sample its segments get relaxed, m. */
export const RELAX_REACH = 60

/** Envelope of z within the grade budget `t` (cumulative grade x arc length): `dir` = 1 the highest profile at or below z, -1 the lowest at or above. */
const envelope = (t: Float64Array, z: Float64Array, dir: 1 | -1): Float64Array => {
  const e = Float64Array.from(z)
  for (let k = 1; k < e.length; k++)
    e[k] = dir * Math.min(dir * e[k]!, dir * e[k - 1]! + t[k]! - t[k - 1]!)
  for (let k = e.length - 2; k >= 0; k--)
    e[k] = dir * Math.min(dir * e[k]!, dir * e[k + 1]! + t[k + 1]! - t[k]!)
  return e
}

/** One fit through hard pins: pins pulled in over FADE m (but those at the samples `still`), midpoint of the two grade envelopes (cut and fill split evenly), then each stretch clamped into its two pins' cones. */
const fitOnce = (
  p: Profile,
  natural: Float64Array,
  t: Float64Array,
  pins: ReadonlyArray<Pin>,
  still: ReadonlySet<number>,
): void => {
  const z = Float64Array.from(natural)
  for (let k = 0; k < z.length; k++) {
    let wsum = 0,
      dsum = 0
    for (const pn of pins) {
      if (still.has(pn.k)) continue
      const w = Math.max(0, 1 - Math.abs(p.s[k]! - p.s[pn.k]!) / FADE)
      wsum += w
      dsum += w * (pn.z - natural[pn.k]!)
    }
    z[k] = z[k]! + dsum / Math.max(1, wsum)
  }
  const lo = envelope(t, z, 1),
    hi = envelope(t, z, -1)
  for (let k = 0; k < z.length; k++) z[k] = (lo[k]! + hi[k]!) / 2
  const sorted = [...pins].sort((a, b) => a.k - b.k)
  for (let k = 0, i = -1; k < z.length; k++) {
    while (i + 1 < sorted.length && sorted[i + 1]!.k <= k) i++
    const a = sorted[i],
      b = sorted[i + 1]
    const da = a ? t[k]! - t[a.k]! : 0,
      db = b ? t[b.k]! - t[k]! : 0
    const up = Math.min(a ? a.z + da : Number.MAX_VALUE, b ? b.z + db : Number.MAX_VALUE)
    const down = Math.max(a ? a.z - da : -Number.MAX_VALUE, b ? b.z - db : -Number.MAX_VALUE)
    if (down <= up + 1e-9) z[k] = Math.min(up, Math.max(down, z[k]!))
    else if (a && b) z[k] = lerp(a.z, b.z, (p.s[k]! - p.s[a.k]!) / (p.s[b.k]! - p.s[a.k]!)) // conflicting pins: a straight line
  }
  p.z.set(z)
}

/**
 * How far every pin and bound of a fit, each at its own level, lets the profile stand within the
 * grade budget `t`, by sample: `lo` the lowest level the pins and the minimums leave it, `hi` the
 * highest the pins and the maximums do.
 */
const reachOf = (
  pins: ReadonlyArray<Pin>,
  t: Float64Array,
): { readonly lo: Float64Array; readonly hi: Float64Array } => {
  const lo = new Float64Array(t.length).fill(-Infinity),
    hi = new Float64Array(t.length).fill(Infinity)
  for (const { k, z, kind } of pins) {
    if (kind !== "max") lo[k] = Math.max(lo[k]!, z)
    if (kind !== "min") hi[k] = Math.min(hi[k]!, z)
  }
  return { lo: envelope(t, lo, -1), hi: envelope(t, hi, 1) }
}

/**
 * The pins a fit holds, in `hard`'s order: each at its level, but a broken bound (`kinds`, by sample)
 * past it where the broken bounds beside it, with no other pin between, reach within the grade budget
 * `t`: a minimum raised to the reach down from them and a maximum lowered to the reach up, so that two
 * bounds the fit broke side by side are met within the grade rather than in a step between them.
 * Pinned each at its own level, the A12's Livorno carriageway kept its Vara bridge's end at 29.56 m,
 * 5.5 m over the road under it, and the sample 4.2 m on at its twin's level less 1.5 m, 28.06 m: the
 * straight line between the two fell 36%. None is moved past what every other pin and bound at its
 * own level allows within the grade (`reach`, `reachOf`): a minimum is raised no higher than the
 * reach of the maximums and the pins (a junction's, a chain's end's), the maximum at its own sample
 * among them, and a maximum lowered no lower than the minimums' and the pins'. Raised past a
 * junction's reach, a bound of the SS330's ramp 1388645825 at Albiano took up the climb from that
 * junction to the one 17.6 m away, and left the 5.6 m 1250443404 before it climbing 87%; raised past
 * the maximum at its own sample, which a pinned sample no longer checks, a track's minimum beside
 * its twin left the rail 206182844 falling 36.6% at (−19005, −3660), its twins 3.63 m apart.
 * Nor is a bound raised from a junction's pin: its level is set.
 */
const heldPins = (
  hard: ReadonlyMap<number, number>,
  kinds: ReadonlyMap<number, "min" | "max">,
  t: Float64Array,
  reach: { readonly lo: Float64Array; readonly hi: Float64Array },
): Array<Pin> => {
  const at = new Map(hard)
  const ks = [...hard.keys()].sort((a, b) => a - b)
  for (const order of [ks, [...ks].reverse()]) {
    let last: number | undefined
    for (const k of order) {
      const kind = kinds.get(k)
      if (kind !== undefined && last !== undefined) {
        const by = Math.abs(t[k]! - t[last]!),
          from = at.get(last)!,
          own = hard.get(k)!
        at.set(
          k,
          kind === "min"
            ? Math.max(own, Math.min(Math.max(at.get(k)!, from - by), reach.hi[k]!))
            : Math.min(own, Math.max(Math.min(at.get(k)!, from + by), reach.lo[k]!)),
        )
      }
      last = kind === undefined ? undefined : k
    }
  }
  return [...hard.keys()].map((k) => ({ k, z: at.get(k)! }))
}

/** How far either side of a segment the ground's climb is read over (`climbOf`), m. */
const CLIMB_REACH = 40
/** How many times the ground's climb a road's grade limit rises to where that is steeper (`Fit.climbs`). */
const CLIMB_ROOM = 1.5

/**
 * The ground's climb at each segment of `p` (its levels `z`): the grade between the samples
 * CLIMB_REACH m either side of it, the window cut at the profile's ends (ADR 0014). Near an end the
 * road so follows the climb of the ground beside it, and a low step within CLIMB_REACH m of an end
 * reads steeper than it would farther in: shifted inward to keep its length, the window read a
 * lane's climb up a bank from its junction over the flatter ground past the bank's top, and held it
 * under the bank (service road 412659437 at (−8607, 5701), 2 m under it).
 */
const climbOf = (p: Profile, z: Float64Array): Float64Array => {
  const n = z.length,
    out = new Float64Array(Math.max(0, n - 1))
  for (let j = 0, a = 0, b = 1; j + 1 < n; j++) {
    while (p.s[j]! - p.s[a]! > CLIMB_REACH) a++
    while (b + 1 < n && p.s[b + 1]! - p.s[j + 1]! <= CLIMB_REACH) b++
    out[j] = Math.abs(z[b]! - z[a]!) / (p.s[b]! - p.s[a]! || 1)
  }
  return out
}

/** What a fit holds a profile to: the grade limit, how far it may rise to stay near the ground, and whether it follows the ground's climb. */
export interface Fit {
  readonly grade: number
  /** How many times `grade` the fit may raise the limit to stay within CAP m of the ground: RELAX when unset. */
  readonly relax?: number
  /** Whether the limit at each segment rises to CLIMB_ROOM times the ground's climb there (`climbOf`) where that is steeper, up to `relax` times `grade`: a road's (ADR 0014). */
  readonly climbs?: true
}

/**
 * Grade-limited fit of the (smoothed) profile through `pins`, each segment's limit `grade` or, with
 * `climbs`, CLIMB_ROOM times the ground's climb where that is steeper, up to `relax` times `grade`.
 * Violated bounds become pins, held within the grade of the pins beside them (`heldPins`), and the
 * fit is redone; where it strays more than CAP m from the smoothed ground, the grade limit of the
 * surrounding RELAX_REACH m is raised step by step, up to `relax` times `grade`.
 */
export const fitProfile = (
  p: Profile,
  { grade, relax = RELAX, climbs }: Fit,
  pins: ReadonlyArray<Pin>,
): void => {
  const natural = Float64Array.from(p.z),
    n = p.z.length
  const g = new Float64Array(Math.max(0, n - 1)).fill(grade)
  if (climbs === true)
    climbOf(p, natural).forEach(
      (c, j) => (g[j] = Math.min(grade * relax, Math.max(grade, CLIMB_ROOM * c))),
    )
  const hard = new Map<number, number>()
  for (const pn of pins) if (pn.kind === undefined && !hard.has(pn.k)) hard.set(pn.k, pn.z)
  const still = new Set(
    pins.filter((pn) => pn.kind === undefined && pn.pulls === false).map((pn) => pn.k),
  )
  const bounds = pins.filter((pn) => pn.kind !== undefined)
  /** The kind of each bound broken and pinned, by its sample. */
  const kinds = new Map<number, "min" | "max">()
  for (let round = 0; round < 12; round++) {
    const t = new Float64Array(n)
    for (let k = 1; k < n; k++) t[k] = t[k - 1]! + g[k - 1]! * (p.s[k]! - p.s[k - 1]!)
    fitOnce(p, natural, t, heldPins(hard, kinds, t, reachOf(pins, t)), still)
    const broken = bounds.filter(
      (b) => !hard.has(b.k) && (b.kind === "min" ? p.z[b.k]! < b.z - 1e-6 : p.z[b.k]! > b.z + 1e-6),
    )
    for (const b of broken) {
      hard.set(b.k, b.z)
      kinds.set(b.k, b.kind!)
      if (b.pulls === false) still.add(b.k)
    }
    let relaxed = false
    for (let k = 0; k < n; k++) {
      if (Math.abs(p.z[k]! - natural[k]!) <= CAP) continue
      for (let j = 0; j + 1 < n; j++)
        if (Math.abs(p.s[j]! - p.s[k]!) <= RELAX_REACH && g[j]! < grade * relax)
          [g[j], relaxed] = [Math.min(grade * relax, g[j]! * 1.1), true]
    }
    if (broken.length === 0 && !relaxed) return
  }
}
