import assert from "node:assert/strict"
import { test } from "node:test"
import { serialize } from "node:v8"

import { collect } from "../collect.ts"
import { readValue } from "../read-value.ts"

test("readValue gives what was serialized: lists of numbers, of lists and of anything else, gaps and typed arrays as they were", () => {
  const gappy: Array<number> = [0.5, 1.5]
  gappy.length = 4
  const value = {
    numbers: [0.5, 1, -0, Number.NaN, Infinity],
    rings: [[1.5, 2], [], [[3.5]]],
    mixed: [1, "a", null, undefined, { x: 0.5, pts: [7.25] }],
    gappy,
    typed: Float64Array.of(0.5, 1),
    none: null,
  }
  assert.deepEqual(readValue(serialize(value)), value)
  assert.equal(readValue(serialize(0.5)), 0.5)
})

// Regression: every list of a cut's vectors came back with a box a number, which each full collection marked.
test("readValue holds the numbers of a list of lines at 8 bytes each, where deserialize takes 24", () => {
  const n = 1000,
    bytes = serialize(
      Array.from({ length: n }, (_, line) => ({
        pts: Array.from({ length: n }, (_, k) => n * line + k + 0.5),
      })),
    )
  const heap = () => {
    collect()
    return process.memoryUsage().heapUsed
  }
  const before = heap(),
    lines = readValue(bytes) as ReadonlyArray<{ readonly pts: ReadonlyArray<number> }>,
    each = (heap() - before) / (n * n)
  assert.equal(lines[n - 1]!.pts[n - 1], n * n - 0.5)
  assert.ok(each < 9, `${each.toFixed(1)} bytes a number`)
})
