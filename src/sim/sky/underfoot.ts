/**
 * The weather under a wheel or a foot on the map: `groundAt` with the ground's own facing (`facingAt`), so the grip drops where
 * the renderer draws the snow, north faces lower and steep faces bare; and dry, bare ground where something over it keeps the rain
 * and the snow off (`sheltered`): the hill over a road tunnel's bore, a house over a building passage, or a bridge's deck. The
 * physics, the traffic and the tyres' trails and sound read it, and the footsteps' crunch `sheltered`; both read the map's tiles at
 * the point, so only where they are in memory.
 *
 * @module sky/underfoot
 */
import { segDist2 } from "../collide.ts"
import { boreAt, deckNear, facingAt } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { DECK_SLAB, ONE_LEVEL, ROAD_PAD } from "../map/kinds.ts"
import { derived, type Place, placeAt } from "../map/tiles.ts"
import type { WeatherValue } from "../schema.ts"
import type { Air } from "./climate.ts"
import { DRY, groundAt, type GroundWeather } from "./local.ts"

/** A building passage's road: its line, its profile (m a.s.l. at each vertex) and how far either side of it its surface reaches, m. */
interface Passage {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly half: number
}

/** A place's building passages (OSM's `tunnel=building_passage`, no bore: its house stands over its road). */
const passagesOf = derived(({ vectors }: Place): ReadonlyArray<Passage> => {
  const { ids, items } = vectors.roads
  return items.flatMap(({ pts, z }, n) => {
    const { passage, w } = MAP.roads[ids[n]!]!
    return passage === true ? [{ pts, z, half: w / 2 + ROAD_PAD }] : []
  })
})

/** Whether (x, y) lies on a building passage's road within ONE_LEVEL of `level` (m a.s.l.), under its house. */
const inPassage = (x: number, y: number, level: number): boolean =>
  passagesOf(placeAt(x, y)).some(({ pts, z, half }) => {
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const { d2, t } = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!)
      const at = z[k / 2]! + (z[k / 2 + 1]! - z[k / 2]!) * t
      if (d2 < half * half && at - level < ONE_LEVEL && level - at < ONE_LEVEL) return true
    }
    return false
  })

/**
 * Whether something over (x, y) keeps the rain and the snow off the ground on the level nearest `level` (m a.s.l.): the hill over
 * a road tunnel's bore, from mouth to mouth (`boreAt`); the house over a building passage, along its road; or a bridge's deck,
 * its slab as drawn (the carriageway and `DECK_SLAB.margin` either side), more than ONE_LEVEL over it (`deckNear`), the deck it
 * stands on being no cover. They fall straight down: none blows in at a mouth or under a deck's edge.
 */
export const sheltered = (x: number, y: number, level: number): boolean => {
  if (boreAt(x, y, level) !== undefined || inPassage(x, y, level)) return true
  const deck = deckNear(x, y, DECK_SLAB.margin - ROAD_PAD)
  return deck !== undefined && deck - level > ONE_LEVEL
}

/** The ground's wet and snow at (x, y) on the level nearest `level` (m a.s.l.) under `weather` and the air `air` (`airAt`). */
export const underfoot =
  (weather: Pick<WeatherValue, "wet" | "snowLine">, air: Air) =>
  (x: number, y: number, level: number): GroundWeather => {
    const ground = groundAt(weather, x, y, level, air, facingAt)
    // Dry ground costs no lookup of what stands over it.
    return (ground.wet === 0 && ground.snow === 0) || !sheltered(x, y, level) ? ground : DRY
  }
