import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap } from "../../sim/map/format/global-file.ts"
import { encodeFile, lineAt, relined } from "../../sim/map/format/sections.ts"
import { decodeTile, TILE_LAYOUT } from "../../sim/map/format/tile-file.ts"
import { decodeUpgraded } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** Tile file `today` as version 17 wrote it: every wall's coordinates, no steps and no count of free walls on its line. */
const v17 = (today: Uint8Array): Uint8Array => {
  const { line, at } = lineAt(today, "a tile file") as {
      readonly line: never
      readonly at: number
    },
    { flat } = decodeTile(today).walls,
    { freeWalls: _, ...old } = line as Record<string, unknown>
  const parts: Array<Uint8Array> = [
    new TextEncoder().encode(`${JSON.stringify({ ...old, version: 17 })}\n`),
  ]
  let from = at
  for (const [name, section] of Object.entries(TILE_LAYOUT)) {
    const to = from + section.bytes * section.count(line)
    if (name === "walls") {
      const every = { ...(line as object), freeWalls: flat.length / 4 } as never,
        stepped = { steps: new Int32Array(0), free: Array.from(flat) },
        { file } = encodeFile({ walls: TILE_LAYOUT.walls }, every, { stepped } as never, "")
      parts.push(file.subarray(file.indexOf(10) + 1))
    } else if (name !== "wallSteps") parts.push(today.subarray(from, to))
    from = to
  }
  return Buffer.concat(parts)
}

test("decodeUpgraded reads a build of version 17, whose tiles held every wall's coordinates, as today's; version 16 no longer", () => {
  const bakes = { parked: { parked: [], carabinieri: [] }, farms: [], lamps: [], floors: [[0, 0]] }
  const cut = cutMap(withVectors(built(data)), "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()]),
    tiles = [...cut.tiles(bakes).files.values()].map(tile)
  const upgraded = decodeUpgraded(relined(file, { version: 17 }))
  assert.deepEqual(upgraded.global, decodeMap(file))
  assert.deepEqual(
    tiles.map((f) => upgraded.decodeTile(v17(f))),
    tiles.map((f) => decodeTile(f)),
  )
  // Today's own files pass through as they are.
  const same = decodeUpgraded(file)
  assert.deepEqual(same.global, decodeMap(file))
  assert.deepEqual(same.decodeTile(tiles[0]!), decodeTile(tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(file, { version: 16 })),
    /the global map file is version 16, this decoder reads 18/,
  )
})
