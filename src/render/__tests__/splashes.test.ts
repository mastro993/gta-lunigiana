import assert from "node:assert/strict"
import { test } from "node:test"

import { makeSplashes, splashShare, writeSplashes } from "../splashes.ts"

test("no rain splashes nothing; harder rain splashes more of the ground, up to a cap", () => {
  assert.equal(splashShare(0), 0)
  const shares = [0.5, 2, 10, 100, 400].map(splashShare)
  for (let i = 1; i < shares.length; i++) assert.ok(shares[i]! >= shares[i - 1]!, shares.join(", "))
  assert.ok(shares[0]! > 0)
  assert.equal(shares[3], shares[4], "capped")
  assert.ok(shares[4]! < 0.1, "most of the ground stays dry each tick")
})

test("the sky host's frame writes the rain's share and the sparkle's phase into the cells the post pass holds", () => {
  const splashes = makeSplashes(),
    { uSplashShare, uSplashPhase } = splashes
  writeSplashes(splashes, 10, 7.5)
  assert.deepEqual([uSplashShare.value, uSplashPhase.value], [splashShare(10), 7.5])
  assert.equal(splashes.uSplashShare, uSplashShare, "written by value, the uniform kept")
})
