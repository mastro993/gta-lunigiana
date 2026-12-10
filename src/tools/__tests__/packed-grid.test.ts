import assert from "node:assert/strict"
import { test } from "node:test"

import { packGrid, unpackGrid } from "../packed-grid.ts"

test("a grid of decimetres packs and unpacks to the same heights, across chunks and at the int16 limits", () => {
  const length = (1 << 22) * 2 + 12_345
  const dm = Int16Array.from({ length }, (_, k) =>
    k % 1000 === 0 ? (k % 2000 === 0 ? -32768 : 32767) : Math.round(2000 + 800 * Math.sin(k / 500)),
  )
  const packed = packGrid(dm)
  assert.equal(packed.chunks.length, 3)
  assert.ok(packed.chunks.reduce((n, c) => n + c.length, 0) < dm.byteLength / 2)
  assert.deepEqual(unpackGrid(packed), dm)
})

test("an empty grid and a grid shorter than a chunk pack too", () => {
  assert.equal(unpackGrid(packGrid(new Int16Array(0))).length, 0)
  const dm = Int16Array.of(5, -3, 0, 32767, -32768, 1)
  assert.deepEqual(unpackGrid(packGrid(dm)), dm)
})
