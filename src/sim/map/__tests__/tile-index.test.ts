import assert from "node:assert/strict"
import { test } from "node:test"

import { tileIndex } from "../tile-index.ts"

/** An L: tiles 0_0, 0_1, 1_1 and 2_1 listed, the box's other tiles (1_0, 2_0) its notch, the heightmap's cell 4 m. */
const tiles = [
  { i: 0, j: 0 },
  { i: 0, j: 1 },
  { i: 1, j: 1 },
  { i: 2, j: 1 },
]
const index = tileIndex(tiles, 4)

test("a box over listed tiles names them in key order, and one over the notch the listed tiles round it", () => {
  assert.deepEqual(index.tilesOver(100, 100, 200, 200), ["0_0"])
  assert.deepEqual(index.tilesOver(1900, 2100, 2100, 2200), ["0_1", "1_1"])
  // slot 1_0 is the notch: the listed tiles of the nearest ring round it, each once
  assert.deepEqual(index.tilesOver(2500, 500, 2600, 600), ["0_0", "0_1", "1_1", "2_1"])
  assert.deepEqual(
    index.slotsOver(2500, 500, 2600, 600).map((s) => `${index.iOf(s)}_${index.jOf(s)}`),
    ["0_0", "0_1", "1_1", "2_1"],
  )
})

test("a box past the listed range reads the tile at the side", () => {
  assert.deepEqual(index.tilesOver(-5000, -5000, -4000, -4000), ["0_0"])
  assert.deepEqual(index.tilesOver(9000, 9000, 9100, 9100), ["2_1"])
})
