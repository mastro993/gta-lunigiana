import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Vector3 } from "three"

import { fallenBy, topple } from "../felled.ts"

test("a tree falls slowly at first, then faster, a tall one for longer, and lies still after a small bounce", () => {
  assert.equal(fallenBy(12, 0), 0)
  assert.ok(fallenBy(12, 0.4) < 0.1)
  assert.ok(fallenBy(4, 1) > fallenBy(20, 1))
  assert.ok(fallenBy(12, 2) < 1, "bouncing")
  assert.equal(fallenBy(12, 4), 1)
})

test("a tree half fallen turns about the break in its trunk, whichever way it falls", () => {
  const rest = new Matrix4().makeScale(2, 8, 2).setPosition(5, 100, 7)
  for (const [dx, dz] of [
    [1, 0],
    [0, -1],
  ] as const) {
    const out = topple(rest, 8, 2, dx, dz, 1, () => 100, new Matrix4()),
      foot = new Vector3().applyMatrix4(out),
      tip = new Vector3(0, 1, 0).applyMatrix4(out)
    assert.ok(foot.distanceTo(new Vector3(5, 100, 7)) < 1e-6)
    assert.ok((tip.x - 5) * dx + (tip.z - 7) * dz > 7)
  }
})
