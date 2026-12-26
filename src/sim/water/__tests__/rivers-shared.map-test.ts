import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP, TILE } from "../../map/index.ts"
import { assertPoolsAlone } from "./pools.ts"

// Map check (pnpm test:map): every tile of Lunigiana; rivers-shared.test.ts checks two.
test("rivers: every tile's river polygons, those taken from another tile here too, are to the bit those the tile works out alone", (t) => {
  let rivers = 0
  for (const { i, j } of MAP.tiles) rivers += assertPoolsAlone((i + 0.5) * TILE, (j + 0.5) * TILE)
  t.diagnostic(`${rivers} river polygons in ${MAP.tiles.length} tiles`)
  assert.ok(rivers > MAP.tiles.length / 10, `${rivers} river polygons`)
})
