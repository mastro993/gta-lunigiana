// Reads a build of the format version before today's as one of today's, so `pnpm map-diff`
// compares the build before a format change with one after it (docs/standards/map.md). It reads
// version 10, whose global file is today's and whose tiles held each tree's (x, y, scale) offset
// from its guess where today's hold its place and size in four runs (`TREES` in
// src/sim/map/format/tree-guess.ts): a scale s reads as a tree 10 × s m tall with the flat canopy's
// crown, 3.5 m. The next format change replaces it with a reader of version 11. It is the one place
// outside src/sim/map/format/ that knows a layout other than today's: it lives for one version, and
// the codec's own decoder checks what it reads.
import { hash01 } from "../sim/hash.ts"
import { decodeMap } from "../sim/map/format/global-file.ts"
import { decodeFile, MAP_VERSION, relined, type Section } from "../sim/map/format/sections.ts"
import {
  decodeTile,
  TILE_LAYOUT,
  type TileData,
  type TileJson,
  tileOf,
} from "../sim/map/format/tile-file.ts"
import { guessTrees, treeCell } from "../sim/map/format/tree-guess.ts"
import type { MonzoneMap } from "../sim/map/index.ts"
import { treeSize } from "../sim/map/kinds.ts"

/** The version before today's, which `decodeUpgraded` reads too. */
const BEFORE = 10

/** The salt of each lattice's scale in version 10's scatter. */
const SALT = { trees: 3, cells: 7, olives: 23 } as const

/**
 * A version-10 tree's scale guess, in hundredths: the scale its cell's hash gave (0.8–1.3, to the
 * decimetre), from which a version-10 tile stored the tree's.
 */
const scaleGuess = (id: number): number => {
  const { lattice, i, j } = treeCell(id)
  return 10 * Math.round((0.8 + 0.5 * hash01(i, j, SALT[lattice])) * 10)
}

/** The crown a version-10 tree reads with, m: the flat canopy's, half the lattice's step. */
const CROWN = 3.5

/** A file's JSON line, of any version. */
const rawLine = (file: Uint8Array): unknown =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))

/** A version-10 tile's trees: each tree's (x, y, scale) offset from its guess, the scale in hundredths. */
export const V10_TREES: Section<never, TileJson, Int32Array> = {
  label: "trees",
  bytes: 4,
  stride: null,
  count: (line) => 3 * line.trees,
  encode: () => {
    throw new Error("a version 10 file is read, never written")
  },
  decode: (offsets) => offsets,
}

/** A version-10 tile file's sections: today's, with the trees as it held them. */
const V10_TILE_LAYOUT = { ...TILE_LAYOUT, trees: V10_TREES }

/** The trees of `ids` from a version-10 tile's offsets: today's (x, y, size) triples. */
const placeV10 = (ids: Int32Array, offsets: Int32Array): Float64Array => {
  const guess = guessTrees(ids),
    out = new Float64Array(offsets.length)
  ids.forEach((id, k) => {
    out[3 * k] = offsets[3 * k]! + guess[3 * k]!
    out[3 * k + 1] = offsets[3 * k + 1]! + guess[3 * k + 1]!
    const hundredths = offsets[3 * k + 2]! + scaleGuess(id)
    out[3 * k + 2] = treeSize({ height: hundredths / 10, crown: CROWN })
  })
  return out
}

/**
 * The global map of a global file of today's version or the one before, and the decoder of that
 * build's tiles: a version-10 global file decodes as today's, and a version-10 tile as today's with
 * each tree's scale read as its size.
 */
export const decodeUpgraded = (
  file: Uint8Array,
): { readonly global: MonzoneMap; readonly decodeTile: (file: Uint8Array) => TileData } => {
  if ((rawLine(file) as { readonly version?: unknown }).version !== BEFORE)
    return { global: decodeMap(file), decodeTile }
  return {
    global: decodeMap(relined(file, { version: MAP_VERSION })),
    decodeTile: (tile) => {
      const { line, values } = decodeFile<TileJson, typeof V10_TILE_LAYOUT>(
        relined(tile, { version: MAP_VERSION }),
        V10_TILE_LAYOUT,
        "a version 10 tile file",
      )
      return tileOf(line, { ...values, trees: placeV10(values.ids, values.trees) })
    },
  }
}
