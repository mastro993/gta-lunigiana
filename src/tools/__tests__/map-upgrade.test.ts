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

/** `map` with no bus lanes and no bus stops: what a version-13 build held. */
const withoutBus = (map: MonzoneMap) => {
  const { bus: _, ...slots } = map.lanes.slots,
    busStops: MonzoneMap["busStops"] = []
  return { ...map, busStops, lanes: { ...map.lanes, slots } } as MonzoneMap
}

test("decodeUpgraded reads a build of version 13, which had no bus, as today's without the bus's lanes and stops; version 12 no longer", () => {
  const map = { ...withVectors(built(data)), busStops: [{ x: 3, y: -4.5 }] },
    bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(map, "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  const today = decodeUpgraded(file)
  assert.ok(Object.hasOwn(today.global.lanes.slots, "bus"), "today's build has the bus's class")
  assert.deepEqual(today.global.busStops, [{ x: 3, y: -4.5 }])
  // version 13's global file: the line counts no bus lanes and has no stops (JSON drops the undefined key)
  const v13 = relined(encodeMap(withoutBus(today.global)).file, {
      version: 13,
      busStops: undefined,
    }),
    v13Tiles = tiles.map((f) => relined(f, { version: 13 }))
  const old = decodeUpgraded(v13)
  assert.deepEqual(old.global, withoutBus(today.global))
  assert.ok(!Object.hasOwn(old.global.lanes.slots, "bus"))
  assert.deepEqual(today.global, decodeMap(file))
  assert.deepEqual(
    v13Tiles.map((f) => old.decodeTile(f)),
    tiles.map((f) => today.decodeTile(f)),
  )
  assert.deepEqual(today.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 12 })),
    /the global map file is version 12, this decoder reads 14/,
  )
  assert.equal(MAP_VERSION, 14)
})
