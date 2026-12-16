import assert from "node:assert/strict"
import { test } from "node:test"

import { collect } from "../collect.ts"

test("collect hands the pages of a heap it emptied back to the system, not only the objects", () => {
  const rss = () => process.memoryUsage.rss()
  const before = rss()
  let held: Array<{ x: number; y: [number, number] }> | undefined = []
  for (let i = 0; i < 4_000_000; i++) held.push({ x: i, y: [i, i + 1] })
  const full = rss()
  assert.ok(full - before > 200e6, `the test's heap grew by ${(full - before) / 1e6} MB`)
  held = undefined
  collect()
  // Most of what the heap grew by is no longer resident (an ordinary full collection left it all).
  assert.ok(full - rss() > 0.5 * (full - before), `${(rss() - before) / 1e6} MB still resident`)
})
