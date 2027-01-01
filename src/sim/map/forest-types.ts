/**
 * The forest types the map's woods are surveyed as (Regione Liguria's Tipi Forestali, the only
 * licensed ones: docs/map/sources-land-cover.md), as the tiles hold them, a value a land-cover cell:
 * 0 where no type is mapped, else one more than the type's place in `FOREST_TYPES`. A type is named
 * after the tree most of its canopy is and, after a dash, the second one its survey names.
 * src/tools/forest-types.ts says which of the survey's codes each takes, `forestTypeAt`
 * (`./cover.ts`) reads them, and render/forest-kinds gives each its kinds of tree.
 *
 * @module map/forest-types
 */

/** Every forest type, by the value stored in the tiles less one: new types go at the end, so a type keeps its byte and `pnpm map-diff` sees only the cells that changed. */
export const FOREST_TYPES = [
  "chestnut",
  "chestnut-oak",
  "chestnut-beech",
  "chestnut-pine",
  "chestnut-conifer",
  "turkey-oak",
  "turkey-oak-chestnut",
  "downy-oak",
  "downy-oak-hornbeam",
  "downy-oak-pine",
  "holm-oak",
  "holm-oak-hornbeam",
  "holm-oak-pine",
  "hornbeam",
  "hornbeam-oak",
  "hornbeam-beech",
  "hornbeam-pine",
  "beech",
  "beech-chestnut",
  "pine",
  "pine-oak",
  "pine-chestnut",
  "mountain-pine",
  "plantation",
  "mixed-broadleaf",
  "aspen",
  "poplar",
  "willow",
  "alder",
  "robinia",
  "robinia-broadleaf",
  "chestnut-hornbeam",
  "holm-oak-chestnut",
  "downy-oak-broadleaf",
] as const
/** A forest type (`FOREST_TYPES`). */
export type ForestType = (typeof FOREST_TYPES)[number]
