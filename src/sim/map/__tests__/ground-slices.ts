// Lunigiana's ground check (ground-checks.ts) in slices: ground-slice-1.map-test.ts to
// ground-slice-N.map-test.ts, each `groundSlice(import.meta.url)`, so no file runs longer than a
// shard can spare. The slices together compare every point the whole check does, to the same inputs
// (`inSlice` gives each block of points to one); ground-slices.test.ts checks that the files are
// exactly 1 to GROUND_SLICES.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { assertGroundAsBefore, BLOCK, inSlice } from "./ground-checks.ts"

/** How many slice files there are. */
export const GROUND_SLICES = 16

/** The seed of Lunigiana's check. */
const SEED = 63

/** Registers the test of the slice a file named `ground-slice-K.map-test.ts` is (K from 1). */
export const groundSlice = (file: string): void => {
  const k = Number(/ground-slice-(\d+)\.map-test\.ts$/.exec(file)?.[1])
  assert.ok(k >= 1 && k <= GROUND_SLICES, `${file} is no slice of ${GROUND_SLICES}`)
  test(`the ground, the surface and the water read from the tiles answer as the whole map's broad phases did, to the bit, across the seams too: slice ${k} of ${GROUND_SLICES}`, () => {
    const { checked, points } = assertGroundAsBefore(wholeMap(), SEED, {
      index: k - 1,
      of: GROUND_SLICES,
    })
    assert.ok(points > 100_000, `${points} points`)
    let own = 0
    for (let b = 0; b * BLOCK < points; b++)
      if (inSlice(b * BLOCK, k - 1, GROUND_SLICES)) own += Math.min(BLOCK, points - b * BLOCK)
    assert.equal(checked, own, `slice ${k} compares its blocks of the ${points} points`)
  })
}
