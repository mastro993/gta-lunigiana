import assert from "node:assert/strict"
import { test } from "node:test"

import { LAMP_FIELDS, LAMP_KINDS, LAMP_WORDS, toWords } from "../../sim/map/format/baked-tables.ts"
import { decodeMap, GLOBAL_LAYOUT } from "../../sim/map/format/global-file.ts"
import { encodeFile, type Layout, MAP_VERSION, relined } from "../../sim/map/format/sections.ts"
import { decodeTile, relineTile } from "../../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../../sim/map/index.ts"
import { VEHICLE_MODELS } from "../../sim/vehicles.ts"
import { joinTiles } from "../map-file.ts"
import { decodeUpgraded, type OldLine } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** What a version-7 file is packed from: today's global map with the tables that left it beside it. */
interface V7 extends MonzoneMap {
  readonly rests: ReadonlyArray<readonly [number, number, number]>
  readonly residents: ReadonlyArray<number>
  readonly farms: ReadonlyArray<{ building: number; rural: boolean; pen: boolean }>
  readonly centres: ReadonlyArray<number>
  readonly lamps: ReadonlyArray<{
    x: number
    y: number
    z: number
    nx: number
    ny: number
    kind: string
  }>
}

/** A section of a version-7 file the test writes: what the upgrader reads. */
const section = (
  label: string,
  bytes: 1 | 4,
  stride: number | null,
  count: (line: OldLine) => number,
  encode: (from: V7) => ArrayLike<number>,
) => ({ label, bytes, stride, count, encode, decode: (v: Int32Array) => v })

/** Version 7's global file layout, with encoders: today's sections, each that left where it stood. */
const V7_LAYOUT = {
  heights: GLOBAL_LAYOUT.heights,
  cover: GLOBAL_LAYOUT.cover,
  xy: GLOBAL_LAYOUT.xy,
  edges: GLOBAL_LAYOUT.edges,
  traffic: GLOBAL_LAYOUT.traffic,
  walk: GLOBAL_LAYOUT.walk,
  lanes: GLOBAL_LAYOUT.lanes,
  residents: section(
    "residents",
    4,
    null,
    (line) => line.derived.residents,
    (v7) => new Int32Array(Float32Array.from(v7.residents).buffer),
  ),
  parkedXy: GLOBAL_LAYOUT.parkedXy,
  parkedAngles: GLOBAL_LAYOUT.parkedAngles,
  parkedFlags: GLOBAL_LAYOUT.parkedFlags,
  parkedRests: section(
    "parked rests",
    4,
    null,
    (line) => 6 * line.spawns.parked.rests,
    (v7) =>
      toWords(
        [0, 1, 2].flatMap((c) => v7.rests.map((r) => r[c]!)),
        "rests",
      ),
  ),
  farmBuildings: section(
    "farm buildings",
    4,
    1,
    (line) => line.farms,
    (v7) => v7.farms.map((f) => f.building),
  ),
  farmFlags: section(
    "farm flags",
    1,
    null,
    (line) => line.farms,
    (v7) => v7.farms.map((f) => (f.rural ? 1 : 0) | (f.pen ? 2 : 0)),
  ),
  farmCentres: section(
    "farm centres",
    4,
    null,
    (line) => 2 * line.derived.farms,
    (v7) => toWords(v7.centres, "centres"),
  ),
  lamps: section(
    "lamps",
    4,
    null,
    (line) => 10 * line.lamps,
    (v7) => {
      const n = v7.lamps.length,
        values = new Float64Array(5 * n)
      for (const field of LAMP_FIELDS)
        v7.lamps.forEach((lamp, k) => (values[LAMP_WORDS[field] * n + k] = lamp[field]))
      return toWords(values, "lamps")
    },
  ),
  lampKinds: section(
    "lamp kinds",
    1,
    null,
    (line) => line.lamps,
    (v7) => v7.lamps.map(({ kind }) => LAMP_KINDS.indexOf(kind as "wall")),
  ),
} satisfies Layout<V7, OldLine>

/** A file's JSON line. */
const lineOf = (file: Uint8Array) =>
  JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10)))) as OldLine

test("decodeUpgraded reads a build of version 7, whose global file held the parked rests, the residents, the farms, their centres and the lamps, as the same build of today's", () => {
  const base = withVectors(built(data)),
    map = { ...base, spawns: { ...base.spawns, police: { x: 0, y: 0 } } }
  // spot 0 and 1 stand a Panda and a Carabinieri car level, the nearer to the station first; spot 2 only a Panda
  const spots = [
    { x: 1.5, y: -2, angle: 0.785, level: 0b1001, truck: true as const },
    { x: -3, y: 4.1, angle: -1, level: 0b1001 },
    { x: 9, y: 9, angle: 0, level: 0b0001 },
  ]
  const rests = [
    [300.1, 0.01, -0.02], // spot 0, panda
    [301.9, 0, 0.1 + 0.2], // spot 0, carabinieri
    [302.2, 0.003, -0.4], // spot 1, panda
    [302.5, -0.001, 1e-9], // spot 1, carabinieri
    [303, 0, 0], // spot 2, panda
  ] as const
  const carabinieri = [
    { spot: 0, rest: rests[1] },
    { spot: 1, rest: rests[3] },
  ]
  const farms = [
    { building: 0, rural: true, pen: false },
    { building: 1, rural: false, pen: true },
  ]
  const lamps = [
    { x: 1.0000000000000002, y: -2.5, nx: 0, ny: 1, kind: "wall" as const, z: 304.53 },
    { x: -8, y: 9, nx: 1, ny: 0, kind: "pole" as const, z: 301 },
  ]
  const bakes = { parked: { parked: spots, carabinieri }, farms, lamps, floors: [[279.31, 278.5]] }
  const cut = cutMap(map, "test"),
    tiles = [...cut.tiles(bakes).files.values()],
    { global, file, tile } = stampMap(cut.global(bakes), tiles)
  // version 7's files: the global file with the tables back where they stood, its tiles with no farms and no lamps
  const centres = farms.flatMap((f) => {
      const outer = map.buildings[f.building]!.outer
      let x = 0,
        y = 0
      for (let k = 0; k < outer.length; k += 2) [x, y] = [x + outer[k]!, y + outer[k + 1]!]
      return [x / (outer.length / 2), y / (outer.length / 2)]
    }),
    v7: V7 = {
      ...global,
      rests,
      residents: [0, Math.fround(1.3)],
      farms,
      centres,
      lamps,
    }
  const { carabinieri: _c, ...spawns } = global.spawns
  const line7: OldLine = {
    ...lineOf(file),
    version: 7,
    spawns: {
      ...spawns,
      parked: { spots: 3, rests: rests.length, models: VEHICLE_MODELS },
    },
    farms: farms.length,
    lamps: lamps.length,
    derived: { ...lineOf(file).derived, residents: 2, farms: centres.length },
  } as unknown as OldLine
  const v7File = encodeFile(V7_LAYOUT, line7, v7, "").file
  const bare = cut.tiles({ ...bakes, farms: [], lamps: [] }).files
  const v7Tiles = [...bare.values()].map((f) =>
    relined(relineTile(f, { hash: global.hash }), { version: 7 }),
  )
  assert.equal(lineOf(v7File).version, 7)
  const old = decodeUpgraded(v7File),
    today = decodeUpgraded(file)
  const oldMap = joinTiles(
      old.global,
      v7Tiles.map((f) => old.decodeTile(f)),
    ),
    todayMap = joinTiles(
      today.global,
      tiles.map((f) => today.decodeTile(tile(f))),
    )
  assert.deepEqual(old.global, today.global)
  assert.deepEqual(oldMap, todayMap)
  assert.equal(JSON.stringify(old.global.spawns), JSON.stringify(today.global.spawns))
  assert.deepEqual(today.global, decodeMap(file))
  assert.deepEqual(today.decodeTile(tile(tiles[0]!)), decodeTile(tile(tiles[0]!)))
  assert.deepEqual(old.global.spawns.parked, spots)
  assert.deepEqual(old.global.spawns.carabinieri, carabinieri)
  assert.deepEqual([oldMap.farms, oldMap.lamps], [farms, lamps])
  // each in the tile that holds it: the first farm's building stands in the south-west tile, the second's in the north-east one
  const here = (key: string) =>
    old.decodeTile(v7Tiles[[...bare.keys()].indexOf(key)]!).farms.map((f) => f.building)
  assert.deepEqual([here("-1_-1"), here("0_0")], [[0], [1]])
  assert.equal(MAP_VERSION, 8)
})
