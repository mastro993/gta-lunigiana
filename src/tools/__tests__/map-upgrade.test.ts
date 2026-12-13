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

/** A file's JSON line. */
const lineOf = (file: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as {
    readonly spawns: { readonly parked: { readonly classes: ReadonlyArray<string> } }
  }

/** `map` with no van lanes: what a version-11 build held. */
const withoutVan = (map: MonzoneMap) => {
  const { van: _, ...slots } = map.lanes.slots
  return { ...map, lanes: { ...map.lanes, slots } } as MonzoneMap
}

test("decodeUpgraded reads a build of version 11, which had no van lane class, as today's without the van's lanes and level bit; version 10 no longer", () => {
  const map = withVectors(built(data)),
    bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(map, "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  const today = decodeUpgraded(file)
  assert.ok(Object.hasOwn(today.global.lanes.slots, "van"), "today's build has the van's class")
  // version 11's global file: the line counts no van lanes and names no van level bit
  const before = encodeMap(withoutVan(today.global)).file,
    { parked } = lineOf(before).spawns,
    v11 = relined(before, {
      version: 11,
      spawns: {
        ...lineOf(before).spawns,
        parked: { ...parked, classes: parked.classes.filter((c) => c !== "van") },
      },
    }),
    v11Tiles = tiles.map((f) => relined(f, { version: 11 }))
  const old = decodeUpgraded(v11)
  assert.deepEqual(old.global, withoutVan(today.global))
  assert.ok(!Object.hasOwn(old.global.lanes.slots, "van"))
  assert.deepEqual(today.global, decodeMap(file))
  assert.deepEqual(
    v11Tiles.map((f) => old.decodeTile(f)),
    tiles.map((f) => today.decodeTile(f)),
  )
  assert.deepEqual(today.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 10 })),
    /the global map file is version 10, this decoder reads 12/,
  )
  assert.equal(MAP_VERSION, 12)
})
