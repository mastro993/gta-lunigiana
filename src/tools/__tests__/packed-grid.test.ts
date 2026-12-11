import assert from "node:assert/strict"
import { test } from "node:test"

import { packGrid, unpackGrid } from "../packed-grid.ts"

test("an empty grid and a grid shorter than a chunk pack too", () => {
  assert.equal(unpackGrid(packGrid(new Int16Array(0))).length, 0)
  const dm = Int16Array.of(5, -3, 0, 32767, -32768, 1)
  assert.deepEqual(unpackGrid(packGrid(dm)), dm)
})
