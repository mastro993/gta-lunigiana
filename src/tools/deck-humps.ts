// Where a bridge's deck is humped over what crosses it: the fit of a chain's profile through its
// pins and bounds, fitted again, within reach of the decks that leave the road past what the map
// check accepts, with their bounds held at their own sample.
import type { Linear } from "./chains.ts"
import { type Here, type Laid } from "./lifted-runs.ts"
import { type Fit, fitProfile, RELAX_REACH, type Pin, type Profile } from "./profile-fit.ts"
import type { Bound } from "./profiles.ts"

/** How far past a deck a hump refits the profile, m. */
const HUMP_REACH = 150

/** How many times a class's grade limit the map check lets a road climb over 8 m (`map.map-test.ts`). */
const CHECKED = 1.5

/** The part of a pass's `Spec` (profiles.ts) the fit reads. */
interface FitSpec extends Fit {
  readonly ramps?: true
}

/**
 * Holds a bound of a kind on one sample (a deck's end, under several crossings) in `held` unless a
 * stricter one is there: the fit enforces one bound per sample.
 */
export const keepStrictest = (
  held: Map<string, Pin>,
  k: number,
  z: number,
  kind: "min" | "max",
  pulls?: false,
) => {
  const key = `${kind}:${k}`,
    was = held.get(key)
  if (was === undefined || (kind === "min" ? z > was.z : z < was.z))
    held.set(key, { k, z, kind, ...(pulls === false ? { pulls } : {}) })
}

/**
 * The level a clearance inside a deck or a bore asks one of its ends, at sample `k`: `z`, the
 * straight line between its ends as laid before the fit, moved as a whole to the bound; and
 * `eased`, the end's share of that move, whole where the bound lies in its half of the deck and,
 * past the middle, less by the ratio of its lever to the other end's; the end nearer a bound the
 * shares leave the deck off asks what is missing there too (`madeUp`). Moved whole for a crossing 10
 * m from its other end, the far end of Cesena's 62 m service bridge 1202071335 rose 8.0 m over its
 * ground to gain the deck 1.05 m; moved by their shares alone, its ends left it 0.67 m short (issue
 * #297).
 */
export interface Ask {
  readonly k: number
  readonly kind: "min" | "max"
  readonly z: number
  readonly eased: number
}

/** A clearance bound at `t` of the way from a deck's end `k0` to its end `k1` (their samples), z m a.s.l. */
interface Held {
  readonly k0: number
  readonly k1: number
  readonly t: number
  readonly kind: "min" | "max"
  readonly z: number
}

/**
 * What the nearer ends of `held`'s bounds ask past `asks`, their shares: where the straight deck
 * between the levels its two ends ask (an end that asks none as laid, `laid`) still misses a bound,
 * the end nearer it asks the level that brings the deck there. Each bound in turn, over what those
 * before it ask: the bounds at the two edges of a road under a deck's middle, met by the ends'
 * shares, ask nothing more.
 */
const madeUp = (
  held: ReadonlyArray<Held>,
  asks: ReadonlyArray<Ask>,
  laid: ArrayLike<number>,
): Array<Ask> => {
  const more: Array<Ask> = []
  for (const { k0, k1, t, kind, z } of held) {
    const strictest = kind === "min" ? Math.max : Math.min
    const level = (k: number) =>
      strictest(
        laid[k]!,
        ...[...asks, ...more].flatMap((a) => (a.k === k && a.kind === kind ? [a.eased] : [])),
      )
    const missing = z - (level(k0) * (1 - t) + level(k1) * t)
    if (kind === "min" ? missing <= 0 : missing >= 0) continue
    const k = t <= 0.5 ? k0 : k1,
      eased = level(k) + missing / Math.max(t, 1 - t)
    more.push({ k, kind, z: eased, eased })
  }
  return more
}

/** What `fitHumped` reads of a chain: the profile in `laid`, its pieces, its pins and its bounds. */
export interface HumpInput {
  /** The chain laid out on its profile `laid.p`, fitted in place. */
  readonly laid: Laid
  /** The chain's pieces, in order. */
  readonly items: ReadonlyArray<Linear>
  readonly spec: FitSpec
  /** The pins that always hold: the ends', the start's and the nodes' already set. */
  readonly pins: ReadonlyArray<Pin>
  /** The junction-reach bounds, by kind and sample (`keepStrictest`). */
  readonly strictest: ReadonlyMap<string, Pin>
  readonly bounds: ReadonlyArray<Bound>
  /** The ground's level at each sample, before the fit. */
  readonly ground0: Float64Array
}

/**
 * Fits the profile `input.laid.p` through its pins and bounds, then fits again the stretch round
 * each deck that left the road in excess of the grade the map check accepts, with the bounds that
 * hump it held at their own sample. Returns the pins the profile ends up fitted to, the bounds
 * held inside decks (`Here`), and what those inside them ask of their ends (`Ask`).
 */
export const fitHumped = ({ laid, items, spec, pins, strictest, bounds, ground0 }: HumpInput) => {
  const { p, runs, first, pieceOfSample, isLifted, isTunnel, deckOf, deckEnds } = laid
  // A bound inside a bridge or tunnel holds at both ends of its deck, straight between them (a
  // `tilt` bound, shifted along the deck's slope); with `ramps`, or a `here` bound, at its own sample.
  // A bound at a deck's end holds there alone: the straight deck keeps it, and carried to the other
  // end along the slope before the fit it held that end too (the A15's road-levels twin bounds at a
  // deck's ends, each from its twin's level there, would have bound each end twice).
  const natural = Float64Array.from(p.z)
  // `humps` are the decks (their first piece) whose bounds hold at their own sample, humping the
  // deck; `carried` maps each other deck a tilted `min` bound is carried across to its two ends.
  const place = (humps: ReadonlySet<number>) => {
    const all = [...pins],
      held = new Map(strictest),
      heres: Array<Here> = [],
      asks: Array<Ask> = [],
      across: Array<Held> = []
    const carried = new Map<number, ReadonlyArray<number>>()
    for (const b of bounds) {
      // The samples it may take: its own piece's, from its first vertex to its last.
      const on = b.on === undefined ? -1 : items.indexOf(b.on)
      const from = on < 0 ? 0 : p.vertexSample[first[on]!]!,
        to = on < 0 ? p.z.length - 1 : p.vertexSample[first[on]! + runs[on]!.length - 1]!
      let best = from,
        d2 = Number.MAX_VALUE
      for (let k = from; k <= to; k++) {
        const e = (p.x[k]! - b.x) ** 2 + (p.y[k]! - b.y) ** 2
        if (e < d2) [best, d2] = [k, e]
      }
      const i = pieceOfSample(Math.min(best, p.z.length - 2))
      const hump =
          b.tilt === true &&
          b.kind === "min" &&
          isLifted(i) &&
          !isTunnel(i) &&
          humps.has(deckOf(i)[0]),
        own = b.here === true || hump
      const ends =
        isLifted(i) && spec.ramps !== true && !own
          ? deckEnds(deckOf(i)).map((v) => p.vertexSample[v]!)
          : [best]
      const at = ends.includes(best) ? [best] : ends
      if (at.length > 1 && b.tilt === true && b.kind === "min" && !isTunnel(i))
        carried.set(deckOf(i)[0], at)
      const [k0, k1] = [at[0]!, at.at(-1)!],
        t = k1 === k0 ? 0 : (p.s[best]! - p.s[k0]!) / (p.s[k1]! - p.s[k0]!),
        deck = p.z[k0]! + (p.z[k1]! - p.z[k0]!) * t
      if (at.length > 1 && b.kind !== undefined && !own)
        across.push({ k0, k1, t, kind: b.kind, z: b.z })
      for (const k of at) {
        const z = b.tilt === true ? b.z + p.z[k]! - deck : b.z
        if (b.kind === undefined) all.push({ k, z })
        else {
          keepStrictest(held, k, z, b.kind, b.pulls)
          if (!isLifted(i) || own) continue
          const off = z - p.z[k]!,
            lever = at.length === 1 ? 1 : k === k0 ? (1 - t) / t : t / (1 - t)
          if (b.kind === "min" ? off > 0 : off < 0)
            asks.push({ k, kind: b.kind, z, eased: p.z[k]! + off * Math.min(1, lever) })
        }
      }
      if (own && isLifted(i) && spec.ramps !== true)
        heres.push({ deck: deckOf(i)[0], pin: { k: best, z: b.z, kind: b.kind } })
    }
    return { pins: [...all, ...held.values()], heres, carried, asks, across }
  }
  /**
   * How far the steepest stretch at grade of 8 m (the check's window) within RELAX_REACH of the
   * samples `ends` stands past the grade `map.map-test.ts` accepts of a road, CHECKED times its
   * pass's grade plus the 0.1 m rounding of an elevation over 8 m, and past the climb of the
   * ground there; 0 when none does.
   */
  const excess = (ends: ReadonlyArray<number>) => {
    let worst = 0
    for (let k = 0, j = 0; k + 1 < p.z.length; k++) {
      while (j + 1 < p.z.length && p.s[j]! - p.s[k]! < 8) j++
      const run = p.s[j]! - p.s[k]!
      if (
        run > 0 &&
        !isLifted(pieceOfSample(k)) &&
        !isLifted(pieceOfSample(Math.min(j, p.z.length - 2))) &&
        ends.some(
          (e) => Math.min(Math.abs(p.s[k]! - p.s[e]!), Math.abs(p.s[j]! - p.s[e]!)) <= RELAX_REACH,
        )
      )
        worst = Math.max(
          worst,
          Math.abs(p.z[j]! - p.z[k]!) / run -
            Math.max(CHECKED * spec.grade + 0.0125, Math.abs(ground0[j]! - ground0[k]!) / run),
        )
    }
    return worst
  }
  let placed = place(new Set())
  const asks = [...placed.asks, ...madeUp(placed.across, placed.asks, p.z)]
  fitProfile(p, spec, placed.pins)
  // Only the decks whose neighbourhood stands in excess hump, and only the stretch within
  // HUMP_REACH of them is fitted again (decks whose stretches meet, as one): a chain is one fit,
  // and refitting a far deck that needed none moved it.
  const stands = [...placed.carried]
    .filter(([, ends]) => excess(ends) > 0)
    .map(([deck, ends]) => {
      const at = ends.map((k) => p.s[k]!)
      return {
        decks: [deck],
        ends: [...ends],
        s0: Math.min(...at) - HUMP_REACH,
        s1: Math.max(...at) + HUMP_REACH,
      }
    })
    .sort((x, y) => x.s0 - y.s0)
  const clusters: Array<(typeof stands)[number]> = []
  for (const c of stands) {
    const last = clusters.at(-1)
    if (last !== undefined && c.s0 <= last.s1) {
      last.decks.push(...c.decks)
      last.ends.push(...c.ends)
      last.s1 = Math.max(last.s1, c.s1)
    } else clusters.push(c)
  }
  const humped = new Set<number>()
  for (const { decks, ends, s0, s1 } of clusters) {
    let a = 0,
      b = p.z.length - 1
    while (p.s[a]! < s0) a++
    while (p.s[b]! > s1) b--
    const flat = Float64Array.from(p.z),
      was = excess(ends),
      candidate = place(new Set([...humped, ...decks]))
    const window: Profile = {
      x: p.x.slice(a, b + 1),
      y: p.y.slice(a, b + 1),
      s: p.s.slice(a, b + 1),
      z: natural.slice(a, b + 1),
      vertexSample: [],
    }
    const held = candidate.pins
      .filter((q) => q.k >= a && q.k <= b)
      .map((q) => ({ ...q, k: q.k - a }))
    for (const k of [a, b])
      if (!held.some((q) => q.k === k - a && q.kind === undefined))
        held.push({ k: k - a, z: flat[k]! })
    fitProfile(window, spec, held)
    p.z.set(window.z, a)
    if (excess(ends) < was) for (const d of decks) humped.add(d)
    else p.z.set(flat)
  }
  if (humped.size > 0) placed = place(humped)
  return { pins: placed.pins, heres: placed.heres, carried: placed.carried, asks }
}
