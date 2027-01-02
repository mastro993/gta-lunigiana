import assert from "node:assert/strict"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { type TestContext, test } from "node:test"
import { pathToFileURL } from "node:url"
import { gzipSync } from "node:zlib"

import { plain } from "../../sim/map/format/__tests__/plain.ts"
import {
  decodeTile,
  encodeTile,
  type Layer,
  type TileData,
} from "../../sim/map/format/tile-file.ts"
import { openWholeMap, readWholeMap } from "../map-file.ts"
import { stampMap } from "../stamp-map.ts"
import { type BuiltMap, cutMap } from "../tile-map.ts"
import { built, data, withVectors } from "./built-map.ts"

/** The farms and lamps baked onto `MAP`. */
const PLACED = {
  farms: [
    { building: 0, rural: true, pen: false },
    { building: 1, rural: false, pen: true },
  ],
  lamps: [
    { x: 1, y: -2.5, nx: 0, ny: 1, kind: "wall" as const, z: 304.5 },
    { x: -8, y: 9, nx: 1, ny: 0, kind: "pole" as const, z: 301 },
  ],
}

/** `map` with PLACED cut, stamped and written to a folder of the test's own, each tile's file as `tileFile` makes it of its own: its global file's URL. */
const written = (
  t: TestContext,
  map: BuiltMap,
  tileFile: (file: Uint8Array, key: string) => Uint8Array = (file) => file,
): URL => {
  const dir = mkdtempSync(join(tmpdir(), "map-file-"))
  t.after(() => rmSync(dir, { recursive: true }))
  const cut = cutMap(map, "test"),
    { files } = cut.tiles(PLACED),
    stamped = stampMap(cut.global(PLACED), files.values()),
    name = stamped.global.name
  mkdirSync(join(dir, name))
  writeFileSync(join(dir, `${name}.bin`), gzipSync(stamped.file))
  for (const [key, file] of files)
    writeFileSync(join(dir, name, `${key}.bin`), gzipSync(tileFile(stamped.tile(file), key)))
  return pathToFileURL(join(dir, `${name}.bin`))
}

/** `built(data)` with vectors. */
const MAP = withVectors(built(data))

test("openWholeMap gives every layer readWholeMap does", (t) => {
  const url = written(t, MAP),
    opened = openWholeMap(url)
  assert.deepEqual(plain(opened), plain(readWholeMap(url)))
  assert.equal(opened.roads.length, MAP.roads.length)
  assert.deepEqual([opened.farms, opened.lamps], [PLACED.farms, PLACED.lamps])
  // one list however often it is read: tests find a feature in it by identity
  assert.equal(opened.roads, opened.roads)
  assert.equal(opened.heightmap.data, opened.heightmap.data)
})

test("openWholeMap reads the vectors with the tiles' dense layers unread", (t) => {
  /** The file up to its dense layers: its line and the vectors' coordinates. */
  const head = (file: Uint8Array) => {
    const end = file.indexOf(10) + 1,
      { coordinates } = JSON.parse(Buffer.from(file.subarray(0, end)).toString()) as {
        readonly coordinates: number
      }
    return file.subarray(0, end + 4 * coordinates)
  }
  const url = written(t, MAP, head),
    opened = openWholeMap(url)
  assert.deepEqual(opened.buildings, MAP.buildings)
  assert.throws(() => opened.cover, /map: a tile file ends at byte \d+, inside its cover/)
  assert.throws(() => readWholeMap(url), /inside its heightmap/)
})

test("a whole map throws for a feature that is in no tile, whichever layer it is of", (t) => {
  /** The map at whose tiles, each as `less` makes it, an item 0 is missing. */
  const lacking = (less: (tile: TileData) => Partial<TileData>) =>
    written(t, MAP, (file) => {
      const tile = decodeTile(file)
      return encodeTile({ ...tile, ...less(tile) }).file
    })
  const rest = <T>({ ids, items }: Layer<T>): Layer<T> => ({
    ids: ids.filter((id) => id !== 0),
    items: items.filter((_, k) => ids[k] !== 0),
  })
  const road = lacking(({ vectors }) => ({ vectors: { ...vectors, roads: rest(vectors.roads) } })),
    lamp = lacking(({ lamps }) => ({ lamps: rest(lamps) })),
    wall = lacking(({ walls: { ids, flat, flags, levels } }) => ({
      walls: {
        ids: ids.filter((id) => id !== 0),
        flat: flat.filter((_, k) => ids[k >> 2] !== 0),
        flags: flags.filter((_, k) => ids[k] !== 0),
        levels: levels.filter((_, k) => ids[k] !== 0),
      },
    }))
  assert.throws(() => openWholeMap(road).roads, /join: roads 0 is in no tile/)
  assert.throws(() => openWholeMap(lamp).lamps, /join: lamp 0 is in no tile/)
  // Regression: the last wall was lost and the missing one came back at the origin.
  assert.throws(() => openWholeMap(wall).walls.flat, /join: a wall before wall \d+ is in no tile/)
  for (const url of [road, lamp, wall]) assert.throws(() => readWholeMap(url), /is in no tile/)
})

test("openWholeMap refuses a tile from another build", (t) => {
  const line = (file: Uint8Array) => Buffer.from(file).toString("latin1")
  const url = written(t, MAP, (file, key) =>
    key === "0_0"
      ? Buffer.from(line(file).replace(/"hash":"\w+"/, '"hash":"feedfeedfeedfeed"'), "latin1")
      : file,
  )
  assert.throws(
    () => openWholeMap(url).roads,
    /join: tile 0_0 is from another build \(feedfeedfeedfeed, not \w+\)/,
  )
})
