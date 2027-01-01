import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { speciesAt, type TreeKind } from "../tree-species.ts"

test("speciesAt on Cesena: a tree out of the woods is what Romagna's towns plant, limes and planes (broadleaf), pines, poplars and oaks, never a chestnut; the woods keep their mix", () => {
  const N = 10_000
  const shares = (cover: "residential" | "farmland" | "forest") => {
    const n = new Map<TreeKind, number>()
    for (let k = 0; k < N; k++) {
      const kind = speciesAt(cover, 40, 0, (k + 0.5) / N)
      n.set(kind, (n.get(kind) ?? 0) + 1 / N)
    }
    return n
  }
  for (const cover of ["residential", "farmland"] as const) {
    const open = shares(cover)
    assert.deepEqual([...open.keys()].sort(), ["broadleaf", "oak", "pine", "poplar"])
    for (const [kind, share] of [
      ["broadleaf", 0.67],
      ["pine", 0.14],
      ["poplar", 0.1],
      ["oak", 0.09],
    ] as const)
      assert.ok(Math.abs(open.get(kind)! - share) < 1e-3, `${cover}: ${kind} ${open.get(kind)}`)
  }
  assert.ok(shares("forest").has("robinia"))
})
