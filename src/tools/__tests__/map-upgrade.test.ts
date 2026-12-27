import assert from "node:assert/strict"
import { test } from "node:test"

import type { BuildingType } from "../../sim/map/building-types.ts"
import { decodeMap } from "../../sim/map/format/global-file.ts"
import { relined } from "../../sim/map/format/sections.ts"
import { decodeTile } from "../../sim/map/format/tile-file.ts"
import type { Building } from "../../sim/map/index.ts"
import { decodeUpgraded } from "../map-upgrade.ts"
import { stampMap } from "../stamp-map.ts"
import { cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** A version-14 building's class and facade style, and the type it reads as. */
const CASES: ReadonlyArray<readonly [kind: string, style: string, type: BuildingType]> = [
  ["house", "stone", "borgo"],
  ["house", "plaster", "villetta"],
  ["apartments", "plaster", "villetta"],
  ["church", "church", "church"],
  ["tower", "tower", "tower"],
  ["train_station", "station", "station"],
  ["industrial", "industrial", "industrial"],
  ["greenhouse", "industrial", "greenhouse"],
  ["ruins", "ruin", "ruin"],
  ["shed", "stone", "shed"], // the class before the style
  ["shed", "ruin", "ruin"], // but a ruin of any class
  ["farm_auxiliary", "plaster", "barn"],
]

/** The files of a build of today's version holding `buildings`. */
const build = (buildings: ReadonlyArray<Building>) => {
  const bakes = {
    parked: { parked: [], carabinieri: [] },
    farms: [],
    lamps: [],
    floors: [[0, 0]],
  }
  const cut = cutMap({ ...withVectors(built(data)), buildings: [...buildings] }, "test"),
    { file, tile } = stampMap(cut.global(bakes), [...cut.tiles(bakes).files.values()])
  return { file, tiles: [...cut.tiles(bakes).files.values()].map(tile) }
}
/** A tile file's layers of vectors, from its JSON line. */
const vectorsOf = (file: Uint8Array) => {
  const line: unknown = JSON.parse(new TextDecoder().decode(file.subarray(0, file.indexOf(10))))
  return (line as { vectors: { buildings: { items: ReadonlyArray<Building> } } }).vectors
}

test("decodeUpgraded reads a build of version 14, whose buildings held a class, a facade style, a ruin flag and a tint, as today's with the type those stand for; version 13 no longer", () => {
  const today = build(
    CASES.map(([, , type], k) => ({
      id: k + 1,
      type,
      h: 6,
      z0: 290,
      outer: [100, 100 + 20 * k, 110, 100 + 20 * k, 110, 110 + 20 * k],
    })),
  )
  const old = (building: Building) => {
    const { type: _, ...b } = building,
      [kind, style] = CASES[b.id - 1]!
    return { ...b, kind, style, ...(style === "ruin" ? { ruins: true } : {}), tint: 2 }
  }
  const v14 = (file: Uint8Array) => {
    const vectors = vectorsOf(file)
    return relined(file, {
      version: 14,
      vectors: {
        ...vectors,
        buildings: { ...vectors.buildings, items: vectors.buildings.items.map(old) },
      },
    })
  }
  const upgraded = decodeUpgraded(relined(today.file, { version: 14 }))
  assert.deepEqual(upgraded.global, decodeMap(today.file))
  assert.deepEqual(
    today.tiles.map((f) => upgraded.decodeTile(v14(f))),
    today.tiles.map((f) => decodeTile(f)),
  )
  // Today's own files pass through as they are.
  const same = decodeUpgraded(today.file)
  assert.deepEqual(same.global, decodeMap(today.file))
  assert.deepEqual(same.decodeTile(today.tiles[0]!), decodeTile(today.tiles[0]!))
  assert.throws(
    () => decodeUpgraded(relined(today.file, { version: 13 })),
    /the global map file is version 13, this decoder reads 15/,
  )
})
