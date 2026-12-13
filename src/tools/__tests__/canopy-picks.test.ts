import assert from "node:assert/strict"
import { test } from "node:test"

import { type LidarSheet, pickSheets, pickedThenListed } from "../canopy-picks.ts"
import { SIDE } from "../canopy.ts"

/** A sheet whose footprint is the local box [x0, y0, x1, y1], with `holes` boxes cut out of it. */
const sheet = (
  name: string,
  lot: string,
  year: number,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  holes: ReadonlyArray<readonly [number, number, number, number]> = [],
): LidarSheet => ({
  sheet: name,
  lot,
  year,
  mattm: lot === "006" || lot === "007",
  polygons: [
    [[x0, y0, x1, y0, x1, y1, x0, y1], ...holes.map(([a, b, c, d]) => [a, b, c, b, c, d, a, d])],
  ],
})

/** Tile (0, 0) with gaps on its south row's first `n` pixels (x 0 to 2n, y 0 to 2). */
const southRow = (n: number) => {
  const gaps = new Uint8Array(SIDE * SIDE)
  gaps.fill(1, 0, n)
  return { i: 0, j: 0, gaps }
}

test("Regione Toscana's sheets go before MATTM's and newer flights before older, each kept only for the gaps it holds first", () => {
  // Ten gap pixels, x 0–20: MATTM's 2008 sheet holds them all, lot 004's 2010 sheet x 0–12, lot
  // 013's 2012 sheet x 8–16, and lot 003's 2011 sheet x 10–14, which 2012 already holds.
  const { picks, left } = pickSheets(
    [
      sheet("23d11", "006", 2008, [0, 0, 20, 2]),
      sheet("23d11", "004", 2010, [0, 0, 12, 2]),
      sheet("23d12", "003", 2011, [10, 0, 14, 2]),
      sheet("23d12", "013", 2012, [8, 0, 16, 2]),
    ],
    [southRow(10)],
  )
  assert.deepEqual(
    picks.map(({ sheet: { sheet: s, lot }, pixels }) => `${s} ${lot} ${pixels}`),
    ["23d12 013 4", "23d11 004 4", "23d11 006 2"],
  )
  assert.equal(left, 0)
})

test("a pixel in a footprint's hole, or past every footprint, is left for CHMv2, and the gaps given are not changed", () => {
  const tile = southRow(10)
  const { picks, left } = pickSheets(
    [sheet("23d11", "004", 2010, [0, 0, 16, 2], [[4, 0, 8, 2]])],
    [tile],
  )
  // x 0–4 and 8–16: six pixels; the hole's two and x 16–20's two are left.
  assert.deepEqual(
    picks.map(({ pixels }) => pixels),
    [6],
  )
  assert.equal(left, 4)
  assert.equal(
    tile.gaps.reduce((n, g) => n + g, 0),
    10,
  )
})

test("a sheet of a tile with no gaps, or of none of the tiles, is not kept", () => {
  const none = { i: 0, j: 0, gaps: new Uint8Array(SIDE * SIDE) }
  const { picks, left } = pickSheets(
    [
      sheet("23d11", "004", 2010, [0, 0, 2000, 2000]),
      sheet("25b07", "004", 2010, [4000, 0, 6000, 2000]),
    ],
    [none],
  )
  assert.deepEqual(picks, [])
  assert.equal(left, 0)
})

test("a pick's sheets come first in the manifest, then the sheets it listed before, each once", () => {
  const pair = (name: string) => ({ dsm: `${name}_dsm`, dtm: `${name}_dtm` })
  assert.deepEqual(
    pickedThenListed(
      [pair("23d12_013"), pair("23d11_004")],
      [pair("23d11_004"), pair("22c47_006")],
    ),
    [pair("23d12_013"), pair("23d11_004"), pair("22c47_006")],
  )
})
