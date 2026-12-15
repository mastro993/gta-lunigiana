import assert from "node:assert/strict"
import { test } from "node:test"

import { chmTiles, mercator } from "../chm.ts"

test("CHMv2's tiles are named by the zoom-10 quadkey: one over a point, four over a box across a corner", () => {
  // Sheet 23d36's centre, on Monzone's floor.
  const p = mercator(44.1629, 10.1303)
  assert.deepEqual(chmTiles([...p, ...p]), ["1202231122"])
  // Its north-east corner, at the west edge of column 541 of 1024 and the north edge of row 371:
  // the tiles of columns 540–541 and rows 370–371, north row first.
  const corner = mercator(44.33956524809713, 10.1953125)
  assert.deepEqual(chmTiles([corner[0] - 10, corner[1] - 10, corner[0] + 10, corner[1] + 10]), [
    "1202231120",
    "1202231121",
    "1202231122",
    "1202231123",
  ])
})
