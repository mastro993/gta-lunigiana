// Where a road's bridge forks off one fitted before it (a ramp off a viaduct, from a vertex of the
// viaduct's): their decks overlap until the fork's line leaves the other's surface, and the game
// reads one ground where they do (`groundZ`), so the fork keeps the other's level that far and falls
// or climbs from there. A road at grade keeps to a road it runs along only where it crosses it
// (`CROSS` in junction-overlaps.ts), as held along it, it left its own ground on a bank; a deck
// stands on none.
import type { V } from "./geometry.ts"
import { levelAt, type Met, overlapsOf } from "./junction-overlaps.ts"
import type { Here, Laid } from "./lifted-runs.ts"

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
 * through), nor where the rest of the deck would then climb or fall past `grade`.
 */
export const forkBends = (laid: Laid, forks: ReadonlyArray<Fork>, grade: number): Array<Here> => {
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
    return [{ deck, pin: { k, z } }]
  })
}
