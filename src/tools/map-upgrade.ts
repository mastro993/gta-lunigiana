// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 17, whose files are today's but for the walls: a tile held every wall's coordinates, where
// today's holds the free walls' alone and each wall's step along its edges. The next format change
// replaces it with a reader of version 18. It is the one place outside src/sim/map/format/ that
// knows a format other than today's: it lives for one version, and the codec's own decoder checks
// what it reads.
import { decodeMap } from "../sim/map/format/global-file.ts"
import { decodeFile, MAP_VERSION, relined } from "../sim/map/format/sections.ts"
import { decodeTile, TILE_LAYOUT, type TileData, tileOf } from "../sim/map/format/tile-file.ts"
import { placeTrees } from "../sim/map/format/tree-guess.ts"
import type { MonzoneMap } from "../sim/map/index.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 17

/** The version a file's JSON line names. */
const versionOf = (file: Uint8Array): unknown =>
  (
    JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
      readonly version?: unknown
    }
  ).version

type Line = Parameters<typeof tileOf>[0]

const { wallSteps: _, walls, ...others } = TILE_LAYOUT,
  { coordinates, heightmap, ...after } = others

/** Version 17's sections of a tile file, in file order: today's with no steps, every wall's coordinates in `walls`. */
const TILE_LAYOUT_BEFORE = {
  coordinates,
  heightmap,
  walls: { ...walls, count: (line: Line) => 4 * line.walls },
  ...after,
}

/** A version-17 tile, from its gunzipped file. */
const decodeBefore = (file: Uint8Array): TileData => {
  const { line, values } = decodeFile<Line, typeof TILE_LAYOUT_BEFORE>(
    relined(file, { version: MAP_VERSION }),
    TILE_LAYOUT_BEFORE,
    "a tile file",
  )
  return tileOf(line, { ...values, trees: placeTrees(values.ids, values.trees) })
}

/** The global map of a global file of today's version or the one before, and the decoder of that build's tiles. */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } =>
  versionOf(file) === BEFORE
    ? { global: decodeMap(relined(file, { version: MAP_VERSION })), decodeTile: decodeBefore }
    : { global: decodeMap(file), decodeTile }
