import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { coverAt } from "../../sim/map/cover.ts"
import { isWood, MAP, OLIVE_TREES } from "../../sim/map/index.ts"
import { tilesOver, tileTrees } from "../../sim/map/tiles.ts"
import { cornerHeight, onBank, siteAt, type TreeKind } from "../tree-species.ts"

test("siteAt on Cesena: up the Savio from the town the woods are oaks and hop-hornbeams with few chestnuts and no beech, and the trees on the banks poplars, willows and robinias before any other", () => {
  const woods = new Map<TreeKind, number>(),
    banks = new Map<TreeKind, number>()
  const { x: X, y: Y } = MAP.spawns.player
  for (const key of tilesOver(X - 2500, Y - 5500, X, Y - 1500)) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length; k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!,
        bank = onBank(x, y)
      if (ids[k]! >= OLIVE_TREES || (!bank && !isWood(coverAt(x, y)))) continue
      const { kind } = siteAt(x, y, 3 * ids[k]!, cornerHeight, () => Number.NaN),
        into = bank ? banks : woods
      into.set(kind, (into.get(kind) ?? 0) + 1)
    }
  }
  const shareIn = (drawn: Map<TreeKind, number>, ...kinds: ReadonlyArray<TreeKind>) => {
    const all = [...drawn.values()].reduce((a, b) => a + b, 0)
    assert.ok(all > 1000, `${all} trees`)
    return kinds.reduce((sum, kind) => sum + (drawn.get(kind) ?? 0), 0) / all
  }
  const oaks = shareIn(woods, "oak", "hornbeam"),
    chestnuts = shareIn(woods, "chestnut"),
    riparian = shareIn(banks, "poplar", "willow", "robinia")
  assert.ok(oaks > 0.6, `${oaks} oaks and hop-hornbeams in the woods`)
  assert.ok(chestnuts > 0 && chestnuts < 0.07, `${chestnuts} chestnuts in the woods`)
  assert.equal(shareIn(woods, "beech") + shareIn(banks, "beech"), 0)
  assert.ok(riparian > 0.4, `${riparian} poplars, willows and robinias on the banks`)
})
