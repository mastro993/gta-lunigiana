import assert from "node:assert/strict"
import { test } from "node:test"

import { finished } from "../format/sections.ts"
import { derivedInSteps } from "../stepped.ts"

/** A memo of a value made in three steps, and the steps run so far. */
const inThree = () => {
  const ran: Array<number> = []
  const memo = derivedInSteps(function* (key: { readonly name: string }) {
    for (const n of [1, 2]) {
      ran.push(n)
      yield
    }
    ran.push(3)
    return { of: key.name }
  })
  return { memo, ran }
}

test("derivedInSteps: a lookup between two steps runs only those left, at once, and the steps then have nothing to do", () => {
  const { memo, ran } = inThree(),
    key = { name: "a" },
    steps = memo.steps(key)
  steps.next()
  assert.deepEqual(ran, [1])
  assert.equal(memo.made(key), undefined, "half made, it is not there yet")
  const value = memo.of(key)
  assert.deepEqual(value, { of: "a" })
  assert.deepEqual(ran, [1, 2, 3])
  assert.equal(steps.next().done, true)
  assert.equal(memo.of(key), value)
  assert.equal(memo.made(key), value)
  assert.deepEqual(ran, [1, 2, 3], "made once")
})

test("derivedInSteps: two hosts stepping one key share its work", () => {
  const { memo, ran } = inThree(),
    key = { name: "a" },
    [one, other] = [memo.steps(key), memo.steps(key)]
  one.next()
  other.next()
  finished(one)
  finished(other)
  assert.deepEqual(ran, [1, 2, 3])
})

test("derivedInSteps: a step that throws throws again at the next lookup, never giving a value half made", () => {
  const memo = derivedInSteps(function* (key: { readonly name: string }): Generator<void, number> {
    yield
    throw new RangeError(key.name)
  })
  const key = { name: "no tile" }
  assert.throws(() => memo.of(key), RangeError)
  assert.throws(() => memo.of(key), RangeError)
  assert.equal(memo.made(key), undefined)
})
