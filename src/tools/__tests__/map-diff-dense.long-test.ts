import assert from "node:assert/strict"
import { test } from "node:test"

import { idLines, orderedLines } from "../map-diff-dense.ts"

// A JS Map or Set holds at most 2^24 entries, and the Cisa-sized Lunigiana map holds 18,207,636
// trees, each on a spot of its own: a diff that keeps one entry per tree throws "Map maximum size
// exceeded". These run the diff of two such lists, so they take seconds: the logic they prove
// (counts, boxes, the order, the ids) is tested small in map-diff.test.ts.
const TREES = 2 ** 24 + 2000
const ROW = 4096

/** Tree `k`'s spot: whole metres, a row of `ROW` columns and one spot each. */
const spot = (k: number): [number, number] => [(k % ROW) - ROW / 2, Math.floor(k / ROW) - 2048]

/** `TREES` trees as (x, y, z) triples (Int16: the test holds several copies) and ids 0, 1, 2, ... */
const planted = () => {
  const trees = new Int16Array(3 * TREES),
    treeIds = new Int32Array(TREES)
  for (let k = 0; k < TREES; k++) {
    trees.set([...spot(k), k % 7], 3 * k)
    treeIds[k] = k
  }
  return { trees, treeIds }
}

/** The box of spots, as the report prints it. */
const box = (...ks: Array<number>): string => {
  const xs = ks.map((k) => spot(k)[0]),
    ys = ks.map((k) => spot(k)[1])
  return `in x ${Math.min(...xs)}..${Math.max(...xs)}, y ${Math.min(...ys)}..${Math.max(...ys)}`
}

test("two lists of more trees than a JS Map holds diff: adds, removals, reorders and ids on a shared spot", () => {
  const a = planted(),
    b = planted()
  // trees 100 and the 100th from the last swap places (their ids stay with the places, and no head
  // or tail of the lists is common), tree 300 gives way to one on a spot a does not plant, and tree
  // 16,000,000 takes another id
  const [p, q] = [100, TREES - 100]
  b.trees.set(a.trees.subarray(3 * q, 3 * q + 3), 3 * p)
  b.trees.set(a.trees.subarray(3 * p, 3 * p + 3), 3 * q)
  b.trees.set([5000, -3000, 1], 3 * 300)
  b.treeIds[16_000_000] = -1

  assert.deepEqual(orderedLines("", "trees", a.trees, b.trees, 3, 2), [
    `1 added, 1 removed, in x -1748..5000, y -3000..-2048`,
    `order: 2 of ${TREES - 1} shared trees moved, ${box(p, q)}`,
  ])
  assert.deepEqual(idLines(a, b), [
    `ids: 3 of ${TREES - 1} trees on a spot both maps plant renumbered, ${box(p, q, 16_000_000)}`,
  ])
  assert.deepEqual(spot(300), [-1748, -2048])
})

test("two equal lists of that many trees have no difference", () => {
  const a = planted()
  assert.deepEqual(orderedLines("", "trees", a.trees, a.trees.slice(), 3, 2), [])
  assert.deepEqual(idLines(a, { trees: a.trees.slice(), treeIds: a.treeIds.slice() }), [])
})
