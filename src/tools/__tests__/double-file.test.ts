import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { doubleFile, heldFile } from "../double-file.ts"

test("runs written at indexes read back as written, the gaps and the nodes past the end as 0", () => {
  const file = doubleFile("test")
  try {
    file.write(10, Float64Array.of(1.5, -2.25, Number.NaN))
    file.write(100, Float64Array.of(7))
    const into = new Float64Array(5).fill(9)
    file.read(9, into)
    assert.ok(
      Object.is(into[0], 0) && into[1] === 1.5 && into[2] === -2.25 && Number.isNaN(into[3]),
    )
    assert.equal(into[4], 0)
    file.read(99, into.subarray(0, 3))
    assert.deepEqual([...into.subarray(0, 3)], [0, 7, 0])
    file.read(5000, into)
    assert.deepEqual([...into], [0, 0, 0, 0, 0])
    const whole = file.whole(200)
    assert.equal(whole.length, 200)
    assert.deepEqual([...whole.subarray(10, 12)], [1.5, -2.25])
    assert.equal(whole[100], 7)
    assert.equal(whole[199], 0)
    assert.equal(file.whole(50).length, 50)
  } finally {
    file.close()
  }
})

test("a whole read gives every run written, over pages never written, and a run that ends the file inside a page", () => {
  const file = doubleFile("test")
  try {
    const length = 3_000_000 + 1000,
      runs = [5, 50_000, 2_000_001, length - 100].map((at, k) => ({
        at,
        values: Float64Array.from({ length: k === 1 ? 5_000 : 100 }, (_, i) => at + i + 0.25),
      }))
    for (const { at, values } of runs) file.write(at, values)
    const whole = file.whole(length)
    const want = new Float64Array(length)
    for (const { at, values } of runs) want.set(values, at)
    assert.deepEqual(whole, want)
  } finally {
    file.close()
  }
})

test("the file has no name once it is open, so a build killed by a signal leaves no gigabyte behind", () => {
  const path = join(tmpdir(), `gta-lunigiana-test-${process.pid}.f64`)
  const file = doubleFile("test")
  try {
    file.write(0, Float64Array.of(1))
    assert.ok(!existsSync(path))
    const into = new Float64Array(1)
    file.read(0, into)
    assert.equal(into[0], 1)
  } finally {
    file.close()
  }
})

test("another holder of the descriptor reads the file, and what it writes is read once its runs are marked", () => {
  const file = doubleFile("test")
  try {
    file.write(5, Float64Array.of(1))
    const other = heldFile(file.fd, new Uint8Array(1))
    other.write(3_000_000, Float64Array.of(2))
    assert.equal(file.whole(3_000_001)[3_000_000], 0, "not known to be written")
    file.mark(other.written())
    const whole = file.whole(3_000_001)
    assert.deepEqual([whole[5], whole[3_000_000]], [1, 2])
    assert.equal(heldFile(file.fd, file.written()).whole(6)[5], 1)
  } finally {
    file.close()
  }
})

test("a second close does nothing", () => {
  const file = doubleFile("test")
  file.close()
  assert.doesNotThrow(() => file.close())
})
