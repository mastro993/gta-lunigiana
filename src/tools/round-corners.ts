// The rounding of a line OSM draws as a few straights with a corner at each vertex: a curve through
// its vertices, or an arc inside a corner between straights too long to curve through. The rail's
// (conflate.ts) and the roads' (road-curves.ts), each by its own `Rounding`.
import { Ops } from "@typeonce/ritmo-math"

import type { P, V } from "./geometry.ts"
import { footOn, lineOf, simplifyLine } from "./rail-match.ts"

/** What `roundCorners` rounds, and how far it may go from the line it is given. */
export interface Rounding {
  /** A vertex turning more than this is a corner to round, degrees. */
  readonly turn: number
  /**
   * How far a rounded segment may bow off the line's, m. Farther, the vertices lie too far apart to say where the line bends,
   * and it takes an arc inside the corner, which passes it within this (`roundThrough`).
   */
  readonly off: number
  /** The widest arc a corner takes, m. */
  readonly radius: number
  /** A vertex nearer a sharper corner beside it than this, m, sets the curve no heading: it slides onto the curve through the others. */
  readonly near: number
  /** How near the curve the vertices kept of it hold the line, m. */
  readonly keep: number
  /**
   * How a sharp turn stays one: an arc inside a corner passes it, and a curve through it bows, by less than `off`: from all of it
   * at `from` degrees down to the `off` here at `to` and over. A corner whose neighbours within `reach` m turn the same way by half
   * as much or more between them is a point of a curve, a hairpin's among them: a curve through it may bow by all of `off`.
   * Unset, every corner gives way by all of it.
   */
  readonly sharp?: {
    readonly from: number
    readonly to: number
    readonly off: number
    readonly reach: number
  }
  /**
   * How far from either end a segment too long for a bend's chord curves, m; past it the segment stays straight. A segment between
   * two turns the same way, neither over twice the other, is a chord of one bend, and curves all along. Unset, every segment does.
   */
  readonly lead?: number
}

/** A point the curve goes through: a vertex (`at`, its index in the line given), or one of an arc's ends or a straight's, at the corner `of`. */
interface Control {
  readonly v: V
  readonly at: number
  readonly of: number
  readonly arc: boolean
  /** Where a long segment's straight starts or ends (`Rounding.lead`). */
  readonly on?: true
}

/** The spline is sampled every this many m or less before it is simplified. */
const SAMPLE = 1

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

/** How far the line turns at `v` between `a` and `b`, degrees, left positive. */
const signedTurn = (a: V, v: V, b: V) => {
  const h0 = Ops.atan2(v.y - a.y, v.x - a.x),
    h1 = Ops.atan2(b.y - v.y, b.x - v.x)
  return Ops.atan2(Ops.sin(h1 - h0), Ops.cos(h1 - h0)) * (180 / Math.PI)
}
/** How far the line turns at `v` between `a` and `b`, degrees. */
export const turnOf = (a: V, v: V, b: V) => Math.abs(signedTurn(a, v, b))

/** How far an arc inside a corner turning `turn` degrees may pass it, m: `off`, and less the sharper it is (`Rounding.sharp`). */
const cutOf = (turn: number, { off, sharp }: Rounding): number => {
  if (sharp === undefined) return off
  const t = Math.max(0, Math.min(1, (turn - sharp.from) / (sharp.to - sharp.from)))
  return off + (sharp.off - off) * t
}

/** How far the curve through vertex `i` of `pts` may bow off the segments beside it, m: `cutOf`, and `off` at a point of a curve. */
const bowAt = (pts: ReadonlyArray<V>, i: number, by: Rounding): number => {
  if (by.sharp === undefined || i <= 0 || i >= pts.length - 1) return by.off
  const turnAt = (k: number) => signedTurn(pts[k - 1]!, pts[k]!, pts[k + 1]!),
    own = turnAt(i)
  let beside = 0
  for (const dir of [-1, 1])
    for (let k = i + dir, far = 0; k > 0 && k < pts.length - 1; k += dir) {
      far += Math.hypot(pts[k]!.x - pts[k - dir]!.x, pts[k]!.y - pts[k - dir]!.y)
      if (far > by.sharp.reach) break
      beside += Math.max(0, turnAt(k) * Math.sign(own))
    }
  return beside >= Math.abs(own) / 2 ? by.off : cutOf(Math.abs(own), by)
}

/**
 * `pts` with its corners rounded: each segment one of whose ends is a corner `rounds` allows (turning more than `by.turn`) follows
 * the centripetal Catmull–Rom spline through the line's vertices where that bows no more than `by.off` m off it, else an arc
 * inside the corner (`roundThrough`); beside a sharp turn, less than that (`Rounding.sharp`). Every vertex stays where it is, ids and all, but such an arc's corner, and one within
 * `by.near` of a sharper corner beside it, where `moves` allows: each goes to its foot on the curve, within `by.off` of where it
 * was (else the near one stays a vertex of the curve). The new vertices carry no id. OSM draws curves with few vertices: Aulla's
 * rail tunnel 140772193 turned 11.4° between 41 and 52 m segments, a bend of 100.9 m over 20 m chords.
 */
export const roundCorners = (
  pts: ReadonlyArray<V>,
  rounds: (i: number) => boolean,
  moves: (i: number) => boolean,
  by: Rounding,
): Array<V> => {
  const n = pts.length
  const turn = (i: number) => (i <= 0 || i >= n - 1 ? 0 : turnOf(pts[i - 1]!, pts[i]!, pts[i + 1]!))
  const slides = new Set<number>()
  for (let i = 1; i + 1 < n; i++)
    for (const j of [i - 1, i + 1])
      if (
        moves(i) &&
        rounds(j) &&
        turn(j) > by.turn &&
        turn(j) > turn(i) &&
        Math.hypot(pts[j]!.x - pts[i]!.x, pts[j]!.y - pts[i]!.y) < by.near
      )
        slides.add(i)
  for (;;) {
    const { line, slid } = roundThrough(pts, rounds, moves, by, slides)
    const far = [...slid].filter(
      ([i, at]) => slides.has(i) && Math.hypot(at.x - pts[i]!.x, at.y - pts[i]!.y) > by.off,
    )
    if (far.length === 0) return line
    for (const [i] of far) slides.delete(i)
  }
}

/**
 * `roundCorners`'s line through the vertices of `pts` but those `slides` holds, and where each of those lands on it (`slid`,
 * by its index in `pts`). A corner whose curve through its neighbours would bow more than `by.off` off a segment of it is
 * no point on the line OSM traced but where two of its straights meet, too long to say where the line bends between them:
 * it follows an arc inside the corner from one straight to the other, the widest up to `by.radius` that passes the corner
 * within `by.off` and takes at most half of either straight, and the corner goes to its foot on it (`slid` too); a corner
 * `moves` holds stays one. The Pontremolese's tunnels north of Aulla turn 9° at 946219202 and 3810624666 between straights of
 * 143–257 m, which no curve through their far vertices rounds within 1.5 m: left at a point, the turn was a bend of 127.6 m over
 * 20 m chords.
 */
const roundThrough = (
  pts: ReadonlyArray<V>,
  rounds: (i: number) => boolean,
  moves: (i: number) => boolean,
  by: Rounding,
  slides: ReadonlySet<number>,
) => {
  const base = pts.flatMap((v, at) => (slides.has(at) ? [] : [{ v, at }]))
  const nb = base.length
  const free = (j: number) => rounds(base[j]!.at)
  const nodes = base.map((q) => q.v),
    bows = nodes.map((_, j) => bowAt(nodes, j, by))
  const corner = (j: number) =>
    j > 0 && j < nb - 1 && free(j) && turnOf(base[j - 1]!.v, base[j]!.v, base[j + 1]!.v) > by.turn
  /** How far the line turns at vertex `j` of `base`, degrees, left positive; 0 where it is no corner. */
  const bend = (j: number) =>
    corner(j) ? signedTurn(base[j - 1]!.v, base[j]!.v, base[j + 1]!.v) : 0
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
    // The arc's tangent length: its middle as far from the corner as `cutOf` lets it, its radius by.radius, or half the shorter straight.
    const widest = Math.min(cutOf(half * (360 / Math.PI), by) / (1 / Ops.cos(half) - 1), by.radius)
    const t = Math.min(widest * Ops.tan(half), l0 / 2, l1 / 2)
    const r = t / Ops.tan(half),
      side = Math.sign(turn)
    const from = { x: v.x - u0.x * t, y: v.y - u0.y * t },
      to = { x: v.x + u1.x * t, y: v.y + u1.y * t }
    const centre = { x: from.x - u0.y * r * side, y: from.y + u0.x * r * side }
    const steps = Math.max(2, Math.ceil((r * Math.abs(turn)) / SAMPLE))
    const along = Array.from({ length: steps + 1 }, (_, k): P => {
      const phi = (turn * k) / steps,
        dx = from.x - centre.x,
        dy = from.y - centre.y
      return [
        centre.x + dx * Ops.cos(phi) - dy * Ops.sin(phi),
        centre.y + dx * Ops.sin(phi) + dy * Ops.cos(phi),
      ]
    })
    return { from, to, pts: simplifyLine(along, by.keep) }
  }
  /** The corners the track rounds by an arc inside them, by their place in `base`. */
  const arcs = new Map<number, ReturnType<typeof arcOf>>()
  for (;;) {
    // The control points: OSM's vertices (`at`, their index in `pts`), each corner with an arc in place of its ends (`arc`).
    const ends = base.flatMap((q, j): Array<Control> => {
      const arc = arcs.get(j)
      return arc === undefined
        ? [{ v: q.v, at: q.at, of: j, arc: false }]
        : [
            { v: arc.from, at: -1, of: j, arc: true },
            { v: arc.to, at: -1, of: j, arc: true },
          ]
    })
    // And on each segment that is no chord of a bend, where its straight starts past a bend and where it ends before one (`on`).
    const c = ends.flatMap((q, k): Array<Control> => {
      const next = ends[k + 1]
      if (by.lead === undefined || next === undefined || next.of === q.of) return [q]
      const len = Math.hypot(next.v.x - q.v.x, next.v.y - q.v.y),
        [t0, t1] = [q.arc ? 0 : bend(q.of), next.arc ? 0 : bend(next.of)]
      if (len <= 2 * by.lead + SAMPLE || (t0 * t1 > 0 && t0 / t1 <= 2 && t1 / t0 <= 2)) return [q]
      const on = (from: Control, to: Control): Control => ({
        v: {
          x: from.v.x + ((to.v.x - from.v.x) * by.lead!) / len,
          y: from.v.y + ((to.v.y - from.v.y) * by.lead!) / len,
        },
        at: -1,
        of: from.of,
        arc: false,
        on: true,
      })
      return [q, ...(t0 === 0 ? [] : [on(q, next)]), ...(t1 === 0 ? [] : [on(next, q)])]
    })
    const m = c.length
    const rounded = (k: number) => !c[k]!.arc && c[k]!.on !== true && corner(c[k]!.of)
    const segs: Array<ReadonlyArray<P>> = []
    let more = false
    for (let k = 0; k + 1 < m; k++) {
      const q1 = c[k]!,
        q2 = c[k + 1]!,
        p1 = q1.v,
        p2 = q2.v,
        len = Math.hypot(p2.x - p1.x, p2.y - p1.y)
      const steps = Math.ceil(len / SAMPLE)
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
      const bow = Math.min(...[q1, q2].map((q) => (q.arc || q.on ? by.off : bows[q.of]!)))
      if (curve.every((q) => off(q) <= bow)) {
        segs.push(
          simplifyLine([[p1.x, p1.y], ...curve.map((q): P => [q.x, q.y]), [p2.x, p2.y]], by.keep),
        )
        continue
      }
      // An arc inside each corner of it whose straights either side OSM draws (`rounds`), and the curves through again.
      for (const q of [q1, q2])
        if (
          !q.arc &&
          q.on !== true &&
          moves(base[q.of]!.at) &&
          corner(q.of) &&
          free(q.of - 1) &&
          free(q.of + 1)
        ) {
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
    const kept = c.flatMap((q, k) => (q.at < 0 ? [] : [{ at: q.at, on: on[k]! }]))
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
