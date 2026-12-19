import assert from "node:assert/strict"
import { test } from "node:test"

import { splashShare } from "../splashes.ts"

test("no rain splashes nothing; harder rain splashes more of the ground, up to a cap", () => {
  assert.equal(splashShare(0), 0)
  const shares = [0.5, 2, 10, 100, 400].map(splashShare)
  for (let i = 1; i < shares.length; i++) assert.ok(shares[i]! >= shares[i - 1]!, shares.join(", "))
  assert.ok(shares[0]! > 0)
  assert.equal(shares[3], shares[4], "capped")
  assert.ok(shares[4]! < 0.1, "most of the ground stays dry each tick")
})
