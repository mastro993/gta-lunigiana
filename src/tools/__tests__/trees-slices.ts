// Lunigiana's trees check (tree-checks.ts) in slices: trees-slice-1.map-test.ts to
// trees-slice-N.map-test.ts, each `treesSlice(import.meta.url)`, so no file runs longer than a shard
// can spare. The slices together check every tile once, tile n in slice n mod TREES_SLICES, to the
// same inputs; trees-slices.test.ts checks that the files are exactly 1 to TREES_SLICES.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../map-file.ts"
import { sliceOf } from "./slices.ts"
import { assertTrees } from "./tree-checks.ts"

/** How many slice files there are. */
export const TREES_SLICES = 4

/** Registers the test of the slice a file named `trees-slice-K.map-test.ts` is (K from 1). */
export const treesSlice = (file: string): void => {
  const index = sliceOf(file, "trees", TREES_SLICES)
  test(`trees: Lunigiana's stand where the canopy lets their kind, clear of every feature, and every treetop in the play area has its tree: slice ${index + 1} of ${TREES_SLICES}`, () => {
    const { treetops } = assertTrees(
      "Lunigiana",
      wholeMap(),
      (tile) => tile % TREES_SLICES === index,
      1_000_000,
    )
    assert.ok(treetops > 0, "no treetop checked")
  })
}
