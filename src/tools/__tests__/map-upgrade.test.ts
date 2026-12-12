import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap } from "../../sim/map/format/global-file.ts"
import { encodeFile, MAP_VERSION, relined } from "../../sim/map/format/sections.ts"
import {
  decodeTile,
  TILE_LAYOUT,
  type TileData,
  type TileJson,
} from "../../sim/map/format/tile-file.ts"
import { TILE } from "../../sim/map/kinds.ts"
import { joinTiles } from "../map-file.ts"
import { decodeUpgraded, V9_TREES } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** A file's JSON line. */
const lineOf = (file: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as TileJson

/** Version 9's tile layout, with the encoder of its trees: today's sections, the trees as it held them. */
const V9_TILE_LAYOUT = {
  ...TILE_LAYOUT,
  trees: {
    ...V9_TREES,
    encode: (tile: TileData, line: TileJson) =>
      Array.from(tile.trees, (v, k) =>
        k % 3 === 2 ? Math.round(v * 100) : v - (k % 3 === 0 ? line.i : line.j) * TILE + 100,
      ),
  },
}

test("decodeUpgraded reads a build of version 9, whose tiles held each tree itself, as the same build of today's; version 8 no longer", () => {
  const map = withVectors(built(data)),
    bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(map, "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  // version 9's files: the global file as today's, its tiles with their trees as they held them
  const v9 = relined(file, { version: 9 }),
    v9Tiles = tiles.map((f) => {
      const line = { ...lineOf(f), version: 9 }
      return encodeFile(V9_TILE_LAYOUT, line, decodeTile(f), "").file
    })
  assert.notDeepEqual(v9Tiles, tiles)
  const old = decodeUpgraded(v9),
    today = decodeUpgraded(file)
  assert.deepEqual(old.global, today.global)
  assert.deepEqual(today.global, decodeMap(file))
  assert.deepEqual(
    v9Tiles.map((f) => old.decodeTile(f)),
    tiles.map((f) => today.decodeTile(f)),
  )
  const joined = joinTiles(
    old.global,
    v9Tiles.map((f) => old.decodeTile(f)),
  )
  assert.deepEqual(Array.from(joined.treeIds), [12, 40_000, 2 ** 28 + 5])
  assert.deepEqual(today.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 8 })),
    /the global map file is version 8, this decoder reads 10/,
  )
  assert.equal(MAP_VERSION, 10)
})
