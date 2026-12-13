// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 10, whose files are today's but for the van's lane class (`LANE_CLASSES` in
// src/sim/vehicles.ts): its global file's line names no van lanes and no van level bit, so it decodes
// in today's layout with the van's class absent, which `pnpm map-diff` counts as lanes and level bits
// added. The next format change replaces it with a reader of version 11. It is the one place outside
// src/sim/map/format/ that knows a format other than today's: it lives for one version, and the
// codec's own decoder checks what it reads.
import { decodeMap } from "../sim/map/format/global-file.ts"
import { MAP_VERSION, relined } from "../sim/map/format/sections.ts"
import { decodeTile, type TileData } from "../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../sim/map/index.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 10

/** A file's JSON line, of any version. */
const rawLine = (file: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))

/**
 * The global map of a global file of today's version or the one before, and the decoder of that
 * build's tiles: a version-10 file decodes as today's, its global map without the van's lanes and
 * level bit (its `lanes.slots` has no `van`).
 */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  if ((rawLine(file) as { readonly version?: unknown }).version !== BEFORE)
    return { global: decodeMap(file), decodeTile }
  return {
    global: decodeMap(relined(file, { version: MAP_VERSION })),
    decodeTile: (tile) => decodeTile(relined(tile, { version: MAP_VERSION })),
  }
}
