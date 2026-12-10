// The build hash of a cut map, and the stamping of its files with it (the hash covers the global
// file and every tile's, so it comes after `cutMap`, tile-map.ts).
import { createHash } from "node:crypto"

import { encodeMap } from "../sim/map/format/global-file.ts"
import { relineTile } from "../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../sim/map/index.ts"

/**
 * The build hash of `global` and its unstamped `tiles` (16 hex digits of SHA-256 over the global
 * file, then each tile's, all unstamped and in order), the global map and its file stamped with it,
 * and `tile`, which stamps a tile's file.
 */
export const stampMap = (
  global: Omit<MonzoneMap, "hash">,
  tiles: Iterable<Uint8Array>,
): {
  readonly global: MonzoneMap
  readonly file: Uint8Array
  readonly sizes: Readonly<Record<string, number>>
  readonly tile: (file: Uint8Array) => Uint8Array
} => {
  const sha = createHash("sha256")
  sha.update(encodeMap({ ...global, hash: "" }).file)
  for (const file of tiles) sha.update(file)
  const hash = sha.digest("hex").slice(0, 16)
  const stamped: MonzoneMap = { ...global, hash }
  const { file, sizes } = encodeMap(stamped)
  return { global: stamped, file, sizes, tile: (tile) => relineTile(tile, { hash }) }
}
