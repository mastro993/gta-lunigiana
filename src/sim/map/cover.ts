/**
 * The land cover of the 4 m terrain cells (`./raster.ts` says how the build makes it), read from the
 * tiles: the terrain is painted from it, the tyres grip by it (through `surfaceAt`) and the sound
 * reads it; and the forest type of the same cells (`./forest-types.ts`), which the trees' kinds
 * follow.
 *
 * @module map/cover
 */
import { FOREST_TYPES, type ForestType } from "./forest-types.ts"
import { MAP } from "./global.ts"
import { anchorOf } from "./kinds.ts"
import { type Cover, coverName } from "./raster.ts"
import { coverCell, forestCell } from "./tiles.ts"

export { type Cover, coverName, OPEN_COVERS } from "./raster.ts"

const { cell } = MAP.heightmap,
  { x: AX, y: AY, i: AI, j: AJ } = anchorOf(MAP.heightmap),
  COLS = MAP.heightmap.cols - 1,
  ROWS = MAP.heightmap.rows - 1

/** `read`'s value for heightmap cell (i, j), clamped to the map. */
const clamped = (read: (ci: number, cj: number) => number, i: number, j: number): number =>
  read(Math.min(COLS - 1, Math.max(0, i)), Math.min(ROWS - 1, Math.max(0, j)))
/** The column and the row of the cell under x and y, measured from the region's anchor (`anchorOf`). */
const colOf = (x: number): number => Math.floor((x - AX) / cell) + AI,
  rowOf = (y: number): number => Math.floor((y - AY) / cell) + AJ

/** The land-cover index (`coverName` names it) of heightmap cell (i, j), clamped to the map: what the terrain mesh paints. */
export const coverIndexAt = (i: number, j: number): number => clamped(coverCell, i, j)

/** The land cover of the 4 m cell under (x, y), clamped to the map. */
export const coverAt = (x: number, y: number): Cover => coverName(coverIndexAt(colOf(x), rowOf(y)))

/** The forest type mapped at the 4 m cell under (x, y), clamped to the map; undefined where none is. */
export const forestTypeAt = (x: number, y: number): ForestType | undefined =>
  FOREST_TYPES[clamped(forestCell, colOf(x), rowOf(y)) - 1]
