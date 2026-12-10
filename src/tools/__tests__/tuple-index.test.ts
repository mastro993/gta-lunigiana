import assert from "node:assert/strict"
import { test } from "node:test"

import { flatDiff, outOfOrder } from "../diff-lists.ts"
import { tupleIndex } from "../tuple-index.ts"

/** A repeatable stream of integers below `n`. */
const rng = (seed: number) => {
  let s = seed
  return (n: number) => {
    s = (Math.imul(s, 1_664_525) + 1_013_904_223) >>> 0
    return Math.floor((s / 2 ** 32) * n)
  }
}

const tuples = (flat: ArrayLike<number>, stride: number, ks: ArrayLike<number>) =>
  Array.from(ks, (k) => Array.from({ length: stride }, (_, c) => flat[k * stride + c]).join(","))

test("the index groups tuples by their first numbers, the highest first and the others down its chain, -0 as 0", () => {
  // (1, 7) (2, 8) (1, 9) (-0, 1) (1, 7)
  const flat = [1, 7, 2, 8, 1, 9, -0, 1, 1, 7]
  const full = tupleIndex(flat, 2, 2, 0, 5)
  assert.equal(full.latest([1, 7], 0, 2), 4)
  assert.equal(full.before[4], 0)
  assert.equal(full.before[0], -1)
  assert.equal(full.latest([0, 1], 0, 2), 3)
  assert.equal(full.latest([3, 3], 0, 2), -1)
  const byX = tupleIndex(flat, 2, 1, 2, 5)
  assert.equal(byX.latest([1, 0], 0, 2), 4)
  assert.equal(byX.before[4], 2)
  assert.equal(byX.latest([2, 0], 0, 2), -1)
  assert.equal(tupleIndex(flat, 2, 2, 3, 3).latest([1, 7], 0, 2), -1)
})

test("many tuples that collide still group right: the diff of shuffled lists with copies added and removed", () => {
  const next = rng(7)
  // 6000 tuples out of at most 30 distinct ones, so most have copies
  const a = Array.from({ length: 6000 }, () => next(15)).flatMap((x, k) => [x, k % 7 === 0 ? 0 : 1])
  const b = a.slice()
  for (let n = 0; n < 400; n++) {
    const i = next(3000),
      j = next(3000)
    for (let c = 0; c < 2; c++) [b[2 * i + c], b[2 * j + c]] = [b[2 * j + c]!, b[2 * i + c]!]
  }
  b.splice(2 * 100, 2 * 40)
  b.push(...Array.from({ length: 60 }, (_, k) => 90 + (k % 5)).flatMap((x) => [x, 2]))
  const count = (flat: Array<number>) => {
    const m = new Map<string, number>()
    for (const t of tuples(
      flat,
      2,
      flat
        .map((_, k) => k)
        .filter((k) => k % 2 === 0)
        .map((k) => k / 2),
    ))
      m.set(t, (m.get(t) ?? 0) + 1)
    return m
  }
  const ca = count(a),
    cb = count(b)
  const want = (from: Map<string, number>, other: Map<string, number>) =>
    [...from].reduce((n, [t, c]) => n + Math.max(0, c - (other.get(t) ?? 0)), 0)
  const bag = flatDiff(a, b, 2)
  assert.equal(bag.removed.length, want(ca, cb))
  assert.equal(bag.added.length, want(cb, ca))
  // every removed tuple was in a, every added one in b, and each list is ascending
  assert.deepEqual(
    [...bag.removed],
    [...bag.removed].toSorted((p, q) => p - q),
  )
  assert.ok(tuples(a, 2, bag.removed).every((t) => (ca.get(t) ?? 0) > (cb.get(t) ?? 0)))
  assert.ok(tuples(b, 2, bag.added).every((t) => (cb.get(t) ?? 0) > (ca.get(t) ?? 0)))
  // the kept tuples stand at equal tuples of b, each place once, in groups with no copy added or removed
  assert.deepEqual(tuples(a, 2, bag.kept), tuples(b, 2, bag.at))
  assert.equal(new Set(bag.at).size, bag.at.length)
  assert.ok(tuples(a, 2, bag.kept).every((t) => ca.get(t) === cb.get(t)))
  assert.ok(outOfOrder(bag).length > 0)
})
