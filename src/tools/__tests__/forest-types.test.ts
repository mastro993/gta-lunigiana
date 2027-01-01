import assert from "node:assert/strict"
import { test } from "node:test"

import { FOREST_TYPES, type ForestType } from "../../sim/map/forest-types.ts"
import { forestBlocks } from "../forest-types.ts"
import type { LocalPolygon } from "../ucs.ts"

/** A 40 × 8 m map of 4 m cells from (−20, 0): 10 × 2 cells. */
const heightmap = { cell: 4, cols: 11, rows: 3, x0: -20, y0: 0 }
const WHOLE = { c0: 0, r0: 0, cols: 10, rows: 2 }
/** A polygon of `code` from x0 to x1 over the map's height, less the holes. */
const band = (
  code: string,
  x0: number,
  x1: number,
  ...holes: ReadonlyArray<readonly [number, number]>
): LocalPolygon => ({
  id: 1,
  code,
  rings: [[x0, x1] as const, ...holes].map(([a, b]) => [
    [a, 0],
    [b, 0],
    [b, 8],
    [a, 8],
  ]),
})
const named = (values: Uint8Array): Array<ForestType | undefined> =>
  Array.from(values, (value) => FOREST_TYPES[value - 1])

test("forestBlocks gives each cell the 2025 edition's type, a hole none", () => {
  const cells = forestBlocks(
    heightmap,
    [band("PC31A", -20, -8, [-16, -12]), band("CA30D", -8, 0)],
    [],
  )(WHOLE)
  const row = ["pine-chestnut", undefined, "pine-chestnut", "chestnut-oak", "chestnut-oak"]
  assert.deepEqual(named(cells).slice(0, 5), row)
  assert.ok(cells.subarray(5, 10).every((value) => value === 0))
  assert.deepEqual(named(cells).slice(10, 15), row)
})

test("forestBlocks takes the 2010 edition's type in the 2025's river beds alone: not where 2025 maps a wood, nor where it maps neither", () => {
  const cells = forestBlocks(
    heightmap,
    [band("5114", -16, -4), band("FA10X", -4, 4)],
    [band("FR30X", -20, -8), band("CE10X", -4, 20)],
  )(WHOLE)
  assert.deepEqual(named(cells).slice(0, 6), [
    undefined, // 2010's poplars, where 2025 maps no bed
    "poplar",
    "poplar",
    undefined, // a bed 2010 maps no wood in
    "beech", // 2025's wood over 2010's
    "beech",
  ])
  assert.ok(
    cells.subarray(6, 10).every((value) => value === 0),
    "2010's oaks on no bed",
  )
})

test("forestBlocks: a block's cells come out as in the whole raster", () => {
  const blocks = forestBlocks(heightmap, [band("5111", -20, 20)], [band("FR10X", -10, 6)])
  const whole = blocks(WHOLE)
  for (const c0 of [0, 3, 7]) {
    const part = blocks({ c0, r0: 1, cols: 3, rows: 1 })
    assert.deepEqual(Array.from(part), Array.from(whole.subarray(10 + c0, 13 + c0)))
  }
  assert.ok(whole.some((value) => value > 0))
})

test("forestBlocks gives the robinia woods and their variant with other broadleaves types of their own, and a chestnut wood with hop-hornbeam its own", () => {
  const cells = forestBlocks(
    heightmap,
    [band("BS10X", -20, -12), band("BS10A", -12, -4), band("CA20B", -4, 4), band("BS20X", 4, 20)],
    [],
  )(WHOLE)
  assert.deepEqual(named(cells).slice(0, 10), [
    "robinia",
    "robinia",
    "robinia-broadleaf",
    "robinia-broadleaf",
    "chestnut-hornbeam",
    "chestnut-hornbeam",
    "mixed-broadleaf",
    "mixed-broadleaf",
    "mixed-broadleaf",
    "mixed-broadleaf",
  ])
})

test("forestBlocks refuses a type of the survey's it has no name for", () => {
  assert.throws(() => forestBlocks(heightmap, [band("QB10X", 0, 4)], []), /forest type QB10X/)
})
