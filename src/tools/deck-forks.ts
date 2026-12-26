// Where a road's bridge forks off one fitted before it (a ramp off a viaduct, from a vertex of the
// viaduct's): their decks overlap until the fork's line leaves the other's surface, and the game
// reads one ground where they do (`groundZ`), so the fork keeps the other's level that far and falls
// or climbs from there. A road at grade keeps to a road it runs along only where it crosses it
// (`CROSS` in junction-overlaps.ts), as held along it, it left its own ground on a bank; a deck
// stands on none.
import type { V } from "./geometry.ts"
import { levelAt, type Met, overlapsOf } from "./junction-overlaps.ts"
import { type Here, type Knot, type Laid, onKnots } from "./lifted-runs.ts"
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
 * fit left it: a ramp keeps its clearance over or under a road it crosses soon after its fork. A
 * deck that forks off others at both its ends bends first where, straight, it misses the other's
 * level most (to the cm; the higher of two alike), and at the other end only where the line so bent
 * leaves room for it: each checked as if the other end stayed straight, a ramp between two viaducts
 * fell 15.8 % where its limit was 15 %.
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
  // The deck each fork bends, its ends, and how far the straight deck misses the other's level there.
  const bends = forks.flatMap(({ at, end, z }) => {
    const k = sampleAt(end),
      [deck, last] = deckOf(pieceOfSample(Math.min(k, p.z.length - 2))),
      [k0, k1] = deckEnds([deck, last]).map((v) => p.vertexSample[v]!) as [number, number],
      from = sampleAt(at)
    if ((from !== k0 && from !== k1) || k <= k0 || k >= k1) return []
    const ends: ReadonlyArray<Knot> = [k0, k1].map((e) => ({ k: e, z: p.z[e]! }))
    const miss = Math.round(100 * Math.abs(onKnots(p, ends, k) - z))
    return [{ deck, last, ends, first: from === k0, k, z, miss }]
  })
  bends.sort((a, b) => b.miss - a.miss || b.z - a.z)
  const lines = new Map<number, ReadonlyArray<Knot>>()
  return bends.flatMap(({ deck, last, ends, first, k, z }): Array<Here> => {
    const [k0, k1] = [ends[0]!.k, ends[1]!.k],
      was = lines.get(deck) ?? ends,
      // The next knot of the line on the far side of the bend from its fork.
      to = first ? was[1]! : was.at(-2)!
    if (first ? to.k <= k : to.k >= k) return []
    if (Math.abs(to.z - z) > grade * Math.abs(p.s[to.k]! - p.s[k]!)) return []
    const line = [...was, { k, z }].sort((a, b) => a.k - b.k)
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
    lines.set(deck, line)
    return [{ deck, pin: { k, z } }]
  })
}
