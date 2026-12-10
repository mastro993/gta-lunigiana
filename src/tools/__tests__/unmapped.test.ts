import assert from "node:assert/strict"
import { test } from "node:test"

import { collect, unmapped } from "../unmapped.ts"

test("unmapped gives zeroed arrays of the length asked, over their own memory from a megabyte up", () => {
  for (const length of [1, 1000, 600_000, 2_000_000]) {
    const a = unmapped(Float64Array, length)
    assert.equal(a.length, length)
    assert.ok(a.every((v) => v === 0))
    a[length - 1] = 1.5
    assert.equal(a[length - 1], 1.5)
  }
  // Past a megabyte the memory is a WebAssembly memory's, in whole pages; below it a plain array's.
  assert.equal(unmapped(Int16Array, 2_000_000).buffer.byteLength % 65_536, 0)
  assert.equal(unmapped(Int16Array, 1000).buffer.byteLength, 2000)
})

test("unmapped arrays take fill, set and subarray as any typed array does", () => {
  const a = unmapped(Int8Array, 3_000_000).fill(-1)
  assert.equal(a[2_999_999], -1)
  const b = unmapped(Uint8Array, 3_000_000)
  b.set(Uint8Array.of(7, 8, 9), 5)
  assert.deepEqual(Array.from(b.subarray(4, 9)), [0, 7, 8, 9, 0])
})

test("collect gives an unmapped array's memory back once nothing reaches it, and not before", () => {
  const external = () => process.memoryUsage().external
  collect()
  const before = external()
  let held: Float64Array | undefined = unmapped(Float64Array, 8_000_000).fill(1)
  const during = external()
  assert.ok(during - before >= 60e6, `64 MB held, ${(during - before) / 1e6} MB counted`)
  collect()
  assert.ok(during - external() < 10e6, "the array is still reached: its memory stays")
  assert.equal(held[7_999_999], 1)
  held = undefined
  collect()
  assert.ok(
    during - external() >= 60e6,
    `64 MB let go, ${(during - external()) / 1e6} MB given back`,
  )
})
