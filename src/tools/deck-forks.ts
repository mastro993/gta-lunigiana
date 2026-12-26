// Where a road's bridge forks off one fitted before it (a ramp off a viaduct, from a vertex of the
// viaduct's): their decks overlap until the fork's line leaves the other's surface, and the game
// reads one ground where they do (`groundZ`), so the fork keeps the other's level that far and falls
// or climbs from there. A road at grade keeps to a road it runs along only where it crosses it
// (`CROSS` in junction-overlaps.ts), as held along it, it left its own ground on a bank; a deck
// stands on none.
import type { V } from "./geometry.ts"
import { levelAt, type Met, overlapsOf } from "./junction-overlaps.ts"
import { type Here, type Laid, onKnots } from "./lifted-runs.ts"
import type { Bound } from "./profiles.ts"

/** How far past one of a deck's bounds a fork's bend may take it, m: the profiles' 0.1 m rounding. */
const UNMET = 0.1

/** A deck's fork off another: the arc length along the chain of the shared vertex and of the end of their overlap, and the other's level there. */
interface Fork {
  readonly at: number
  readonly end: number
  readonly z: number
}

/**
 * The forks of a chain through `pts` off the decks fitted before (`decksAt`, by node): from each
 * end of a bridge of its own, `onBridge` by segment, that shares a node with one of them, out to
 * where its line leaves the last surface of theirs.
 */
export const forksOf = (
  pts: ReadonlyArray<V>,
  onBridge: (segment: number) => boolean,
  decksAt: (id: string) => ReadonlyArray<Met>,
  pointAt: (s: number) => { readonly x: number; readonly y: number },
): Array<Fork> =>
  overlapsOf(pts, onBridge, decksAt, Infinity).map(({ at, end, near }) => {
    const { x, y } = pointAt(end)
    return { at, end, z: levelAt(near, x, y) }
  })

/**
 * The bends (`Here`) that hold each deck of the fitted chain `laid` at the level of the deck it
 * forks off where it leaves its surface: none for a fork inside a deck (its line runs straight
 * through), nor where the rest of the deck would then climb or fall past `grade`, nor where the deck,
 * so bent, would break one of its own `bounds` (by piece) by more than UNMET and by more than the
 * fit left it: a ramp keeps its clearance over or under a road it crosses soon after its fork.
 */
export const forkBends = (
  laid: Laid,
  forks: ReadonlyArray<Fork>,
  grade: number,
  bounds: (first: number, last: number) => ReadonlyArray<Bound>,
): Array<Here> => {
  const { p, pieceOfSample, deckOf, deckEnds } = laid
  /** The sample nearest arc length `s`. */
  const sampleAt = (s: number) => {
    let best = 0
    for (let k = 1; k < p.s.length; k++)
      if (Math.abs(p.s[k]! - s) < Math.abs(p.s[best]! - s)) best = k
    return best
  }
  return forks.flatMap(({ at, end, z }): Array<Here> => {
    const k = sampleAt(end),
      [deck, last] = deckOf(pieceOfSample(Math.min(k, p.z.length - 2))),
      [k0, k1] = deckEnds([deck, last]).map((v) => p.vertexSample[v]!) as [number, number],
      from = sampleAt(at),
      to = from === k0 ? k1 : from === k1 ? k0 : undefined
    if (to === undefined || k <= k0 || k >= k1) return []
    if (Math.abs(p.z[to]! - z) > grade * Math.abs(p.s[to]! - p.s[k]!)) return []
    const line = [
      { k: k0, z: p.z[k0]! },
      { k, z },
      { k: k1, z: p.z[k1]! },
    ]
    const breaks = bounds(deck, last).some((b) => {
      let j = k0
      for (let i = k0 + 1; i <= k1; i++)
        if (Math.hypot(p.x[i]! - b.x, p.y[i]! - b.y) < Math.hypot(p.x[j]! - b.x, p.y[j]! - b.y))
          j = i
      const past = (level: number) => (b.kind === "min" ? b.z - level : level - b.z),
        bent = past(onKnots(p, line, j))
      return b.kind !== undefined && bent > UNMET && bent > past(p.z[j]!) + 1e-9
    })
    if (breaks) return []
    return [{ deck, pin: { k, z } }]
  })
}
