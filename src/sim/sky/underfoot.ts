/**
 * The weather under a wheel or a foot on the map: `groundAt` with the ground's own facing (`facingAt`) and the day's snow aspect,
 * so the grip drops where the renderer draws the snow, north faces lower and steep faces bare; and dry, bare ground where something
 * over it keeps the rain and the snow off (`sheltered`): the hill over a road tunnel's bore, a house over a building passage, or a
 * bridge's deck. The physics, the traffic and the tyres' trails and sound read it; the footsteps' crunch and prints read
 * `snowyUnderfoot`. All read the map's tiles at the point, so only where they are in memory.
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
import { DRY, groundAt, type GroundWeather, snowCoverAt } from "./local.ts"

/**
 * A building passage's road: its line, its profile (m a.s.l. at each vertex), how far either side of it its surface reaches, m,
 * and whether its first and its last end open onto the street, no other passage carrying on from there.
 */
interface Passage {
  readonly pts: ReadonlyArray<number>
  readonly z: ReadonlyArray<number>
  readonly half: number
  readonly openFirst: boolean
  readonly openLast: boolean
}

/** A place's building passages (OSM's `tunnel=building_passage`, no bore: its house stands over its road). */
const passagesOf = derived(({ vectors }: Place): ReadonlyArray<Passage> => {
  const { ids, items } = vectors.roads
  const lines = items.flatMap(({ pts, z }, n) => {
    const { passage, w } = MAP.roads[ids[n]!]!
    return passage === true ? [{ pts, z, half: w / 2 + ROAD_PAD }] : []
  })
  /** Whether no passage but the one of `pts` has a vertex at its vertex `k` (an index into `pts`). */
  const open = (pts: ReadonlyArray<number>, k: number): boolean =>
    lines.every((other) => {
      if (other.pts === pts) return true
      for (let v = 0; v + 1 < other.pts.length; v += 2)
        if (other.pts[v] === pts[k] && other.pts[v + 1] === pts[k + 1]) return false
      return true
    })
  return lines.map((line) => ({
    ...line,
    openFirst: open(line.pts, 0),
    openLast: open(line.pts, line.pts.length - 2),
  }))
})

/**
 * Whether (x, y) lies on a building passage's road within ONE_LEVEL of `level` (m a.s.l.), under its house: from end to end,
 * none past an end that opens onto the street, where that end is the point of its line nearest (x, y).
 */
const inPassage = (x: number, y: number, level: number): boolean =>
  passagesOf(placeAt(x, y)).some(({ pts, z, half, openFirst, openLast }) => {
    // The point of its line nearest (x, y): `t` along its segment from vertex `k` (an index into `pts`).
    let near = Infinity,
      k = 0,
      t = 0
    for (let s = 0; s + 3 < pts.length; s += 2) {
      const on = segDist2(x, y, pts[s]!, pts[s + 1]!, pts[s + 2]!, pts[s + 3]!)
      if (on.d2 < near) {
        near = on.d2
        k = s
        t = on.t
      }
    }
    if (near >= half * half) return false
    if ((openFirst && k === 0 && t === 0) || (openLast && k === pts.length - 4 && t === 1))
      return false
    const at = z[k / 2]! + (z[k / 2 + 1]! - z[k / 2]!) * t
    return at - level < ONE_LEVEL && level - at < ONE_LEVEL
  })

/**
 * Whether something over (x, y) keeps the rain and the snow off the ground on the level nearest `level` (m a.s.l.): the hill over
 * a road tunnel's bore, from mouth to mouth (`boreAt`); the house over a building passage, along its road from end to end (round
 * the corner where another passage carries on from an end, none past an end that opens onto the street); or a bridge's deck,
 * its slab as drawn (the carriageway and `DECK_SLAB.margin` either side), more than ONE_LEVEL over it (`deckNear`), the deck it
 * stands on being no cover. They fall straight down: none blows in at a mouth or under a deck's edge.
 */
const sheltered = (x: number, y: number, level: number): boolean => {
  if (boreAt(x, y, level) !== undefined || inPassage(x, y, level)) return true
  const deck = deckNear(x, y, DECK_SLAB.margin - ROAD_PAD)
  return deck !== undefined && deck - level > ONE_LEVEL
}

/**
 * The ground's wet and snow at (x, y) on the level nearest `level` (m a.s.l.) under `weather`, the air `air` (`airAt`) and the
 * snow aspect `aspect` (`snowAspect`).
 */
export const underfoot = (
  weather: Pick<WeatherValue, "wet" | "snowLine">,
  air: Air,
  aspect: number,
): ((x: number, y: number, level: number) => GroundWeather) => {
  const slopes = { facingAt, aspect }
  return (x, y, level) => {
    const ground = groundAt(weather, x, y, level, air, slopes)
    // Dry ground costs no lookup of what stands over it.
    return (ground.wet === 0 && ground.snow === 0) || !sheltered(x, y, level) ? ground : DRY
  }
}

/** A foot sinks into the snow where it covers this much of the ground or more. */
const SNOWY = 0.5
/**
 * Whether a foot at (x, y) on the level nearest `level` (m a.s.l.) sinks into snow under a snow line at `snowLine` and the snow
 * aspect `aspect` (`snowAspect`): there a step crunches (audio/director/people) and leaves a print (render/cold).
 */
export const snowyUnderfoot = (
  snowLine: number,
  aspect: number,
): ((x: number, y: number, level: number) => boolean) => {
  const slopes = { facingAt, aspect }
  return (x, y, level) =>
    snowCoverAt(snowLine, x, y, level, slopes) >= SNOWY && !sheltered(x, y, level)
}
