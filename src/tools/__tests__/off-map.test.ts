// OFF_MAP's entries (off-map.ts): where each can come in.
import assert from "node:assert/strict"
import { test } from "node:test"

import { OFF_MAP } from "../off-map.ts"
import { REGION } from "../region.ts"

/** The tile size, m: the grid's side is the region's tiles' (`REGION.tiles`), cut to its box (`REGION.bounds`). */
const TILE = 2000

/** Whether (x, y) lies in the grid: inside the box, in a listed tile. */
const inGrid = (x: number, y: number): boolean => {
  const { minX, minY, maxX, maxY } = REGION.bounds
  const [i, j] = [Math.floor(x / TILE), Math.floor(y / TILE)]
  return (
    x >= minX &&
    x <= maxX &&
    y >= minY &&
    y <= maxY &&
    REGION.tiles.some((t) => t.i === i && t.j === j)
  )
}

// Regression: a part's box grew past entries three times (Bagnone's, Pontremoli's, the Cisa's) and
// each time the entries it passed stayed in the list, the catchments adding nothing at a point the
// grid holds ground round (`entries` in catchment.ts) while their numbers read as the area they
// brought. The Zeri part grew the box over the Cisa's x −26000 and −28800 heads (issue #26).
test("OFF_MAP: every entry lies on an edge of the grid, ground on one side and none on the other", () => {
  const reach = 1
  for (const {
    name,
    at: [x, y],
  } of OFF_MAP) {
    const held = [
      inGrid(x - reach, y),
      inGrid(x + reach, y),
      inGrid(x, y - reach),
      inGrid(x, y + reach),
    ].filter(Boolean).length
    assert.ok(
      held > 0 && held < 4,
      `${name} at (${x}, ${y}) lies on no edge of the grid: the catchments add nothing there`,
    )
  }
})
