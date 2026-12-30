import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { tileLamps, tileVectors } from "../../sim/map/tiles.ts"
import { chunkTiles } from "../chunk-tiles.ts"
import { chunkOf } from "../chunks.ts"
import { emptySink, linear } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { Pieces } from "../pieces.ts"
import { residentAround } from "../testing.ts"

test("Fontana Masini has a raised stone sculpture and a visible basin in the playable square", () => {
  const site = MAP.pois.find((p) => p.kind === "landmark=site" && p.name === "Fontana Masini")
  assert.ok(site, "missing the mapped fountain")
  const { x, y } = site
  const plan = chunkTiles(),
    key = chunkOf(x, y),
    pieces = new Pieces(plan)
  residentAround([site], 60)
  for (const tile of plan.terrain[key]!)
    pieces.provide(tile, tileVectors(plan.keys[tile]!), tileLamps(plan.keys[tile]!))
  const entries = pieces.entries(key)
  const fountain = entries
    .filter((_, i) => i % 3 === 0)
    .map((id) => pieces.piece(id))
    .find(({ pts }) => pts.length === 2 && pts[0] === x && pts[1] === y)
  assert.ok(fountain, "the mapped fountain must draw a static piece")
  const sink = emptySink()
  fountain.draw(() => sink, 0, 0)
  const { position, color } = sink.solid,
    ground = terrainY(x, y),
    [r, g, b] = linear(PALETTE.waterShallow)
  let basin = 0,
    top = -Infinity
  for (let i = 0; i < position.length; i += 3) {
    assert.ok(Math.hypot(position[i]! - x, position[i + 2]! + y) < 6)
    const height = position[i + 1]! - ground
    top = Math.max(top, height)
    if (height > 0.3 && height < 1.2 && color[i] === r && color[i + 1] === g && color[i + 2] === b)
      basin++
  }
  assert.ok(basin >= 24, "water must be visible across the basin")
  assert.ok(top > 3, "the sculpture must rise above the basin")
})
