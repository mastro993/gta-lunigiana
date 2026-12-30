import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap } from "../../sim/map/format/global-file.ts"
import { lineOf, relined } from "../../sim/map/format/sections.ts"
import { decodeTile } from "../../sim/map/format/tile-file.ts"
import { decodeUpgraded } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

test("decodeUpgraded reads a build of version 15, whose tiles held no forest types, as today's with none; version 14 no longer", () => {
  const bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(withVectors(built(data)), "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  /** A tile file as version 15 wrote it: today's with no forest section, its line without the count. */
  const v15 = (today: Uint8Array) => {
    const { forest, ...line } = lineOf(today, "a tile file") as Record<string, unknown>
    assert.equal(forest, 0, "a tile with no type mapped writes no cells of them")
    const json = new TextEncoder().encode(`${JSON.stringify({ ...line, version: 15 })}\n`),
      rest = today.subarray(today.indexOf(10) + 1),
      out = new Uint8Array(json.length + rest.length)
    out.set(json)
    out.set(rest, json.length)
    return out
  }
  const upgraded = decodeUpgraded(relined(file, { version: 15 }))
  assert.deepEqual(upgraded.global, decodeMap(file))
  assert.deepEqual(
    tiles.map((f) => upgraded.decodeTile(v15(f))),
    tiles.map((f) => decodeTile(f)),
  )
  // Today's own files pass through as they are.
  const same = decodeUpgraded(file)
  assert.deepEqual(same.global, decodeMap(file))
  assert.deepEqual(same.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 14 })),
    /the global map file is version 14, this decoder reads 16/,
  )
})
