// The pinned canopy's sources reach every pixel (issue #146): each tile of each region, over its
// square cut to the region's bounds, holds a height on every pixel, so the flat canopy fills none
// of the maps. A map test: it reads every tile's canopy file in data/raw.
import assert from "node:assert/strict"
import { join } from "node:path"
import { test } from "node:test"

import { canopyDir, readCanopy } from "../canopy.ts"
import { canopyTiles, lackingPixels } from "../fetch-canopy.ts"
import { regionFromArgs } from "../region.ts"

for (const key of ["lunigiana", "cesena"])
  test(`canopy: every pixel of ${key}'s tiles is measured, none left to the flat canopy`, () => {
    const region = regionFromArgs(["--region", key]),
      dir = join(import.meta.dirname, "../../..", canopyDir(region))
    const lacking = canopyTiles(
      region.parts.flatMap((p) => p.rects),
      region.bounds,
    ).flatMap(({ i, j, rect }) => {
      const n = lackingPixels(i, j, rect, readCanopy(dir, i, j)).reduce((m, g) => m + g, 0)
      return n === 0 ? [] : [`${i}_${j}: ${n} pixels`]
    })
    assert.deepEqual(lacking, [])
  })
