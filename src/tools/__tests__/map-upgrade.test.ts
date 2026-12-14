import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap, encodeMap } from "../../sim/map/format/global-file.ts"
import { MAP_VERSION, relined } from "../../sim/map/format/sections.ts"
import { decodeTile } from "../../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../../sim/map/index.ts"
import { decodeUpgraded } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** `map` with no tractor lanes and no farm edge: what a version-12 build held. */
const withoutTractor = (map: MonzoneMap) => {
  const { tractor: _, ...slots } = map.lanes.slots
  return { ...map, lanes: { ...map.lanes, slots }, farmEdges: new Uint8Array(0) } as MonzoneMap
}

test("decodeUpgraded reads a build of version 12, which had no tractor lane class and no farm edges, as today's without the tractor's lanes and with no farm edge; version 11 no longer", () => {
  const map = withVectors(built(data)),
    bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(map, "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  const today = decodeUpgraded(file)
  assert.ok(
    Object.hasOwn(today.global.lanes.slots, "tractor"),
    "today's build has the tractor's class",
  )
  // version 12's global file: the line counts no tractor lanes and has no farm edges' section
  const v12 = relined(encodeMap(withoutTractor(today.global)).file, {
      version: 12,
      farmEdges: undefined,
    }),
    v12Tiles = tiles.map((f) => relined(f, { version: 12 }))
  assert.ok(!new TextDecoder().decode(v12.subarray(0, v12.indexOf(10))).includes("farmEdges"))
  const old = decodeUpgraded(v12)
  assert.deepEqual(old.global, withoutTractor(today.global))
  assert.ok(!Object.hasOwn(old.global.lanes.slots, "tractor"))
  assert.deepEqual(today.global, decodeMap(file))
  assert.deepEqual(
    v12Tiles.map((f) => old.decodeTile(f)),
    tiles.map((f) => today.decodeTile(f)),
  )
  assert.deepEqual(today.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 11 })),
    /the global map file is version 11, this decoder reads 13/,
  )
  assert.equal(MAP_VERSION, 13)
})
