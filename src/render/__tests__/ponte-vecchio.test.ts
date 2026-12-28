import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { emptySink, linear } from "../geometry.ts"
import { roadPieces } from "../lines.ts"
import { vectorsAround } from "../testing.ts"

test("Ponte Vecchio draws three distinct masonry arches, open over the Savio", () => {
  const index = MAP.roads.findIndex((r) => r.id === 219319938 && r.bridge === true)
  assert.notEqual(index, -1, "the surveyed arches belong to the drivable bridge")
  const site = MAP.pois.find((p) => p.id === -219319938)
  assert.ok(site, "missing the mapped bridge")
  const { roads } = vectorsAround([site], 80)
  const road = roads.items[roads.ids.indexOf(index)]
  assert.ok(road, "missing the mapped road profile")
  const [, bridge] = roadPieces(road)
  assert.ok(bridge)
  const spans: Array<number> = []
  let span = 0
  for (let k = 0; k < bridge.pts.length / 2 - 1; k++) {
    const sink = emptySink()
    bridge.draw(() => sink, k, k)
    const { color, position } = sink.solid,
      [red, green, blue] = linear(0x8c5841)
    const brick = color.some(
      (channel, i) =>
        i % 3 === 0 && channel === red && color[i + 1] === green && color[i + 2] === blue,
    )
    if (brick) {
      span += Math.hypot(
        bridge.pts[2 * k + 2]! - bridge.pts[2 * k]!,
        bridge.pts[2 * k + 3]! - bridge.pts[2 * k + 1]!,
      )
      const vertical = position.filter((_, i) => i % 3 === 1)
      assert.ok(Math.max(...vertical) - Math.min(...vertical) < 10, "the opening remains clear")
    } else if (span > 0) {
      spans.push(Math.round(span * 10) / 10)
      span = 0
    }
  }
  assert.deepEqual(spans, [22.6, 24.8, 22.6])
})
