// How many homes are of an old type: what building-types.map-test.ts and
// building-types-cesena.map-test.ts count.
import type { BuildingType } from "../../sim/map/building-types.ts"

const OLD: ReadonlySet<BuildingType> = new Set<BuildingType>(["borgo", "tower-house", "palazzo"])

/** How many of `homes` are of an old type, and of how many. */
export const oldAmong = (homes: ReadonlyArray<{ readonly type: BuildingType }>) => ({
  old: homes.filter((b) => OLD.has(b.type)).length,
  of: homes.length,
})
