import assert from "node:assert/strict"
import { test } from "node:test"

import { coverAt, forestTypeAt } from "../../sim/map/cover.ts"
import type { ForestType } from "../../sim/map/forest-types.ts"
import { heightAt, isWood, MAP, OLIVE_TREES, TILE } from "../../sim/map/index.ts"
import { HALO } from "../../sim/map/kinds.ts"
import { placeAt, tileTrees } from "../../sim/map/tiles.ts"
import { FOREST_MIXES } from "../forest-kinds.ts"
import { cornerHeight, RIPARIAN, siteAt, type TreeKind } from "../tree-species.ts"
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

/** How far a type's share of a kind may lie from its mix's on the built map, points of its trees, for a type of `least` trees or more. */
const TOLERANCE = { points: 2, least: 5000 } as const

test("trees: in the woods Liguria maps the type of, each kind holds its type's share of the trees within 2 points, whatever the bank, height and land cover", () => {
  const drawn = new Map<ForestType, Map<TreeKind, number>>()
  for (const key of KEYS) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length; k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!,
        type = forestTypeAt(x, y)
      if (type === undefined || ids[k]! >= OLIVE_TREES) continue
      const { kind } = siteAt(x, y, 3 * ids[k]!, cornerHeight, () => Number.NaN)
      const kinds = drawn.get(type) ?? new Map<TreeKind, number>()
      drawn.set(type, kinds.set(kind, (kinds.get(kind) ?? 0) + 1))
    }
  }
  let checked = 0
  for (const [type, kinds] of drawn) {
    const all = [...kinds.values()].reduce((a, b) => a + b, 0),
      mix = FOREST_MIXES[type]
    for (const kind of kinds.keys()) assert.ok(mix[kind] !== undefined, `a ${kind} in ${type}`)
    if (all < TOLERANCE.least) continue
    checked++
    for (const [kind, share] of Object.entries(mix)) {
      const got = (kinds.get(kind as TreeKind) ?? 0) / all
      assert.ok(
        Math.abs(got - share) <= TOLERANCE.points / 100,
        `${type}, ${all} trees: ${(100 * got).toFixed(1)}% ${kind}, its mix ${100 * share}%`,
      )
    }
  }
  assert.ok(checked >= 15, `${checked} types of ${TOLERANCE.least} trees or more`)
  assert.ok(drawn.has("poplar"), "the lower Magra's poplar woods")
})

/**
 * The forest inventory's hop-hornbeam, robinia and alder shares of the forest per band of height, [from, to) m and %: the
 * IFT's forest points over the 14 Lunigiana comuni by their first species (855, 957, 904, 633 and 362 points). Not below
 * 200 m, where the inventory's poplars and willows away from the banks and part of its oaks are drawn as the rest of the
 * broadleaf, so the robinia and the chestnut stand over their shares there (docs/map/limits-buildings-water-trees.md).
 */
const IFT_REST = [
  [200, 400, { hornbeam: 9.1, robinia: 9.7, alder: 0.9 }],
  [400, 600, { hornbeam: 19.5, robinia: 2.5, alder: 0.4 }],
  [600, 800, { hornbeam: 19.1, robinia: 0.9, alder: 0.7 }],
  [800, 1000, { hornbeam: 10.6, robinia: 0, alder: 2.8 }],
  [1000, 1200, { hornbeam: 6.6, robinia: 0, alder: 4.4 }],
] as const

test("trees: the beech's share of the woods' trees in each band of height, where no forest type is mapped, is within 10 points of the forest inventory's, and the hop-hornbeam's, the robinia's and the alder's from 200 m up within 5", () => {
  const bands = IFT_BEECH.map(() => ({ all: 0, beech: 0 })),
    rest = IFT_REST.map(() => ({ all: 0, hornbeam: 0, robinia: 0, alder: 0 }))
  for (const key of KEYS) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length; k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!
      // A tree out of the woods (a hedgerow's, a garden's) counts in no band, nor one of a mapped type.
      if (!isWood(coverAt(x, y)) || forestTypeAt(x, y) !== undefined) continue
      const z = heightAt(x, y),
        band = bands[IFT_BEECH.findIndex(([from, to]) => z >= from && z < to)],
        others = rest[IFT_REST.findIndex(([from, to]) => z >= from && z < to)]
      if (band === undefined && others === undefined) continue
      // The kind alone: no edge read (the shape is not counted), which would cost a stand per tree.
      const { kind } = siteAt(x, y, 3 * ids[k]!, cornerHeight, () => Number.NaN)
      if (band !== undefined) {
        band.all++
        if (kind === "beech") band.beech++
      }
      if (others !== undefined) {
        others.all++
        if (kind === "hornbeam" || kind === "robinia" || kind === "alder") others[kind]++
      }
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
  IFT_REST.forEach(([from, to, shares], b) => {
    const counted = rest[b]!
    for (const [kind, share] of Object.entries(shares) as Array<[keyof typeof shares, number]>) {
      const got = (100 * counted[kind]) / counted.all
      assert.ok(
        Math.abs(got - share) <= 5,
        `${from}–${to} m: ${got.toFixed(1)}% ${kind}, the IFT ${share}%`,
      )
    }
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
