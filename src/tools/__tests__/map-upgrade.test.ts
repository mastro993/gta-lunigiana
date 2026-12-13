import assert from "node:assert/strict"
import { test } from "node:test"

import { hash01 } from "../../sim/hash.ts"
import { decodeMap } from "../../sim/map/format/global-file.ts"
import { encodeFile, MAP_VERSION, relined } from "../../sim/map/format/sections.ts"
import {
  decodeTile,
  TILE_LAYOUT,
  type TileData,
  type TileJson,
} from "../../sim/map/format/tile-file.ts"
import { guessTrees, treeCell } from "../../sim/map/format/tree-guess.ts"
import { treeSize } from "../../sim/map/kinds.ts"
import { joinTiles } from "../map-file.ts"
import { decodeUpgraded, V10_TREES } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** A file's JSON line. */
const lineOf = (file: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as TileJson

/** The scale each tree of a version-10 tile held here, by its place in the tile. */
const scaleOf = (k: number) => [1.3, 0.8, 1.1][k % 3]!

/**
 * Version 10's tile layout, with the encoder of its trees: each tree's (x, y, scale) offset from
 * its guess, the place today's guess gives and the scale in hundredths from the one its cell's hash
 * gave (salted 3 on the lattice, 7 in a 4 m cell, 23 in an olive's cell).
 */
const V10_TILE_LAYOUT = {
  ...TILE_LAYOUT,
  trees: {
    ...V10_TREES,
    encode: (tile: TileData) => {
      const guess = guessTrees(tile.ids)
      return Array.from(tile.trees, (v, n) => {
        if (n % 3 !== 2) return v - guess[n]!
        const k = (n - 2) / 3,
          { lattice, i, j } = treeCell(tile.ids[k]!),
          salt = { trees: 3, cells: 7, olives: 23 }[lattice]
        return Math.round(scaleOf(k) * 100) - 10 * Math.round((0.8 + 0.5 * hash01(i, j, salt)) * 10)
      })
    },
  },
}

test("decodeUpgraded reads a build of version 10 as the same build of today's, each scale s a tree 10 × s m tall with a 3.5 m crown; version 9 no longer", () => {
  const map = withVectors(built(data)),
    bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(map, "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  // version 10's files: the global file as today's, its tiles with their trees' scales
  const v10 = relined(file, { version: 10 }),
    v10Tiles = tiles.map(
      (f) => encodeFile(V10_TILE_LAYOUT, { ...lineOf(f), version: 10 }, decodeTile(f), "").file,
    )
  const old = decodeUpgraded(v10),
    today = decodeUpgraded(file)
  assert.deepEqual(old.global, today.global)
  assert.deepEqual(today.global, decodeMap(file))
  // today's tiles, each tree as tall as its scale gave and as wide as the flat canopy's
  const upgraded = tiles.map((f) => {
    const now = today.decodeTile(f),
      trees = Float64Array.from(now.trees, (v, n) =>
        n % 3 === 2 ? treeSize({ height: 10 * scaleOf((n - 2) / 3), crown: 3.5 }) : v,
      )
    return { ...now, trees }
  })
  assert.notDeepEqual(
    upgraded.map((t) => t.trees),
    tiles.map((f) => today.decodeTile(f).trees),
  )
  assert.deepEqual(
    v10Tiles.map((f) => old.decodeTile(f)),
    upgraded,
  )
  const joined = joinTiles(
    old.global,
    v10Tiles.map((f) => old.decodeTile(f)),
  )
  assert.deepEqual(Array.from(joined.treeIds), [12, 40_000, 2 ** 28 + 5])
  assert.deepEqual(today.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 9 })),
    /the global map file is version 9, this decoder reads 11/,
  )
  assert.equal(MAP_VERSION, 11)
})
