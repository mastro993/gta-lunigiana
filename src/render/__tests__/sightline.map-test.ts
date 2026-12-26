import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { assertSightEverywhere } from "./sight-checks.ts"

// Map check (pnpm test:map); sightline.test.ts looks round the spots it names.

test("on every tile, its seams, bridges and tunnels among them, a sight line meets what a look round each of its steps does", () => {
  const met = assertSightEverywhere()
  assert.ok(Math.min(met.open, met.hill, met.other) > MAP.tiles.length / 4, JSON.stringify(met))
})
