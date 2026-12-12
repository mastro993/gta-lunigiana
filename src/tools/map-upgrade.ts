// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 9, whose global file is today's and whose tiles held each tree itself where today's hold
// its offset from its guess (`src/sim/map/format/tree-guess.ts`). The next format change replaces it
// with a reader of version 10. It is the one place outside src/sim/map/format/ that knows a layout
// other than today's: it lives for one version, and the codec's own decoder checks what it reads.
import { decodeMap } from "../sim/map/format/global-file.ts"
import { decodeFile, MAP_VERSION, relined, type Section } from "../sim/map/format/sections.ts"
import {
  decodeTile,
  TILE_LAYOUT,
  type TileData,
  type TileJson,
  tileOf,
} from "../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../sim/map/index.ts"
import { TILE } from "../sim/map/kinds.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 9

/** A file's JSON line, of any version. */
const rawLine = (file: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))

/**
 * A version-9 tile's trees: (x, y) whole metres from 100 m south-west of its corner and the scale in
 * hundredths, each from the previous tree's.
 */
export const V9_TREES: Section<never, TileJson, Float64Array> = {
  label: "trees",
  bytes: 2,
  stride: 3,
  count: (line) => 3 * line.trees,
  encode: () => {
    throw new Error("a version 9 file is read, never written")
  },
  decode: (w, line) => {
    const out = new Float64Array(w.length),
      x = line.i * TILE - 100,
      y = line.j * TILE - 100
    for (let k = 0; k < w.length; k++) {
      const c = k % 3
      out[k] = c === 2 ? w[k]! / 100 : w[k]! + (c === 0 ? x : y)
    }
    return out
  },
}

/** A version-9 tile file's sections: today's, with the trees as it held them. */
const V9_TILE_LAYOUT = { ...TILE_LAYOUT, trees: V9_TREES }

/**
 * The global map of a global file of today's version or the one before, and the decoder of that
 * build's tiles: a version-9 global file decodes as today's, and a version-9 tile with its trees
 * read as it held them.
 */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  if ((rawLine(file) as { readonly version?: unknown }).version !== BEFORE)
    return { global: decodeMap(file), decodeTile }
  return {
    global: decodeMap(relined(file, { version: MAP_VERSION })),
    decodeTile: (tile) => {
      const { line, values } = decodeFile<TileJson, typeof V9_TILE_LAYOUT>(
        relined(tile, { version: MAP_VERSION }),
        V9_TILE_LAYOUT,
        "a version 9 tile file",
      )
      return tileOf(line, values)
    },
  }
}
