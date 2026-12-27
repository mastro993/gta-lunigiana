// Which towers ring: the tallest church or tower of every district that has one, among all of the
// map's buildings, one per disc: hamlets share names (three Castellos, three Montales), and each
// rings. The bells ring all over the map (src/audio/places.ts), so the build finds them once over
// the whole map and bakes them (`MAP.derived.bells`; bake.ts).
import type { BuildingType } from "../sim/map/building-types.ts"
import { type BellEntry, type Building, type District, districtAt } from "../sim/map/index.ts"
import { buildingBox } from "../sim/map/vectors.ts"

/** The buildings that hold a bell. */
const RINGS: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "church",
  "chapel",
  "bell-tower",
  "tower",
])

/**
 * The bells among `buildings` (the whole map's, in its order): per district disc (`districtAt`'s, not
 * its name), by the centre of each building's box, its tallest church or tower (the first of the
 * tallest), in the order the districts first have one.
 */
export const bellsOf = (buildings: ReadonlyArray<Building>): Array<BellEntry> => {
  const tallest = new Map<District, number>()
  buildings.forEach((b, i) => {
    if (!RINGS.has(b.type)) return
    const [bx0, by0, bx1, by1] = buildingBox(b.outer),
      district = districtAt((bx0 + bx1) / 2, (by0 + by1) / 2),
      best = tallest.get(district)
    if (best === undefined || b.h > buildings[best]!.h) tallest.set(district, i)
  })
  return [...tallest.values()].map((i) => {
    const { id, z0, h, outer } = buildings[i]!,
      [bx0, by0, bx1, by1] = buildingBox(outer)
    return { id, x: (bx0 + bx1) / 2, y: (by0 + by1) / 2, z: z0 + h, h }
  })
}
