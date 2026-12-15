// The pinned canopy's chain reaches every pixel (issue #146): each of Lunigiana's tiles, over its
// square cut to the region's bounds, holds a height on every pixel, so the flat canopy fills none
// of the map. A map test: it reads every tile's file in data/raw/rt/canopy.
import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { CANOPY_DIR, readCanopy } from "../canopy.ts"
import { canopyTiles, lackingPixels } from "../fetch-canopy.ts"
import { regionFromArgs } from "../region.ts"

const DIR = join(import.meta.dirname, "../../..", CANOPY_DIR)

test("canopy: every pixel of Lunigiana's tiles is measured, none left to the flat canopy", () => {
  const { parts, bounds } = regionFromArgs([])
  const lacking = canopyTiles(
    parts.flatMap((p) => p.rects),
    bounds,
  ).flatMap(({ i, j, rect }) => {
    const n = lackingPixels(i, j, rect, readCanopy(DIR, i, j)).reduce((m, g) => m + g, 0)
    return n === 0 ? [] : [`${i}_${j}: ${n} pixels`]
  })
  assert.deepEqual(lacking, [])
})
