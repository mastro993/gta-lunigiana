import assert from "node:assert/strict"
import { readdirSync, readFileSync } from "node:fs"
import { test } from "node:test"

import { BLOCK, inSlice } from "./ground-checks.ts"
import { GROUND_SLICES } from "./ground-slices.ts"

test("every point of the ground check is one slice's: each block of points goes to exactly one slice", () => {
  for (const slices of [1, 3, GROUND_SLICES])
    for (let n = 0; n < 5 * slices * BLOCK; n += 7) {
      const owners = Array.from({ length: slices }, (_, index) => index).filter((index) =>
        inSlice(n, index, slices),
      )
      assert.equal(owners.length, 1, `point ${n} of ${slices} slices`)
    }
})

test("Lunigiana's ground check has one file for each slice, 1 to GROUND_SLICES, each registering its own", () => {
  const dir = import.meta.dirname
  const files = readdirSync(dir).filter((f) => /^ground-slice-.*\.map-test\.ts$/.test(f))
  assert.deepEqual(
    files.toSorted(),
    Array.from({ length: GROUND_SLICES }, (_, k) => `ground-slice-${k + 1}.map-test.ts`).toSorted(),
  )
  for (const f of files)
    assert.match(readFileSync(`${dir}/${f}`, "utf8"), /^groundSlice\(import\.meta\.url\)$/m, f)
})
