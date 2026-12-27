/**
 * The building types (GLOSSARY: Building type): what each building is, one of a closed list by
 * family, with the signs one may show. The map build gives each building its type
 * (src/tools/building-types.ts) and every reader goes by it. Imports no map, so the build can use it
 * before the map exists.
 *
 * @module map/building-types
 */

/** The types by family: the families share a look, a sound and a colour on the preview. */
const FAMILIES = {
  historic: ["borgo", "tower-house", "palazzo", "villa"],
  modern: ["villetta", "row-house", "palazzina", "condominio"],
  public: ["town-hall", "school", "hospital", "police", "civic", "station"],
  worship: ["church", "chapel", "bell-tower", "tower", "castle"],
  commerce: ["commercial", "beach-club"],
  rural: ["farmhouse", "barn", "metato"],
  industry: ["industrial", "silo", "substation", "greenhouse"],
  minor: ["shed", "garage"],
  other: ["ruin", "construction"],
} as const

/** A building family. */
export type BuildingFamily = keyof typeof FAMILIES
/** What a building is. */
export type BuildingType = (typeof FAMILIES)[BuildingFamily][number]

const familyByType = new Map<BuildingType, BuildingFamily>(
  (Object.keys(FAMILIES) as Array<BuildingFamily>).flatMap((family) =>
    FAMILIES[family].map((type) => [type, family] as const),
  ),
)

/** Every building type, family by family. */
export const BUILDING_TYPES: ReadonlyArray<BuildingType> = [...familyByType.keys()]

/** The family of a building type. */
export const familyOf = (type: BuildingType): BuildingFamily => familyByType.get(type)!

/** Whether people live in a building of this type: the historic and the modern homes, and the farmhouse. */
export const isHome = (type: BuildingType): boolean => {
  const family = familyOf(type)
  return family === "historic" || family === "modern" || type === "farmhouse"
}

/**
 * What a building's shop front shows, the first that holds: a named trade from an OSM point of
 * interest, or `shopfront`, shops with no trade of their own.
 */
export const SIGNS = [
  "post",
  "pharmacy",
  "bank",
  "bar",
  "shop",
  "hotel",
  "tobacco",
  "shopfront",
] as const
/** What a building's shop front shows. */
export type Sign = (typeof SIGNS)[number]
