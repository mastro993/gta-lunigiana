import assert from "node:assert/strict"
import { test } from "node:test"

import { insideSpans } from "../../collide.ts"
import { MAP, TILE } from "../../map/index.ts"
import { IN_POLYGON } from "../../map/kinds.ts"
import { placeAt } from "../../map/tiles.ts"
import { bandedSpans } from "../spans.ts"

// Map check (pnpm test:map): every river polygon of Lunigiana; spans.test.ts checks a small one.
test("spans: every waterway of every river polygon runs in it where insideSpans finds it, to the bit", (t) => {
  const seen = new Set<number>()
  let segments = 0
  for (const { i, j } of MAP.tiles) {
    const { water, areas } = placeAt((i + 0.5) * TILE, (j + 0.5) * TILE).vectors
    areas.items.forEach(({ rings, waters }, k) => {
      if (waters === undefined || seen.has(areas.ids[k]!)) return
      seen.add(areas.ids[k]!)
      const banded = bandedSpans(rings, IN_POLYGON),
        whole = insideSpans(rings, IN_POLYGON)
      for (const id of waters) {
        const { pts } = water.items[water.ids.indexOf(id)]!
        for (let n = 0; n + 3 < pts.length; n += 2, segments++) {
          const [ax, ay, bx, by] = pts.slice(n, n + 4) as [number, number, number, number]
          assert.deepEqual(banded(ax, ay, bx, by), whole(ax, ay, bx, by), `(${ax}, ${ay})`)
        }
      }
    })
  }
  t.diagnostic(`${segments} segments, ${seen.size} polygons`)
  assert.ok(segments > 10_000, `${segments} segments`)
})
