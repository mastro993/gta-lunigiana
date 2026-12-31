import assert from "node:assert/strict"
import { test } from "node:test"

import { heightAt } from "../../../sim/map/index.ts"
import { CLEAR } from "../hearing.ts"
import { makeOccluder } from "../occluder.ts"

/** A street with a 10.7 m building 30 m east of it, and open ground 30 m north-west. */
const at = (x: number, y: number, up: number) => ({ x, y, z: heightAt(x, y) + up })
const EARS = at(-916.6, 1706.8, 1.6),
  BEHIND = at(-886.6, 1706.8, 0.8),
  OPEN = at(-937.8, 1728, 0.8)

test("a known source is re-measured 150 ms on and eases to the new measure over the next 150 ms; a new or forgotten one is measured at once", () => {
  const occluder = makeOccluder()
  assert.deepEqual(occluder.between("car:1", EARS, OPEN, 0), CLEAR)
  // The car drove behind the building: the cache still says clear until it is refreshed.
  assert.deepEqual(occluder.between("car:1", EARS, BEHIND, 0.05), CLEAR)
  occluder.refresh(0.1)
  assert.deepEqual(occluder.between("car:1", EARS, BEHIND, 0.1), CLEAR)
  occluder.refresh(0.2)
  const behind = occluder.between("car:2", EARS, BEHIND, 0.2)
  assert.ok(behind.loss > 10, "the roof takes over 10 dB")
  assert.deepEqual(occluder.between("car:1", EARS, BEHIND, 0.2), CLEAR, "the ease starts")
  const half = occluder.between("car:1", EARS, BEHIND, 0.275)
  assert.ok(
    Math.abs(half.loss - behind.loss / 2) < 1e-9 &&
      Math.abs(half.cutoff - Math.sqrt(CLEAR.cutoff * behind.cutoff)) < 1e-6,
    "halfway in dB and in octaves",
  )
  assert.deepEqual(occluder.between("car:1", EARS, BEHIND, 0.4), behind, "and there")
  occluder.refresh(2.5)
  assert.deepEqual(
    occluder.between("car:2", EARS, OPEN, 2.5),
    CLEAR,
    "forgotten after 2 s unasked, so measured afresh",
  )
})
