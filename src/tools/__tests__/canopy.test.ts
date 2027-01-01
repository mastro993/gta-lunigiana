import assert from "node:assert/strict"
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { deflateSync } from "node:zlib"

import { NO_CANOPY, SIDE, canopyPath, canopyReader, steps } from "../canopy.ts"
import { lackingPixels, tileCanopy } from "../fetch-canopy.ts"

/** Lucido's anchor: tile (0, 0)'s first pixel is the anchor's (1450, 3050). */
const ANCHOR = { x: -2900, y: -6100 }

test("a height in the canopy's steps: half metres rounded down, 127 m at most", () => {
  assert.deepEqual(
    [0, 0.99, 1, 2.99, 3, 3.4, 127, 127.5, 300].map(steps),
    [0, 1, 2, 5, 6, 6, 254, 254, 254],
  )
})

test("the reader joins a block from the tiles' files, none where a tile has no file and was never fetched, and throws for a fetched one without", () => {
  const dir = mkdtempSync(join(tmpdir(), "canopy-"))
  try {
    // Tile (0, 0) holds 10 in its south-west pixel and 20 in its north-east one; tile (1, 0) holds
    // 30 in its south-west pixel.
    const write = (i: number, j: number, set: ReadonlyArray<readonly [number, number]>) => {
      const cells = new Uint8Array(SIDE * SIDE)
      for (const [k, v] of set) cells[k] = v
      writeFileSync(canopyPath(dir, i, j), deflateSync(cells))
    }
    write(0, 0, [
      [0, 10],
      [SIDE * SIDE - 1, 20],
    ])
    write(1, 0, [[0, 30]])
    // A 2 × 2 block round x = 2000, y = 2000 (tile (0, 0)'s north-east corner): pixels from the
    // anchor 2449–2450 east and 4049–4050 north.
    const read = canopyReader(dir, ANCHOR, [
      { i: 0, j: 0 },
      { i: 1, j: 0 },
    ])
    assert.deepEqual(Array.from(read({ c0: 2449, r0: 4049, cols: 2, rows: 2 })), [
      20,
      0,
      NO_CANOPY,
      NO_CANOPY,
    ])
    // Tile (0, 0)'s south-west pixel and tile (1, 0)'s, 1000 pixels east.
    assert.deepEqual(Array.from(read({ c0: 1450, r0: 3050, cols: 1, rows: 1 })), [10])
    assert.deepEqual(Array.from(read({ c0: 2450, r0: 3050, cols: 1, rows: 1 })), [30])
    // Tile (0, 1) has no file: none when no part fetches it, an error when one does.
    assert.throws(
      () => canopyReader(dir, ANCHOR, [{ i: 0, j: 1 }])({ c0: 1450, r0: 4050, cols: 1, rows: 1 }),
      /0_1\.bin is missing: run pnpm fetch-rt <part> canopy/,
    )
  } finally {
    rmSync(dir, { recursive: true })
  }
})

/** A height over the ground of `rise(x, y)` on each 1 m cell, its value at its centre (cells on whole metres). */
const over =
  (rise: (x: number, y: number) => number) =>
  (x: number, y: number): number =>
    rise(Math.floor(x), Math.floor(y))

test("a pixel's canopy is the highest of its four 1 m cells over the terrain, a pit or anything under 1.5 m none, and no data no canopy", () => {
  // Tile (0, 0)'s first five pixels along its south row: x 0–10, y 0–2.
  const rises: Record<string, number> = {
    // Pixel 0: one cell 7.3 m up, its others 2 m.
    "1,1": 7.3,
    // Pixel 1: a pit 4 m deep, its others 0.5 m; pixel 2, all 1.4 m.
    "2,0": -4,
    // Pixel 3: 127.6 m, past the tallest step.
    "6,0": 127.6,
  }
  const rise = (x: number, y: number) =>
    rises[`${x},${y}`] ?? (x < 2 ? 2 : x < 4 ? 0.5 : x < 6 ? 1.4 : x < 8 ? 3 : Number.NaN)
  const { cells, added } = tileCanopy(0, 0, [0, 0, 10, 2], undefined, over(rise))
  assert.deepEqual(Array.from(cells.subarray(0, 6)), [14, 0, 0, 254, NO_CANOPY, NO_CANOPY])
  assert.equal(added, 4)
  // Nothing else of the tile is touched.
  assert.ok(cells.subarray(SIDE).every((c) => c === NO_CANOPY))
})

test("a pixel a file holds keeps its height, and a second fetch adds nothing", () => {
  const first = tileCanopy(
    3,
    -2,
    [6000, -4000, 6010, -3990],
    undefined,
    over(() => 5),
  )
  assert.equal(first.added, 25)
  const held = first.cells.slice()
  held[0] = 40
  const again = tileCanopy(
    3,
    -2,
    [6000, -4000, 6010, -3990],
    held,
    over(() => 9),
  )
  assert.equal(again.added, 0)
  assert.deepEqual(again.cells, held)
  // A wider square adds only its new pixels, from the surface it reads now.
  const wider = tileCanopy(
    3,
    -2,
    [6000, -4000, 6012, -3990],
    held,
    over(() => 9),
  )
  assert.equal(wider.added, 5)
  assert.equal(wider.cells[5], 18)
  assert.equal(wider.cells[1], 10)
})

test("a tile lacks the pixels of its square its file does not hold, a pixel no source measured among them", () => {
  const rect = [6000, -4000, 6010, -3990] as const
  const lacks = (r: typeof rect | [number, number, number, number], held?: Uint8Array) =>
    lackingPixels(3, -2, r, held).reduce((n, g) => n + g, 0)
  assert.equal(lacks(rect), 25)
  const { cells } = tileCanopy(
    3,
    -2,
    rect,
    undefined,
    over(() => 5),
  )
  assert.equal(lacks(rect, cells), 0)
  // A pixel no source measured, or a square grown past the file's pixels, is still lacking.
  const unmeasured = cells.slice()
  unmeasured[SIDE * 4 + 4] = NO_CANOPY
  assert.equal(lacks(rect, unmeasured), 1)
  assert.equal(lackingPixels(3, -2, rect, unmeasured)[SIDE * 4 + 4], 1)
  assert.equal(lacks([6000, -4000, 6012, -3990], cells), 5)
})
