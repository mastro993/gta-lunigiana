/**
 * What stands over the listener's head: the hill over a road tunnel's bore, or a bridge's deck. How
 * deep in a bore the ears are is how far its nearer mouth lies along its line where they stand, by
 * the march the see-through cut follows a bore with (`boreAhead`); a deck over them by the map's
 * bridges round them, its slab as wide as the renderer draws it. Map lookups only, as places.ts's:
 * the director turns them into the weather kept out and the bore's reverb (world.ts). The ways a
 * sound takes through the tunnels are places/bores.ts's.
 *
 * @module audio/overhead
 */
import { boreAhead, REACH } from "../render/bore-ahead.ts"
import { segDist2 } from "../sim/collide.ts"
import { MAP } from "../sim/map/index.ts"
import { DECK_SLAB, ONE_LEVEL } from "../sim/map/kinds.ts"
import { derived, type Place, placeAt } from "../sim/map/tiles.ts"

/**
 * How deep (x, y) lies in a road tunnel's bore for feet at `feet` m a.s.l.: how far along its line there its nearer mouth is, m, up
 * to `most`; 0 out of every bore, the hill over one included (`boreAt` reads only the level within ONE_LEVEL of the feet).
 */
export const boreDepth = (x: number, y: number, feet: number, most: number): number => {
  // With no heading the cut's march follows the bore REACH radii both ways from the feet (and a half more ahead).
  const bore = boreAhead(x, y, feet, 0, 0, most / REACH)
  return bore === undefined ? 0 : Math.max(0, Math.min(most, bore.to, -bore.from))
}

/** A bridge's deck: its line, its profile (m a.s.l. at each vertex) and half its slab's width, m. */
interface Deck {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly half: number
}

/** A place's bridge decks: its carriageway and the slab's margin either side (`DECK_SLAB`, as src/render/lines.ts draws it). */
const decksOf = derived(({ vectors }: Place): ReadonlyArray<Deck> => {
  const { ids, items } = vectors.roads
  return items.flatMap(({ pts, z }, n) => {
    const { bridge, w } = MAP.roads[ids[n]!]!
    return bridge === true ? [{ pts, z, half: w / 2 + DECK_SLAB.margin }] : []
  })
})

/** A deck over the listener: its slab's width and how far in from its nearer edge they stand, m. */
export interface Overhead {
  readonly width: number
  readonly inside: number
}

/**
 * The widest bridge deck over (x, y) more than ONE_LEVEL over feet at `feet` m a.s.l. (the deck the feet stand on is not over
 * them), or undefined under none.
 */
export const deckOver = (x: number, y: number, feet: number): Overhead | undefined => {
  let over: Overhead | undefined
  for (const { pts, z, half } of decksOf(placeAt(x, y)))
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const { d2, t } = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!)
      if (d2 >= half * half) continue
      const top = z[k / 2]! + (z[k / 2 + 1]! - z[k / 2]!) * t
      if (top - feet <= ONE_LEVEL) continue
      // The widest; of one as wide (a deck's next segment), the one they stand deepest under.
      const here = { width: 2 * half, inside: half - Math.sqrt(d2) }
      if (
        over === undefined ||
        here.width > over.width ||
        (here.width === over.width && here.inside > over.inside)
      )
        over = here
    }
  return over
}
