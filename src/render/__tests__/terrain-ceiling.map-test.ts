import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { assertCeilingsHold } from "./ceiling-checks.ts"

// Map check (pnpm test:map); terrain-ceiling.test.ts looks round the spots it names.

test("no terrain node of the map, nor the coarse grid along a tile's last row and column, stands over its block's ceiling", () => {
  // 625 blocks a tile, less those past the map's bounds.
  assert.ok(assertCeilingsHold() > 400 * MAP.tiles.length)
})
