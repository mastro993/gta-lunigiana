import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap, type MonzoneMapJson } from "../../sim/map/format/global-file.ts"
import { MAP_VERSION, relined } from "../../sim/map/format/sections.ts"
import { decodeTile } from "../../sim/map/format/tile-file.ts"
import { joinTiles } from "../map-file.ts"
import { decodeUpgraded, type OldLine } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** A file's JSON line. */
const lineOf = (file: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as MonzoneMapJson

/** Version 8's name for each lane class: its model's. */
const MODEL_OF: Readonly<Record<string, string>> = { giulia: "carabinieri" }
const modelOf = (cls: string) => MODEL_OF[cls] ?? cls

test("decodeUpgraded reads a build of version 8, whose line named the lanes' counts and the parked flags' bits by model, as the same build of today's", () => {
  const base = withVectors(built(data)),
    map = { ...base, spawns: { ...base.spawns, police: { x: 0, y: 0 } } }
  // spot 0 stands a Panda and a Carabinieri car level, spot 1 only a Panda
  const spots = [
    { x: 1.5, y: -2, angle: 0.785, level: 0b1001, truck: true as const },
    { x: 9, y: 9, angle: 0, level: 0b0001 },
  ]
  const carabinieri = [{ spot: 0, rest: [301.9, 0, 0.30000000000000004] as const }]
  const bakes = {
    parked: { parked: spots, carabinieri },
    farms: [{ building: 0, rural: true, pen: false }],
    lamps: [{ x: -8, y: 9, nx: 1, ny: 0, kind: "pole" as const, z: 301 }],
    floors: [[279.31, 278.5]],
  }
  const cut = cutMap(map, "test"),
    tiles = [...cut.tiles(bakes).files.values()],
    { file, tile } = stampMap(cut.global(bakes), tiles)
  // version 8's files: the global file's line by model, keys where they stood; the tiles as today's
  const line = lineOf(file)
  const line8: OldLine = {
    ...line,
    version: 8,
    lanes: {
      ...line.lanes,
      counts: Object.fromEntries(
        Object.entries(line.lanes.counts).map(([cls, n]) => [modelOf(cls), n]),
      ),
    },
    spawns: {
      ...line.spawns,
      parked: { spots: spots.length, models: ["panda", "ape", "truck", "carabinieri"] },
    },
  }
  const v8File = relined(file, line8),
    v8Tiles = tiles.map((f) => relined(tile(f), { version: 8 }))
  assert.match(new TextDecoder().decode(v8File.subarray(0, v8File.indexOf(10))), /"carabinieri"/)
  const old = decodeUpgraded(v8File),
    today = decodeUpgraded(file)
  assert.deepEqual(old.global, decodeMap(file))
  assert.equal(JSON.stringify(old.global), JSON.stringify(today.global), "keys in today's order")
  assert.deepEqual(
    joinTiles(
      old.global,
      v8Tiles.map((f) => old.decodeTile(f)),
    ),
    joinTiles(
      today.global,
      tiles.map((f) => today.decodeTile(tile(f))),
    ),
  )
  assert.deepEqual(today.decodeTile(tile(tiles[0]!)), decodeTile(tile(tiles[0]!)))
  assert.deepEqual(old.global.spawns.parked, spots)
  assert.equal(MAP_VERSION, 9)
})
