// Where two ways cross on two levels (an overpass, a road's tunnel under another, a path's or steps'
// bridge or tunnel): the way below keeps the rail bridge's clearance under the one above, its
// `maxheight` (UNDERPASS when untagged, PERSON under a path or steps) plus a DECK. The profiles fit
// the two one after the other, and the one fitted second takes the bound: it dips under the way
// above it, or, a bridge or a tunnel, rises over the way below. A bridge or a tunnel in an earlier
// pass than the other road (ROAD_PASSES) takes it too, from that road's natural level, as the rail
// does over a tagged underpass: a junction pinned under a slip road's bridge held a Cesena service
// road 1.6 m under it, and the Secante's tunnels ran 2.8 m under Cesena's streets; so does a road's
// tunnel under a path or steps at grade, which no road pass fits. A road at grade never rises over a
// tunnel, and no road takes a bound from a path's or steps' bridge or tunnel, nor a road's bridge
// from a path or steps at grade under it: their pass (PATH_PASS) comes after every road's, and they
// take it (`clearances`, path-approaches.ts). A road at grade whose centreline never crosses a
// bridge's, but which runs along under its edge as far as the middle of its nearer lane
// (deck-lanes.ts), is under it too: it dips under the deck fitted before it. One chain crossing
// itself takes both bounds from one natural level. Each bound holds across the other way's carriageway, from its
// level abeam. And two carriageways of one road that overlap in plan keep on one level there
// (`TWINS`), a deck or a bore of one at both its ends.
import { footReach, isDrivable, ONE_LEVEL, UNDERPASS } from "../sim/map/kinds.ts"
import { DECK, type Linear, lifted } from "./chains.ts"
import { laneReach, lanesUnderDecks } from "./deck-lanes.ts"
import { CORRIDOR, walkSide } from "./deck-space.ts"
import type { RoadF } from "./features.ts"
import {
  along,
  arcLengths,
  boxesMeet,
  crossings,
  lineBox,
  nearestAlong,
  pointAt,
  type V,
} from "./geometry.ts"
import { type Bound, ROAD_PASSES } from "./profiles.ts"

/**
 * Clear height under a path's or steps' bridge, or in its tunnel, where the way under it is a path
 * or steps with no `maxheight` tag, m: a pedestrian underpass's least headroom, over a person's
 * 1.8 m (`PERSON_HEIGHT`).
 */
const PERSON = 2.5
/** Half the spacing of the profile samples, m (`resample` in profile-fit.ts: at most 4 m apart): how far apart a crossing's bounds lie. */
export const SPREAD = 2
/** The step a way is walked by to find how far it runs under or over another's carriageway, m. */
const STEP = 0.5
/**
 * How far past the clearance a bound from the other road's natural level reaches, m (TUNED): a
 * junction pinned under a bridge can hold the road below over its natural level (by 0.18 m under
 * a Cesena slip road's bridge, which then kept 5.32 m).
 */
const SLACK = 0.3
/**
 * How far apart in level two carriageways of one road keep where they overlap in plan, m: on one
 * level by the level rule (ONE_LEVEL), with the levels check's 0.5 m to spare for the profiles'
 * 0.1 m rounding and a rolled truck's wheels. Fitted each alone, the A15's carriageways north of the
 * Aulla junction overlap by up to 2.8 m while their decks stood 1.2–2.7 m apart.
 */
export const TWINS = ONE_LEVEL - 0.5

/** How far under its clearance a crossing's fit may leave a bridge over a road before the pass is fitted in another order, m: the profiles' 0.1 m rounding. */
export const UNMET = 0.1

/** Mean of `ground` along `l` within 35 m (arc length) of `s`: a line's natural level before it is profiled. */
export const naturalAt = (
  ground: (x: number, y: number) => number,
  l: Linear,
  s: number,
): number => {
  const ss = arcLengths(l.pts),
    xs = l.pts.map((v) => v.x),
    ys = l.pts.map((v) => v.y)
  let sum = 0,
    n = 0
  for (let d = Math.max(0, s - 35); d <= Math.min(ss.at(-1)!, s + 35); d += 2, n++)
    sum += ground(along(ss, xs, d), along(ss, ys, d))
  return sum / Math.max(1, n)
}

/**
 * The pass that fits `r`: its index in ROAD_PASSES, the path pass's after them for a path's or
 * steps' bridge or tunnel (PATH_PASS), and none (Infinity) for a path or steps at grade, which
 * follows the terrain.
 */
const passOf = (r: RoadF): number => {
  const i = ROAD_PASSES.findIndex((p) => (p.classes as ReadonlyArray<string>).includes(r.cls))
  return i >= 0 ? i : lifted(r) ? ROAD_PASSES.length : Infinity
}

/** Whether `r` is a path's or steps' bridge or tunnel: fitted after every road (PATH_PASS). */
const pathDeck = (r: RoadF): boolean => passOf(r) === ROAD_PASSES.length

/** A way's OSM level: its `layer`, else 1 on a bridge, −1 in a tunnel, 0 at grade. */
const levelOf = (r: {
  readonly bridge?: boolean
  readonly tunnel?: boolean
  readonly layer?: number
}): number => r.layer ?? (r.bridge === true ? 1 : r.tunnel === true ? -1 : 0)

/**
 * Whether road `a` passes over road `b` where they cross with no shared node: it is a bridge or `b`
 * a tunnel, and its OSM level is higher. Ways on one level that cross without a shared node say
 * nothing of which is on top.
 */
export const passesOver = (
  a: { readonly bridge?: boolean; readonly tunnel?: boolean; readonly layer?: number },
  b: { readonly bridge?: boolean; readonly tunnel?: boolean; readonly layer?: number },
): boolean => (a.bridge === true || b.tunnel === true) && levelOf(a) > levelOf(b)

/**
 * Bounds on `l` where it crosses `other` at arc length `s`: every SPREAD m along it from `s` as far
 * as it runs under or over `other`'s carriageway (within `other.w` / 2 of its centreline), and
 * SPREAD m past that on either side, each `level` of the arc length of `other`'s point nearest it.
 * A bound holds at the profile sample nearest its point, and the samples (at most 4 m apart)
 * nearest the outermost bracket that stretch, so the profile between them keeps the bound across
 * the carriageway too: bound where the centrelines cross alone, a track under the A15's bridge
 * 136455101 kept 5.5 m there and 5.23 m under the deck's edge, 5 m along it.
 */
const across = (
  l: Linear,
  s: number,
  other: { readonly pts: ReadonlyArray<V>; readonly w: number },
  level: (at: number) => number,
  kind: "min" | "max",
): Array<Bound> => {
  const arc = arcLengths(l.pts),
    arcOther = arcLengths(other.pts),
    end = arc.at(-1)!
  const at = (d: number) => pointAt(l.pts, arc, Math.min(end, Math.max(0, d)))
  const abeam = (d: number) => {
    const { x, y } = at(d)
    return nearestAlong(other.pts, arcOther, x, y)
  }
  /** How many SPREAD steps from `s` toward `dir` reach past the carriageway, and one more. */
  const steps = (dir: 1 | -1) => {
    let a = 0
    while (s + dir * a >= 0 && s + dir * a <= end && abeam(s + dir * a).d <= other.w / 2) a += STEP
    return Math.ceil(a / SPREAD) + 1
  }
  const out: Array<Bound> = []
  for (let k = -steps(-1); k <= steps(1); k++) {
    const { x, y } = at(s + k * SPREAD)
    out.push({ x, y, z: level(abeam(s + k * SPREAD).s), kind, tilt: true, on: l })
  }
  return out
}

/** One crossing's clearances on a path or steps at grade (`clearanceAcross`): its bounds, and those of them under the other way. */
export interface Clearance {
  readonly bounds: ReadonlyArray<Bound>
  /** The bounds within the reach of the other way's line, short of the brackets past it. */
  readonly under: ReadonlyArray<Bound>
  /** Under a bridge, the deck's own level across its carriageway, which the way takes where it runs over the deck instead (`clearancesAtGrade` in path-pass.ts). */
  readonly deck: ReadonlyArray<Bound>
}

/**
 * The clearance `l` (a path or steps at grade) keeps where it crosses `other` (a deck over it or a
 * bore under it) at arc length `s`: `across` it as far as `half` m off its line, but only abeam of
 * it, strictly between its ends. Past an end the nearest point of `other` is that end, whose level
 * is the ground's where a deck meets it: the sidewalk 1473703399 by the SS62 at Sarzana, 5.8 m past
 * the end of the sidewalk's bridge 1474250671 the build pins at the ground, took its 4 m under that
 * ground and dug 4.4 m under the terrain beside the road's core.
 */
export const clearanceAcross = (
  l: Linear,
  s: number,
  other: { readonly pts: ReadonlyArray<V> },
  half: number,
  level: (at: number) => number,
  kind: "min" | "max",
): Clearance => {
  const arc = arcLengths(other.pts),
    end = arc.at(-1)!,
    bounds: Array<Bound> = [],
    under: Array<Bound> = []
  for (const b of across(l, s, { pts: other.pts, w: 2 * half }, level, kind)) {
    const o = nearestAlong(other.pts, arc, b.x, b.y)
    if (o.s <= 0 || o.s >= end) continue
    bounds.push(b)
    if (o.d <= half) under.push(b)
  }
  return { bounds, under, deck: [] }
}

/** A chain, its members in order. */
type Chain = ReadonlyArray<{ readonly item: Linear }>

/**
 * The deck or bore of `chain` round member `i`, first and last: the consecutive bridge (or tunnel)
 * members round it, which a fit lays straight from end to end (`deckOf` in lifted-runs.ts).
 */
const deckOf = (chain: Chain, i: number): readonly [number, number] => {
  const tunnel = chain[i]!.item.tunnel === true
  const joins = (k: number) => lifted(chain[k]!.item) && (chain[k]!.item.tunnel === true) === tunnel
  let a = i,
    b = i
  while (a > 0 && joins(a - 1)) a--
  while (b + 1 < chain.length && joins(b + 1)) b++
  return [a, b]
}

/** The ends of deck [a, b] of `chain`, each with its member: its first and last members' ends no other member of it shares. */
const deckEnds = (chain: Chain, a: number, b: number): Array<readonly [V, Linear]> => {
  const meets = (v: V, l: Linear) =>
    [l.pts[0]!, l.pts.at(-1)!].some((u) => u.x === v.x && u.y === v.y)
  const ends = (k: number, next: number) => {
    const l = chain[k]!.item
    return [l.pts[0]!, l.pts.at(-1)!]
      .filter((v) => a === b || !meets(v, chain[next]!.item))
      .map((v) => [v, l] as const)
  }
  return a === b ? ends(a, a) : [...ends(a, a + 1), ...ends(b, b - 1)]
}

/**
 * Where two oneway carriageways of one road (one `ref`, a pass's) overlap in plan, sharing no node
 * and neither over the other: the points of each, SPREAD m apart along it, its carriageway's edge
 * past the other's, each with the arc length of the other's nearest point (`at`). Two streets of a
 * town stacked on two levels share no `ref`.
 */
const twinsOf = (roads: ReadonlyArray<RoadF>) => {
  const out: Array<{
    readonly on: RoadF
    readonly other: RoadF
    readonly x: number
    readonly y: number
    readonly at: number
  }> = []
  const byRef = new Map<string, Array<RoadF>>()
  for (const r of roads)
    if (r.oneway === true && r.ref !== undefined && passOf(r) < ROAD_PASSES.length)
      byRef.set(r.ref, [...(byRef.get(r.ref) ?? []), r])
  for (const list of byRef.values())
    for (const a of list)
      for (const b of list) {
        const reach = (a.w + b.w) / 2,
          [ax0, ay0, ax1, ay1] = lineBox(a.pts),
          [bx0, by0, bx1, by1] = lineBox(b.pts)
        if (a === b || ax0 > bx1 + reach || bx0 > ax1 + reach || ay0 > by1 + reach) continue
        if (by0 > ay1 + reach || passesOver(a, b) || passesOver(b, a)) continue
        if (a.pts.some((v) => v.id !== undefined && b.pts.some((u) => u.id === v.id))) continue
        const arcA = arcLengths(a.pts),
          arcB = arcLengths(b.pts)
        for (let s = 0; s <= arcA.at(-1)!; s += SPREAD) {
          const { x, y } = pointAt(a.pts, arcA, s),
            o = nearestAlong(b.pts, arcB, x, y)
          if (o.d < reach) out.push({ on: a, other: b, x, y, at: o.s })
        }
      }
  return out
}

/** Those of `items` that name one of a chain's roads (`of`), in their order. */
const byRoad = <T>(items: ReadonlyArray<T>, of: (item: T) => ReadonlyArray<Linear>) => {
  const at = new Map<Linear, Array<number>>()
  items.forEach((item, k) => {
    for (const road of of(item)) (at.get(road) ?? at.set(road, []).get(road)!).push(k)
  })
  return (chain: Chain): Array<T> =>
    [...new Set(chain.flatMap((m) => at.get(m.item) ?? []))]
      .sort((a, b) => a - b)
      .map((k) => items[k]!)
}

/** What the bounds are read from: the roads, the uncarved ground, whether a road's profile is already fitted, and a fitted road's z at arc length s. */
interface LevelsInput {
  readonly roads: ReadonlyArray<RoadF>
  readonly ground: (x: number, y: number) => number
  readonly fitted: (l: Linear) => boolean
  readonly zAt: (l: Linear, s: number) => number
}

/**
 * The crossings on two levels a fit keeps the clearance at (`over`: a way over a drivable road, or
 * over or under a path's or steps' bridge or tunnel, or a road's bridge over a path or steps at
 * grade, which keeps its approaches' level as the path dips under it: `clearances`), and the bounds they
 * put on a chain's profile: a way below a fitted one, or a tunnel below a later pass's road or a
 * path at grade (at its natural level), its clearance under it (`max`), one that runs along under a
 * fitted deck's edge (`lanesUnderDecks`) all along it; a bridge, its clearance over
 * the way below, fitted or, in a later pass or at grade, at its natural level, and a tunnel over a
 * fitted way below it (`min`), each across the other's carriageway (`across`); and a carriageway,
 * within TWINS of its twin's fitted level where they overlap at grade, and at both ends of a deck
 * or a bore of it that overlaps (`twinsOf`, both). And the level of the road deck a path's or
 * steps' bridge ends on (`deckUnder`).
 */
export const roadLevels = ({ roads, ground, fitted, zAt }: LevelsInput) => {
  const box = roads.map((r) => lineBox(r.pts))
  const shared = (a: RoadF, b: RoadF, x: number, y: number) =>
    a.pts.some(
      (v) =>
        v.id !== undefined &&
        Math.hypot(v.x - x, v.y - y) < 0.1 &&
        b.pts.some((u) => u.id === v.id),
    )
  // The at-grade roads each node of theirs is on, by id.
  const roadsAt = new Map<string, Array<RoadF>>()
  for (const r of roads)
    if (!lifted(r) && isDrivable(r.cls))
      for (const v of r.pts)
        if (v.id !== undefined) roadsAt.set(v.id, [...(roadsAt.get(v.id) ?? []), r])
  /**
   * Whether `down`, a path or steps at grade, runs at (x, y) inside the carriageway of a road at
   * grade that `up`, a path's or steps' bridge, leaves from: it is that road's sidewalk there, and
   * the two are still on the road's level.
   */
  const sidewalk = (up: RoadF, down: RoadF, x: number, y: number) =>
    pathDeck(up) &&
    up.bridge === true &&
    !lifted(down) &&
    !isDrivable(down.cls) &&
    [up.pts[0]!, up.pts.at(-1)!].some((v) =>
      (v.id === undefined ? [] : (roadsAt.get(v.id) ?? [])).some(
        (r) => nearestAlong(r.pts, arcLengths(r.pts), x, y).d <= r.w / 2,
      ),
    )
  // Every pair one of which passes over the other, by the way above, then the way below: a bridge
  // over any way, and any way but a bridge over a tunnel.
  const pairs: Array<readonly [number, number]> = []
  roads.forEach((r, i) => {
    if (r.bridge !== true && r.tunnel !== true) return
    roads.forEach((o, j) => {
      if (i === j || !boxesMeet(box[i]!, box[j]!)) return
      if (r.bridge === true && passesOver(r, o)) pairs.push([i, j])
      if (r.tunnel === true && o.bridge !== true && passesOver(o, r)) pairs.push([j, i])
    })
  })
  pairs.sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const over = pairs.flatMap(([i, j]) => {
    const up = roads[i]!,
      down = roads[j]!
    if (!isDrivable(down.cls) && !pathDeck(up) && !pathDeck(down) && lifted(down)) return []
    const clear = (down.maxheight ?? (isDrivable(down.cls) ? UNDERPASS : PERSON)) + DECK
    return crossings(up.pts, down.pts)
      .filter((c) => !shared(up, down, c.x, c.y) && !sidewalk(up, down, c.x, c.y))
      .map((c) => ({ up, down, c, clear, beside: false }))
  })
  // And the roads that run along under a bridge's edge, their centrelines never crossing its own.
  for (const { up, down, c } of lanesUnderDecks(roads, passesOver))
    over.push({ up, down, c, clear: (down.maxheight ?? UNDERPASS) + DECK, beside: true })
  const overBy = byRoad(over, ({ up, down }) => [up, down]),
    twinsBy = byRoad(twinsOf(roads), ({ on }) => [on])
  /** Whether `a` is fitted after `b` for sure: in a later pass, or never (a path or steps at grade). */
  const later = (a: RoadF, b: RoadF) => passOf(a) > passOf(b)
  /** The bounds on `chain` from the crossings it has a road of, and from its carriageways' twins. */
  const bounds = (chain: Chain): Array<Bound> => {
    const has = (l: Linear) => chain.some((m) => m.item === l)
    const within = (x: number, y: number, z: number, on: Linear): Array<Bound> => [
      { x, y, z: z - TWINS, kind: "min", on },
      { x, y, z: z + TWINS, kind: "max", on },
    ]
    // Where a carriageway at grade overlaps its twin, fitted before it: on its level. A deck or a
    // bore overlapping it anywhere is one straight piece, its ends each on the level of the twin's
    // pieces it overlaps abeam of that end: bound where they overlap and carried to its ends along
    // its slope before the fit, the A15's Parma carriageway's bridge at Calcinara (136414830),
    // overlapping its twin's midway alone, stood 5.1 m under it at its south end, its approach
    // sagging 8.1 m under the twin's and climbing 6.7% on.
    const level: Array<Bound> = []
    const decks = new Map<number, readonly [number, Set<RoadF>]>()
    for (const { on, other, x, y, at } of twinsBy(chain)) {
      if (has(other) || !fitted(other)) continue
      if (!lifted(on)) {
        level.push(...within(x, y, zAt(other, at), on))
        continue
      }
      const [a, b] = deckOf(
        chain,
        chain.findIndex((m) => m.item === on),
      )
      const [, partners] = decks.get(a) ?? decks.set(a, [b, new Set()]).get(a)!
      partners.add(other)
    }
    for (const [a, [b, partners]] of decks)
      for (const [v, on] of deckEnds(chain, a, b)) {
        let least = Infinity,
          z = 0
        for (const other of partners) {
          const o = nearestAlong(other.pts, arcLengths(other.pts), v.x, v.y)
          if (o.d < least) [least, z] = [o.d, zAt(other, o.s)]
        }
        level.push(...within(v.x, v.y, z, on))
      }
    const crossed = overBy(chain).flatMap(({ up, down, c, clear, beside }): Array<Bound> => {
      if (beside) {
        // The road under the edge dips under a fitted deck as far as it runs under it, and a deck
        // fitted after the road climbs over it. A deck fitted before it keeps its level.
        const half = laneReach(up, down)
        if (has(up) === has(down)) return []
        if (has(down) && fitted(up))
          return clearanceAcross(
            down,
            c.sb,
            up,
            half,
            (at) => zAt(up, at) - clear,
            "max",
          ).bounds.map((b) => ({ ...b, pulls: false }))
        if (has(up) && fitted(down))
          return [
            ...clearanceAcross(up, c.sa, down, half, (at) => zAt(down, at) + clear, "min").bounds,
          ]
        return []
      }
      if (has(up) && has(down)) {
        // A chain over itself (the SR445's loop at Gassano runs under its own bridge, 13.6 m from
        // where it leaves it): one fit sets both, so both are bound from one natural level, the
        // road below's under a bridge (it stays SLACK over it at most), the road above's over a
        // tunnel (the road above stays SLACK under it at least, as no road at grade rises over one).
        const below =
          up.bridge === true
            ? naturalAt(ground, down, c.sb) + SLACK
            : naturalAt(ground, up, c.sa) - SLACK - clear
        return [
          ...across(down, c.sb, up, () => below, "max"),
          ...across(up, c.sa, down, () => below + clear, "min"),
        ]
      }
      if (has(down)) {
        // Any way dips under a fitted one above it; a tunnel also under the natural level of a later
        // pass's road or of a path at grade (a bridge in a later pass rises over the way instead):
        // the aisles of Aulla's covered car park (maxheight 2.1 m) ran 0.4–2.1 m under its footways;
        // and of a road at grade of its own pass fitted after it, which never rises over it: the
        // A15's slip road 1364364906, fitted before the A12's 23487716 over it, stood 0.36 m over it.
        if (fitted(up)) return across(down, c.sb, up, (at) => zAt(up, at) - clear, "max")
        const after = later(up, down) || (!lifted(up) && passOf(up) === passOf(down))
        if (down.tunnel !== true || !after || pathDeck(up)) return []
        const above = naturalAt(ground, up, c.sa) - SLACK
        return across(down, c.sb, up, () => above - clear, "max")
      }
      // Only a bridge rises, or a tunnel over a fitted way under it (a path's underpass over a
      // road's, or two bores of one pass, the lower fitted first): a road at grade over a tunnel
      // keeps its level (a car park's ramp under a square in Cesena lifted the square 5.6 m). A
      // road's bridge keeps its approaches' level over a path or steps at grade, which dips under
      // it instead (`clearances`).
      if (up.bridge !== true && !(up.tunnel === true && fitted(down))) return []
      if (!pathDeck(up) && !lifted(down) && !isDrivable(down.cls)) return []
      if (fitted(down)) return across(up, c.sa, down, (at) => zAt(down, at) + clear, "min")
      if (!(later(down, up) || risen.has(down)) || pathDeck(down)) return []
      const below = naturalAt(ground, down, c.sb) + SLACK
      return across(up, c.sa, down, () => below + clear, "min")
    })
    return [...crossed, ...level]
  }
  /** The bridges short of their clearance over a fitted road crossing under them, and the tunnels under a fitted one over them, by more than UNMET. */
  const short = (): Set<Linear> => {
    const out = new Set<Linear>()
    for (const { up, down, c, clear, beside } of over)
      if (!beside && fitted(up) && fitted(down) && zAt(up, c.sa) - zAt(down, c.sb) < clear - UNMET)
        out.add(up.bridge === true ? up : down)
    return out
  }
  const risen = new Set<Linear>()
  const unmet = <C extends Chain>(
    chains: ReadonlyArray<C>,
    rank: (chain: C) => number,
  ): Array<C> => {
    const chainOf = new Map<Linear, C>()
    for (const chain of chains) for (const { item } of chain) chainOf.set(item, chain)
    const short = new Set<C>()
    for (const { up, down, c, clear, beside } of over) {
      const above = chainOf.get(up),
        below = chainOf.get(down)
      if (
        beside ||
        up.bridge !== true ||
        above === undefined ||
        below === undefined ||
        above === below
      )
        continue
      if (rank(above) < rank(below) && zAt(up, c.sa) - zAt(down, c.sb) < clear - UNMET)
        short.add(below)
    }
    return [...short]
  }
  const rise = (chain: Chain) => {
    for (const { item } of chain) risen.add(item)
  }
  /**
   * The clearances each path or steps at grade keeps where it crosses a fitted way on another level
   * (path-approaches.ts), one a crossing: over a tunnel, its clearance over the bore (`min`), and
   * under a bridge, a road's or a path's, its clearance under the deck (`max`), each across the
   * other's carriageway and abeam of it (`clearanceAcross`), so a way running along under a deck
   * keeps it all along: the steps 374756566, 45 m under the A15's 10.2 m deck by its north end at
   * Santo Stefano di Magra, bound where the two centrelines cross alone, would have climbed back to
   * 1.2 m under it within the levels check's 3.99 m.
   */
  const clearances = (): Map<RoadF, Array<Clearance>> => {
    const out = new Map<RoadF, Array<Clearance>>()
    const add = (piece: RoadF, clearance: Clearance) =>
      out.set(piece, [...(out.get(piece) ?? []), clearance])
    const atGrade = (r: RoadF) => !lifted(r) && !isDrivable(r.cls)
    for (const { up, down, c, clear } of over)
      if (atGrade(up) && down.tunnel === true && fitted(down))
        add(
          up,
          clearanceAcross(up, c.sa, down, down.w / 2, (at) => zAt(down, at) + clear, "min"),
        )
      else if (atGrade(down) && up.bridge === true && fitted(up)) {
        // As far off the deck's line as its walk walls read a way under it (deck-walls.ts), so it
        // keeps a corridor through the low space: bound only across the A15's carriageway and 2 m
        // past along the steps, which run under it at 6°, they climbed back to 1.65 m under it 6.6 m
        // off its line, inside the walls' reach, and kept none: a walker in their cut came up onto
        // the deck past its side.
        const walls = walkSide(up) + footReach(down.cls, down.w) + CORRIDOR
        const top = (at: number) => zAt(up, at)
        add(down, {
          ...clearanceAcross(down, c.sb, up, walls, (at) => top(at) - clear, "max"),
          deck: clearanceAcross(down, c.sb, up, up.w / 2, top, "max").bounds.map(
            ({ x, y, z, on }) => ({ x, y, z, ...(on === undefined ? {} : { on }) }),
          ),
        })
      }
    return out
  }
  /**
   * The level of a fitted road's bridge of `piece`'s OSM level (of any, with `anyLevel`) that `v`,
   * an end of `piece` (a path's or steps' bridge), stands on: within a walker's reach of its deck
   * (`footReach`) and the path's half-width, its end included, as a sidewalk drawn flush with its
   * road's bridge ends a few centimetres short of it or past it; undefined where none. A sidewalk
   * drawn as its own bridge beside its road's ends on the road's deck.
   */
  const deckUnder = (v: V, piece: RoadF, anyLevel = false): number | undefined => {
    let level: number | undefined,
      least = Infinity
    roads.forEach((r, i) => {
      if (r === piece || r.bridge !== true || !fitted(r)) return
      if (!anyLevel && levelOf(r) !== levelOf(piece)) return
      const reach = footReach(r.cls, r.w) + piece.w / 2,
        [x0, y0, x1, y1] = box[i]!
      if (v.x < x0 - reach || v.x > x1 + reach || v.y < y0 - reach || v.y > y1 + reach) return
      const arc = arcLengths(r.pts),
        { d, s } = nearestAlong(r.pts, arc, v.x, v.y)
      if (d < reach && d < least) [level, least] = [zAt(r, s), d]
    })
    return level
  }
  return { over, bounds, short, unmet, rise, clearances, deckUnder }
}
