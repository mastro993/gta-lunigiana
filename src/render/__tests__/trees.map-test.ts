import assert from "node:assert/strict"
import { test } from "node:test"

import { coverAt } from "../../sim/map/cover.ts"
import { heightAt, isWood, MAP, TILE } from "../../sim/map/index.ts"
import { HALO } from "../../sim/map/kinds.ts"
import { placeAt, tileTrees } from "../../sim/map/tiles.ts"
import { cornerHeight, RIPARIAN, siteAt } from "../tree-species.ts"
import { assertChunkTrees } from "./chunk-trees.ts"

// Map checks (pnpm test:map): every tile's trees and every chunk; trees.test.ts checks a few tiles.
const KEYS = MAP.tiles.map(({ i, j }) => `${i}_${j}`)

test("trees: each tile's ids ascend, and no two trees of the map share one (a look's seed)", () => {
  for (const key of KEYS) {
    const { ids } = tileTrees(key)
    assert.ok(
      ids.every((id, k) => k === 0 || id > ids[k - 1]!),
      `${key}: ids in the whole map's order`,
    )
  }
  // 18,207,421 trees today, more than a JS Set holds (2^24 = 16,777,216): the ids, sorted in one
  // typed array, repeat nowhere when no neighbours are equal.
  const tiles = KEYS.map((key) => tileTrees(key).ids)
  const all = new Int32Array(tiles.reduce((n, ids) => n + ids.length, 0))
  let at = 0
  for (const ids of tiles) {
    all.set(ids, at)
    at += ids.length
  }
  all.sort()
  for (let k = 1; k < all.length; k++)
    if (all[k] === all[k - 1]) assert.fail(`two trees share the id ${all[k]}`)
})

test("trees: each chunk's from the tiles it reads are the whole map's bucket for it, apron mirrors and order included", () => {
  const { checked, mirrored } = assertChunkTrees(KEYS)
  assert.ok(checked > 1000, `${checked} chunks hold trees`)
  assert.ok(mirrored > 100, `${mirrored} apron chunks hold mirrored trees`)
})

/**
 * The forest inventory's beech share of the forest per band of height, [from, to) m and % (issue
 * #14: Regione Toscana's IFT over the 14 Lunigiana comuni; 0–1% at 400–800 m).
 */
const IFT_BEECH = [
  [0, 200, 0],
  [200, 400, 0],
  [400, 800, 0.5],
  [800, 1000, 16],
  [1000, 1200, 55],
  [1200, 1400, 89],
  [1400, 1600, 100],
] as const

test("trees: the beech's share of the woods' trees in each band of height is within 10 points of the forest inventory's", () => {
  const bands = IFT_BEECH.map(() => ({ all: 0, beech: 0 }))
  for (const key of KEYS) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length; k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!
      // A tree out of the woods (a hedgerow's, a garden's) counts in no band.
      if (!isWood(coverAt(x, y))) continue
      const z = heightAt(x, y),
        band = bands[IFT_BEECH.findIndex(([from, to]) => z >= from && z < to)]
      if (band === undefined) continue
      band.all++
      // The kind alone: no edge read (the shape is not counted), which would cost a stand per tree.
      if (siteAt(x, y, 3 * ids[k]!, cornerHeight, () => Number.NaN).kind === "beech") band.beech++
    }
  }
  IFT_BEECH.forEach(([from, to, share], b) => {
    const { all, beech } = bands[b]!
    assert.ok(all > 1000, `${from}–${to} m: ${all} trees`)
    const got = (100 * beech) / all
    assert.ok(
      Math.abs(got - share) <= 10,
      `${from}–${to} m: ${got.toFixed(1)}% beech, the IFT ${share}%`,
    )
  })
})

test("trees: a tile holds the water within the riparian reach of its trees' banks: every stream 4 m wide or more fits the reach and its bank's half-width in HALO", () => {
  let streams = 0
  for (const { i, j } of MAP.tiles)
    for (const water of placeAt(TILE * (i + 0.5), TILE * (j + 0.5)).vectors.water.items) {
      if (water.w < RIPARIAN.wide) continue
      streams++
      const half = Math.max(water.w / 2, water.bed)
      assert.ok(half + RIPARIAN.reach <= HALO, `a stream ${water.w} m wide on a bed ${water.bed} m`)
    }
  assert.ok(streams > 1000, `${streams} streams`)
})
