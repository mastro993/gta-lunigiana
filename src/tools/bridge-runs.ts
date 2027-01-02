// The runs of the bridges: the pieces OSM cuts one bridge into, joined end to end again, and the
// places along one. The supports are laid out along them (supports.ts).
import { jointsOf, roadSlab } from "./deck-ground.ts"
import { liftOf, type Line } from "./deck-space.ts"
import type { RoadF } from "./features.ts"

/** A run: its pieces in order, each walked from its last vertex where `back`, and where it starts along the run; and its length, m. */
export interface Run {
  readonly pieces: ReadonlyArray<{
    readonly way: number
    readonly back: boolean
    readonly from: number
    readonly length: number
  }>
  readonly length: number
  /** Whether each end is an outer one, where the deck meets the ground: else it joins other decks there. */
  readonly outer: readonly [boolean, boolean]
}

/** A flat line's length, m. */
const lengthOf = (pts: ReadonlyArray<number>): number => {
  let length = 0
  for (let k = 0; k + 3 < pts.length; k += 2)
    length += Math.hypot(pts[k + 2]! - pts[k]!, pts[k + 3]! - pts[k + 1]!)
  return length
}

/** The runs of the bridges among `ways` (their shipped `lines`), a fork or a crossing on a deck ending one. */
export const runsOf = (ways: ReadonlyArray<RoadF>, lines: ReadonlyArray<Line>): Array<Run> => {
  const decks = ways.flatMap((r, i) => (r.bridge === true ? [i] : [])),
    joints = jointsOf(decks.map((i) => roadSlab(ways[i]!, lines[i]!)))
  /** The one deck joined end to end to deck `d` at its end `e`, and its end there. */
  const nextTo = (d: number, e: 0 | 1): readonly [number, 0 | 1] | undefined => {
    const others = joints[d]![e],
      o = others[0]
    if (others.length !== 1 || o === undefined) return undefined
    for (const f of [0, 1] as const) {
      const pts = lines[decks[o]!]!.pts,
        own = lines[decks[d]!]!.pts,
        at = (p: ReadonlyArray<number>, end: 0 | 1) => (end === 0 ? 0 : p.length - 2)
      if (
        pts[at(pts, f)] === own[at(own, e)] &&
        pts[at(pts, f) + 1] === own[at(own, e) + 1] &&
        joints[o]![f].length === 1 &&
        joints[o]![f][0] === d
      )
        return [o, f]
    }
    return undefined
  }
  const taken = new Set<number>(),
    runs: Array<Run> = []
  decks.forEach((_, d) => {
    if (taken.has(d)) return
    // Back to the run's first piece, then along it; a loop starts where it was met.
    let first = d,
      enter: 0 | 1 = 0
    for (let n = nextTo(d, 0); n !== undefined && n[0] !== d; n = nextTo(first, enter)) {
      first = n[0]
      enter = n[1] === 0 ? 1 : 0
    }
    const start = first,
      startEnd = enter,
      pieces: Array<Run["pieces"][number]> = []
    let from = 0,
      last = 0,
      lastEnd: 0 | 1 = 1
    for (let at: readonly [number, 0 | 1] | undefined = [first, enter]; at !== undefined;) {
      const [piece, end] = at
      if (taken.has(piece)) break
      taken.add(piece)
      const length = lengthOf(lines[decks[piece]!]!.pts)
      pieces.push({ way: decks[piece]!, back: end === 1, from, length })
      from += length
      last = piece
      lastEnd = end === 0 ? 1 : 0
      at = nextTo(piece, lastEnd)
    }
    runs.push({
      pieces,
      length: from,
      outer: [joints[start]![startEnd].length === 0, joints[last]![lastEnd].length === 0],
    })
  })
  return runs
}

/** A place on a run: the point, the way along it there (a unit), the deck's top, m a.s.l., and its carriageway's width, m. */
export interface Place {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly top: number
  readonly w: number
}

/** The place `s` m along `run`, one of the runs of `ways` (their shipped `lines`). */
export const placeOn = (
  run: Run,
  ways: ReadonlyArray<RoadF>,
  lines: ReadonlyArray<Line>,
  s: number,
): Place => {
  const piece = run.pieces.find(({ from, length }) => s <= from + length) ?? run.pieces.at(-1)!,
    { pts, z } = lines[piece.way]!,
    way = ways[piece.way]!,
    n = z.length
  let left = Math.max(0, s - piece.from)
  for (let k = 0; ; k++) {
    const [a, b] = piece.back ? [n - 1 - k, n - 2 - k] : [k, k + 1],
      dx = pts[2 * b]! - pts[2 * a]!,
      dy = pts[2 * b + 1]! - pts[2 * a + 1]!,
      length = Math.hypot(dx, dy)
    if ((left > length || length === 0) && k + 2 < n) {
      left -= length
      continue
    }
    const t = length === 0 ? 0 : Math.min(1, left / length)
    return {
      x: pts[2 * a]! + dx * t,
      y: pts[2 * a + 1]! + dy * t,
      ux: dx / (length || 1),
      uy: dy / (length || 1),
      top: z[a]! + (z[b]! - z[a]!) * t + liftOf(way),
      w: way.w,
    }
  }
}

/** How far apart a deck is read for its lowest top, m. */
const READ = 2

/**
 * How low the top of `run`, one of the runs of `ways` (their shipped `lines`), comes between `from` and `to` m along it, m a.s.l.,
 * and past its ends that of the ways that go on from there: a ramp falls lower than the deck it climbs to.
 */
export const lowestTop = (ways: ReadonlyArray<RoadF>, lines: ReadonlyArray<Line>) => {
  /** Each bridge's end's place: every way with a vertex there, and which. */
  const meeting = new Map<string, Array<readonly [way: number, k: number]>>(),
    key = (pts: ReadonlyArray<number>, k: number) => `${pts[2 * k]},${pts[2 * k + 1]}`
  ways.forEach((r, i) => {
    const { pts, z } = lines[i]!
    if (r.bridge === true) for (const k of [0, z.length - 1]) meeting.set(key(pts, k), [])
  })
  lines.forEach(({ pts, z }, i) => z.forEach((_, k) => meeting.get(key(pts, k))?.push([i, k])))
  /** The lowest top within `left` m of a run's end at vertex `k0` of way `i0`, along every way from there. */
  const past = (i0: number, k0: number, left: number): number => {
    let low = Infinity
    for (const [i, k] of meeting.get(key(lines[i0]!.pts, k0)) ?? [])
      for (const step of [-1, 1]) {
        const { pts, z } = lines[i]!,
          lift = liftOf(ways[i]!)
        let rest = left
        for (let j = k; rest > 0 && j + step >= 0 && j + step < z.length; j += step) {
          const length = Math.hypot(
              pts[2 * (j + step)]! - pts[2 * j]!,
              pts[2 * (j + step) + 1]! - pts[2 * j + 1]!,
            ),
            t = Math.min(1, rest / (length || 1))
          low = Math.min(low, z[j]! + (z[j + step]! - z[j]!) * t + lift)
          rest -= length
        }
      }
    return low
  }
  return (run: Run, from: number, to: number): number => {
    const first = run.pieces[0]!,
      last = run.pieces.at(-1)!,
      endOf = (way: number) => lines[way]!.z.length - 1
    let low = Infinity
    for (let s = Math.max(0, from); s < Math.min(run.length, to); s += READ)
      low = Math.min(low, placeOn(run, ways, lines, s).top)
    low = Math.min(low, placeOn(run, ways, lines, Math.min(run.length, to)).top)
    if (from < 0) low = Math.min(low, past(first.way, first.back ? endOf(first.way) : 0, -from))
    if (to > run.length)
      low = Math.min(low, past(last.way, last.back ? 0 : endOf(last.way), to - run.length))
    return low
  }
}
