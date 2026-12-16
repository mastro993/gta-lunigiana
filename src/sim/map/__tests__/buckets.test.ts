import assert from "node:assert/strict"
import { test } from "node:test"

import { addToBuckets, bucketItems, emptyBuckets } from "../buckets.ts"

// Regression (issue #25): the buckets were keyed bx * 4096 + by, so bucket (bx, by + 4096) took the
// key of (bx + 1, by): at 8 m a bucket 32768 m north and 8 m west of another. The Cisa part's y
// reaches 35 km, and the SS62 at the Passo della Cisa read the roads of a bucket by Sarzana's.
test("buckets 4096 buckets north and one west of each other hold their own items alone", () => {
  for (const size of [8, 16]) {
    const buckets = emptyBuckets<string>(size)
    const south = 4096 * size,
      at = [
        ["pass", -16117, 34427],
        ["sarzana", -16117 + size, 34427 - south],
        ["far north", -16117 - size, 34427 + south],
        ["far south", -16117 + 2 * size, 34427 - 2 * south],
      ] as const
    for (const [name, x, y] of at) addToBuckets(buckets, name, x, y, x, y)
    for (const [name, x, y] of at)
      assert.deepEqual(
        bucketItems(buckets, Math.floor(x / size), Math.floor(y / size)),
        [name],
        `${name} at ${size} m`,
      )
  }
})

test("a box goes into every bucket it reaches, and a bucket lists its items in the order they went in", () => {
  const buckets = emptyBuckets<string>(16)
  addToBuckets(buckets, "wide", 10, 10, 40, 20)
  addToBuckets(buckets, "small", 18, 2, 20, 4)
  assert.deepEqual(bucketItems(buckets, 0, 0), ["wide"])
  assert.deepEqual(bucketItems(buckets, 1, 0), ["wide", "small"])
  assert.deepEqual(bucketItems(buckets, 2, 1), ["wide"])
  assert.deepEqual(bucketItems(buckets, 3, 0), [])
})
