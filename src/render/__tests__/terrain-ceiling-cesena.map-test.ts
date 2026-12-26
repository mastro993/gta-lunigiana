import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { assertCeilingsHold } from "./ceiling-checks.ts"

// Map check (pnpm test:map), on Cesena: this process picks it on its first line (terrain-ceiling.map-test.ts reads Lunigiana).

test("Cesena: no terrain node, nor the coarse grid along a tile's last row and column, stands over its block's ceiling", () => {
  // 625 blocks a tile, less those past the map's bounds.
  assert.ok(assertCeilingsHold() > 400 * MAP.tiles.length)
})
