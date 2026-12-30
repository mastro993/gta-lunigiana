// Issue #213's check of Regione Liguria's forest types on the built map, against the raw inputs
// `fetch-lig` wrote (tipi.json.gz and tipi-2010.json.gz, which `pnpm fetch-raw` restores): the tiles
// hold the type of the polygon each cell's centre lies in, and none off Liguria's woods, so no tree
// elsewhere draws its kind from one. A map test: it reads every tile.
import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { forestTypeAt } from "../../sim/map/cover.ts"
import { MAP, TILE } from "../../sim/map/index.ts"
import { residentTile, tileTrees } from "../../sim/map/tiles.ts"
import { pointInRing, ringBox } from "../geometry.ts"
import { FOREST_EDITIONS, ligFolders } from "../liguria.ts"
import { PARTS } from "../region.ts"
import { type LocalPolygon, readPolygons } from "../ucs.ts"

const ROOT = join(import.meta.dirname, "../../..")
/** The side of the squares the polygons are looked up by, m. */
const SQUARE = 250
/** A lookup of the code of the polygon of `polygons` that holds a point, by the squares their boxes meet. */
const codeAt = (polygons: ReadonlyArray<LocalPolygon>) => {
  const squares = new Map<string, Array<ReadonlyArray<ReadonlyArray<number>>>>(),
    codes = new Map<ReadonlyArray<ReadonlyArray<number>>, string>()
  for (const { code, rings } of polygons) {
    const flat = rings.map((ring) => ring.flat()),
      [x0, y0, x1, y1] = ringBox(flat[0]!).map((v) => Math.floor(v / SQUARE))
    codes.set(flat, code)
    for (let i = x0!; i <= x1!; i++)
      for (let j = y0!; j <= y1!; j++) {
        const list = squares.get(`${i}_${j}`)
        if (list === undefined) squares.set(`${i}_${j}`, [flat])
        else list.push(flat)
      }
  }
  return (x: number, y: number): string | undefined => {
    const held = squares
      .get(`${Math.floor(x / SQUARE)}_${Math.floor(y / SQUARE)}`)
      ?.find(([outer, ...holes]) => {
        const inside = (ring: ReadonlyArray<number>) => pointInRing(x, y, ring)
        return inside(outer!) && !holes.some(inside)
      })
    return held && codes.get(held)
  }
}

test("the tiles hold the forest type of the 2025 edition's polygon each cell's centre lies in, a river bed's the 2010 edition's, and none anywhere else: a tile off Liguria no cells of them", () => {
  const files = ligFolders(ROOT, PARTS)
  const [now, before] = FOREST_EDITIONS.map(({ file }) =>
    codeAt(readPolygons(files.map((dir) => join(dir, file)))),
  )
  /** The type each code was first met as: every later cell of the code must hold the same. */
  const types = new Map<string, string>()
  let mapped = 0,
    beds = 0,
    bare = 0
  for (const { i, j } of MAP.tiles) {
    let any = 0
    // Every 11th cell of every 11th row: 2,116 a tile, on no lattice of the polygons.
    for (let r = 0; r < 500; r += 11)
      for (let c = 0; c < 500; c += 11) {
        const x = TILE * i + 4 * c + 2,
          y = TILE * j + 4 * r + 2
        if (x > MAP.bounds.maxX || y > MAP.bounds.maxY) continue
        if (x < MAP.bounds.minX || y < MAP.bounds.minY) continue
        const code = now!(x, y),
          bed = code?.startsWith("511") === true,
          want = bed ? before!(x, y) : code,
          type = forestTypeAt(x, y)
        assert.equal(type === undefined, want === undefined, `${want} at ${x}, ${y}: ${type}`)
        if (type === undefined || want === undefined) continue
        assert.equal(types.get(want) ?? type, type, `${want} at ${x}, ${y}`)
        types.set(want, type)
        any++
        if (bed) beds++
      }
    mapped += any
    const key = `${i}_${j}`
    tileTrees(key)
    if (residentTile(key)!.data.forest.length === 0) {
      assert.equal(any, 0, key)
      bare++
    }
  }
  assert.ok(mapped > 10_000 && beds > 50, `${mapped} cells of a type, ${beds} of them in beds`)
  assert.ok(types.size > 40, `${types.size} codes`)
  assert.ok(bare > MAP.tiles.length / 2, `${bare} tiles with no type`)
  // The category's own tree, by the codes' two letters.
  for (const [code, type] of types) {
    const tree = {
      LE: /^holm-oak/,
      PC: /^pine/,
      OS: /^hornbeam/,
      QU: /^downy-oak/,
      CE: /^turkey-oak/,
      CA: /^chestnut/,
      FA: /^beech/,
    }[code.slice(0, 2)]
    if (tree !== undefined) assert.match(type, tree, code)
  }
  assert.equal(types.get("FR30X"), "poplar")
})
