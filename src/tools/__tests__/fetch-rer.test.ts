import assert from "node:assert/strict"
import { test } from "node:test"

import { copyDtmTile, checkDtmSamples, rasterTiles } from "../fetch-rer.ts"

test("rasterTiles splits the DTM into bounded, gap-free requests", () => {
  const tiles = rasterTiles(1727, 1001)
  assert.deepEqual(
    tiles.map(({ col, row, width, height }) => [col, row, width, height]),
    [
      [0, 0, 1726, 1000],
      [1726, 0, 1, 1000],
      [0, 1000, 1726, 1],
      [1726, 1000, 1, 1],
    ],
  )
  assert.equal(
    tiles.reduce((sum, tile) => sum + tile.width * tile.height, 0),
    1727 * 1001,
  )
})

test("copyDtmTile places adjacent raster samples without moving their seams", () => {
  const mosaic = new Float32Array(6).fill(Number.NaN)
  copyDtmTile(mosaic, 3, 2, { col: 0, row: 0, width: 2, height: 2 }, new Float32Array([1, 2, 4, 5]))
  copyDtmTile(mosaic, 3, 2, { col: 2, row: 0, width: 1, height: 2 }, new Float32Array([3, 6]))
  assert.deepEqual([...mosaic], [1, 2, 3, 4, 5, 6])
  assert.throws(
    () => copyDtmTile(mosaic, 3, 2, { col: 2, row: 0, width: 1, height: 2 }, new Float32Array([3])),
    /sample count/,
  )
})

test("copyDtmTile places southern and northern tiles in north-up raster row order", () => {
  const mosaic = new Float32Array(8).fill(Number.NaN)
  copyDtmTile(mosaic, 2, 4, { col: 0, row: 0, width: 2, height: 2 }, new Float32Array([1, 2, 3, 4]))
  copyDtmTile(mosaic, 2, 4, { col: 0, row: 2, width: 2, height: 2 }, new Float32Array([5, 6, 7, 8]))
  assert.deepEqual(mosaic, new Float32Array([5, 6, 7, 8, 1, 2, 3, 4]))
})

test("checkDtmSamples rejects non-finite and tile-nodata heights", () => {
  assert.doesNotThrow(() => checkDtmSamples(new Float32Array([100, 200]), -9999))
  assert.throws(() => checkDtmSamples(new Float32Array([100, -9999]), -9999), /missing heights/)
  assert.throws(
    () => checkDtmSamples(new Float32Array([100, Number.NaN]), -9999),
    /missing heights/,
  )
})
