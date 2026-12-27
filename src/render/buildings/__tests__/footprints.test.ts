import assert from "node:assert/strict"
import { test } from "node:test"

import { fillsBox, orientedBox, wingsOf } from "../footprints.ts"
import { E, L, oblong, placed, T, U, WEDGE, Z } from "./shapes.ts"

test("orientedBox recovers a rotated rectangle, long axis first", () => {
  const box = orientedBox(placed([-6, -2, 6, -2, 6, 2, -6, 2], 0.5, 10, 5))
  assert.ok(Math.abs(box.a - 6) < 1e-9 && Math.abs(box.b - 2) < 1e-9)
  assert.ok(Math.abs(box.cx - 10) < 1e-9 && Math.abs(box.cy - 5) < 1e-9)
  assert.ok(Math.abs(Math.abs(box.ux * Math.cos(0.5) + box.uy * Math.sin(0.5)) - 1) < 1e-9)
})

const fills = (ring: ReadonlyArray<number>) => fillsBox(ring, orientedBox(ring))
/** The sizes of a footprint's wings, m, the shorter side first. */
const wings = (ring: ReadonlyArray<number>) =>
  wingsOf(ring, orientedBox(ring))?.map(({ u0, u1, v0, v1 }) =>
    [u1 - u0, v1 - v0].sort((a, b) => a - b).map((m) => Math.round(m * 10) / 10),
  )

test("a rectangle fills its box; an L, a T, a U, a Z and a wedge do not", () => {
  assert.ok(fills(placed(oblong(12, 8), 1)))
  for (const ring of [L, T, U, Z, WEDGE]) assert.ok(!fills(ring))
})

test("an L splits into two wings, a T, a U and a Z into three at most, the deepest first, whichever way they face", () => {
  for (const angle of [0, 0.4, 2, -1.2]) {
    assert.deepEqual(wings(placed(L, angle, 300, -80)), [
      [8, 20],
      [8, 10],
    ])
    assert.deepEqual(wings(placed(T, angle)), [
      [8, 24],
      [6, 10],
    ])
    assert.deepEqual(wings(placed(U, angle)), [
      [8, 24],
      [7, 10],
      [7, 10],
    ])
    assert.equal(wings(placed(Z, angle))?.length, 2)
  }
})

test("the surveys' noise does not hide a wing: short edges, jogs under a metre and walls a few degrees off square", () => {
  const noisy = [
    0, 0, 11, 0.3, 11.1, 0.1, 20, 0.2, 20.3, 8, 8.2, 8.4, 8, 12, 7.4, 12, 7.5, 18, 0, 18,
  ]
  const depths = wings(noisy)?.map(([depth]) => depth!) ?? []
  assert.equal(depths.length, 2)
  assert.ok(depths.every((depth) => Math.abs(depth - 8) < 0.5))
})

test("a wedge, an E of four rectangles and a ring of slanted walls have no wings", () => {
  assert.equal(wings(WEDGE), undefined)
  assert.equal(wings(E), undefined)
  assert.equal(wings([0, 0, 20, 0, 20, 6, 12, 6, 4, 16, 0, 16]), undefined)
})
