import assert from "node:assert/strict"
import { test } from "node:test"

import { wallsOf } from "../../sim/map/__tests__/wall-kinds.ts"
import { decodeMap } from "../../sim/map/format/global-file.ts"
import { encodeFile, lineOf, relined } from "../../sim/map/format/sections.ts"
import { decodeTile, TILE_LAYOUT, type TileData } from "../../sim/map/format/tile-file.ts"
import { WALL, wallsSaying } from "../../sim/map/wall-list.ts"
import { decodeUpgraded } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

const KINDS = ["walk", "shore", "drive"] as const
type Kind = (typeof KINDS)[number]

const NEWLINE = 10
/** A file's bytes after its line, cut where each section of `TILE_LAYOUT` ends. */
const sectionsOf = (file: Uint8Array): ReadonlyMap<string, Uint8Array> => {
  const line = lineOf(file, "a tile file") as never
  let at = file.indexOf(NEWLINE) + 1
  return new Map(
    Object.entries(TILE_LAYOUT).map(([name, section]) => {
      const bytes = section.bytes * section.count(line)
      return [name, file.subarray(at, (at += bytes))]
    }),
  )
}

/**
 * Tile file `today` as version 16 wrote it: a list of walls for each kind with its own indices, which
 * `idOf` gives from today's, their coordinates and indices after the heightmap and their levels
 * after the forest types.
 */
const v16 = (today: Uint8Array, idOf: (id: number, kind: Kind) => number): Uint8Array => {
  const tile = decodeTile(today),
    line = lineOf(today, "a tile file") as Record<string, unknown>,
    sections = sectionsOf(today)
  const ofKind = (kind: Kind): TileData["walls"] => {
    const at = wallsSaying(tile.walls.flags, WALL[kind])
    return {
      flat: wallsOf(tile.walls, kind).walls,
      levels: wallsOf(tile.walls, kind).levels,
      flags: Uint8Array.from(at, () => 0),
      ids: Int32Array.from(at, (k) => idOf(tile.walls.ids[k]!, kind)),
    }
  }
  const walls = { walk: ofKind("walk"), shore: ofKind("shore"), drive: ofKind("drive") },
    counts = Object.fromEntries(KINDS.map((kind) => [kind, walls[kind].ids.length]))
  /** Section `name` of the walls of `kind`, packed as today's is. */
  const packed = (name: "walls" | "wallIds" | "wallLevels", kind: Kind): Uint8Array => {
    const { file } = encodeFile(
      { [name]: TILE_LAYOUT[name] },
      { ...line, walls: walls[kind].ids.length } as never,
      { ...tile, walls: walls[kind] },
      "",
    )
    return file.subarray(file.indexOf(NEWLINE) + 1)
  }
  const {
      coordinates,
      heightmap,
      walls: _,
      wallIds: __,
      wallFlags: ___,
      wallLevels: ____,
      ...after
    } = Object.fromEntries(sections),
    { trees, ids, cover, forest, ...placed } = after
  return Buffer.concat([
    new TextEncoder().encode(`${JSON.stringify({ ...line, version: 16, walls: counts })}\n`),
    coordinates!,
    heightmap!,
    ...KINDS.map((kind) => packed("walls", kind)),
    ...KINDS.map((kind) => packed("wallIds", kind)),
    trees!,
    ids!,
    cover!,
    forest!,
    packed("wallLevels", "walk"),
    packed("wallLevels", "drive"),
    ...Object.values(placed),
  ])
}

test("decodeUpgraded reads a build of version 16, whose tiles held a list of walls for each kind, with every kind's walls, levels and order as they were; version 15 no longer", () => {
  const bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  // The fixture's walls: two for walkers, one for vehicles, the shore's.
  const cut = cutMap(withVectors(built(data)), "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile),
    { walls } = lineOf(file, "the global map file") as { readonly walls: object }
  const first = { walk: 0, drive: 2, shore: 3 }
  const upgraded = decodeUpgraded(
    relined(file, { version: 16, walls: { ...walls, counts: { walk: 2, drive: 1 } } }),
  )
  assert.deepEqual(upgraded.global, decodeMap(file))
  assert.deepEqual(
    tiles.map((f) => upgraded.decodeTile(v16(f, (id, kind) => id - first[kind]))),
    tiles.map((f) => decodeTile(f)),
  )
  // Today's own files pass through as they are.
  const same = decodeUpgraded(file)
  assert.deepEqual(same.global, decodeMap(file))
  assert.deepEqual(same.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 15 })),
    /the global map file is version 15, this decoder reads 17/,
  )
})
