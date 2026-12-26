import assert from "node:assert/strict"
import { test } from "node:test"

import { insideSpans } from "../../collide.ts"
import { bandedSpans } from "../spans.ts"

// A polygon 400 m by 100 m with a bay in its north side (x 180…220, down to y 40), and an island.
const RINGS = [
  [0, 0, 400, 0, 400, 100, 220, 100, 200, 40, 180, 100, 0, 100],
  [80, 40, 80, 60, 120, 60, 120, 40],
]
const SHORTEST = 1

test("spans: the parts of a segment inside a polygon are insideSpans' to the bit, on its edges and vertices, across them, by them and clear of them", () => {
  const whole = insideSpans(RINGS, SHORTEST),
    spans = bandedSpans(RINGS, SHORTEST)
  let parts = 0
  const ends: Array<readonly [number, number]> = []
  for (let x = -20; x <= 420; x += 20) for (let y = -20; y <= 120; y += 20) ends.push([x, y])
  for (const [ax, ay] of ends)
    for (const [dx, dy] of [
      [0.5, 0],
      [0, 0.9],
      [1, 0],
      [7, 3],
      [20, 0],
      [0, -20],
      [40, 60],
      [-400, 33],
    ] as const) {
      const want = whole(ax, ay, ax + dx, ay + dy)
      assert.deepEqual(
        spans(ax, ay, ax + dx, ay + dy),
        want,
        `from (${ax}, ${ay}) by (${dx}, ${dy})`,
      )
      parts += want.length
    }
  assert.ok(parts > 300, `${parts} parts inside`)
})
