import assert from "node:assert/strict"
import { test } from "node:test"

import { FloatList } from "../float-list.ts"

test("a list keeps its numbers in order across chunk boundaries and gives them at exactly their length", () => {
  const list = new FloatList(),
    want: Array<number> = []
  for (let k = 0; k < 600_000; k += 4) {
    list.push(k, k + 0.5, -k, Number.NaN)
    want.push(k, k + 0.5, -k, Number.NaN)
  }
  assert.equal(list.length, want.length)
  const out = list.toFloat64Array()
  assert.equal(out.length, want.length)
  assert.ok(out.every((v, k) => Object.is(v, want[k])))
})

test("an empty list gives an empty array, and a list that gave its numbers is empty again", () => {
  const list = new FloatList()
  assert.equal(list.length, 0)
  assert.equal(list.toFloat64Array().length, 0)
  list.push(1, 2)
  assert.deepEqual([...list.toFloat64Array()], [1, 2])
  assert.equal(list.length, 0)
  list.push(3)
  assert.deepEqual([...list.toFloat64Array()], [3])
})
