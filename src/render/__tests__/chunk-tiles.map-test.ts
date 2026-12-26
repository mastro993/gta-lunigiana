import assert from "node:assert/strict"
import { test } from "node:test"

import { tileLamps, tileVectors } from "../../sim/map/tiles.ts"
import { chunkTiles } from "../chunk-tiles.ts"
import { CHUNKS } from "../chunks.ts"
import { Pieces } from "../pieces.ts"
import {
  checkPlan,
  checkWithin,
  MOST_MEASURED,
  mostMeasured,
  spotsEvery,
} from "./chunk-tile-checks.ts"

// Map checks (pnpm test:map): every chunk of the map; chunk-tiles-slice-N.map-test.ts check every
// spot of it where a chunk's build reads past its square, and chunk-tiles.test.ts a few near Monzone.
const count = CHUNKS.x * CHUNKS.y
const plan = chunkTiles()

test("chunk tiles: a chunk's base holds its terrain's tiles; one tile owns each chunk", () => {
  checkPlan(
    plan,
    plan.keys.map((_, t) => t),
    Array.from({ length: count }, (_, key) => key),
  )
})

test("chunk tiles: a chunk's build reads its base, and a crossing's chunk the ground under the road ribbons it lies over", () => {
  const pieces = new Pieces(plan)
  for (const [t, key] of plan.keys.entries()) pieces.provide(t, tileVectors(key), tileLamps(key))
  let past = 0
  for (let key = 0; key < count; key++) {
    const entries = pieces.entries(key),
      needs = plan.needs(key, entries, (n) => pieces.piece(entries[n]!))
    for (const t of plan.base[key]!) assert.ok(needs.includes(t))
    if (needs.length > plan.base[key]!.length) past++
  }
  assert.ok(past > 0, "some chunk reads past its square")
})

test("chunk tiles: a view finds the chunks in its reach that measuring every chunk finds, in the same order, wherever it looks", () => {
  checkWithin(plan, spotsEvery(3000))
})

test("chunk tiles: a frame measures few chunks, wherever on the map it looks", () => {
  const most = mostMeasured(plan, spotsEvery(1000))
  assert.ok(most <= MOST_MEASURED, `${most} chunks measured`)
})
