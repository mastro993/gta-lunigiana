// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 15, whose files are today's but for the tiles' forest types: it gives every tile none, so
// `pnpm map-diff` counts every cell a type is mapped at as one that differs. The next format change
// replaces it with a reader of version 16. It is the one place outside src/sim/map/format/ that
// knows a format other than today's: it lives for one version, and the codec's own decoder checks
// what it reads.
import { decodeMap } from "../sim/map/format/global-file.ts"
import { MAP_VERSION, relined } from "../sim/map/format/sections.ts"
import { decodeTile, type TileData } from "../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../sim/map/index.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 15

/** The version a file's JSON line names. */
const versionOf = (file: Uint8Array): unknown =>
  (
    JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
      readonly version?: unknown
    }
  ).version

/** The global map of a global file of today's version or the one before, and the decoder of that build's tiles. */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  if (versionOf(file) !== BEFORE) return { global: decodeMap(file), decodeTile }
  return {
    global: decodeMap(relined(file, { version: MAP_VERSION })),
    decodeTile: (tile) => decodeTile(relined(tile, { version: MAP_VERSION, forest: 0 })),
  }
}
