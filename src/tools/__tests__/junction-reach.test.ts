import assert from "node:assert/strict"
import { test } from "node:test"

import type { Linear } from "../chains.ts"
import type { V } from "../geometry.ts"
import { junctionReach } from "../junction-reach.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
/** A residential road's steepest grade (1.5 x 15 %). */
const GRADE = 0.225
// Along y 0: a 12 m link from junction A (set at 100 m) to B, the junction a fit is about to set;
// past B a road to C, 12 m in two pieces joined at J; a third road leaves J north.
const ab: Linear = { pts: [v(0, 0, "A"), v(12, 0, "B")] }
const bj: Linear = { pts: [v(12, 0, "B"), v(18, 0, "J")] }
const jc: Linear = { pts: [v(18, 0, "J"), v(24, 0, "C")] }
const north: Linear = { pts: [v(18, 0, "J"), v(18, 50, "N")] }
const graded = (pieces: ReadonlyArray<Linear>) => pieces.map((piece) => ({ piece, grade: GRADE }))
const set = (z: Record<string, number>) => (id: string) => z[id]
const all = () => true
/** Whether cone `got` is [lo, hi] to a nanometre. */
const near = (got: readonly [number, number] | undefined, lo: number, hi: number) =>
  got !== undefined && Math.abs(got[0] - lo) < 1e-9 && Math.abs(got[1] - hi) < 1e-9

test("junctionReach keeps a junction within its links' steepest grade of the junctions they lead to", () => {
  const flat = junctionReach(graded([ab, bj, jc]), () => 100)
  // The 12 m link to A: 2.7 m either way; the 12 m on to C through the joint J, where no other road
  // meets them: 2.7 m of C.
  assert.ok(near(flat("B", set({ A: 100 }), all), 97.3, 102.7))
  assert.ok(near(flat("B", set({ C: 90 }), all), 87.3, 92.7))
  // Cones that miss each other (A at 100, C at 90): the span between them.
  assert.ok(near(flat("B", set({ A: 100, C: 90 }), all), 92.7, 97.3))
  // A link already fitted, or the chain being fitted, bounds nothing.
  assert.equal(
    flat("B", set({ A: 100 }), (l) => l !== ab),
    undefined,
  )
  // Ground climbing 30 % from A to B, steeper than the link's grade: the ground's own climb.
  const steep = junctionReach(graded([ab]), (x) => 100 + 0.3 * x)
  assert.ok(near(steep("B", set({ A: 100 }), all), 96.4, 103.6))
})

// Regression (issue #244): the knot at (−22214, −911), its two sides set 5.8 m apart over two links
// of 18.5 m that meet at a third road's end, left the 16 m secondary 1571048638 climbing 21.1%.
test("junctionReach reaches on past a knot's junctions not yet set, along every road of them, for 30 m", () => {
  // J, where a third road goes on north to N, is not set: B keeps within reach of C past it, 12 m
  // on, and of a junction on that road.
  const near12 = junctionReach(graded([ab, bj, jc, north]), () => 100)
  const past = (l: Linear) => l !== ab
  assert.ok(near(near12("B", set({ C: 90 }), past), 87.3, 92.7))
  assert.ok(near(near12("B", set({ N: 90 }), past), 77.4, 102.6))
  // The way through J with the least climb counts, whichever is walked first: a steeper link beside
  // the 6 m one changes nothing.
  const steeper = { piece: { pts: [v(12, 0, "B"), v(18, 0, "J")] }, grade: 1 }
  for (const links of [
    [...graded([bj, jc, north]), steeper],
    [steeper, ...graded([bj, jc, north])],
  ])
    assert.ok(near(junctionReach(links, () => 100)("B", set({ C: 90 }), all), 87.3, 92.7))
  // Past 30 m the ways no longer branch: C 12 m past a junction 36 m off bounds nothing.
  const long: Linear = { pts: [v(-18, 0, "B"), v(18, 0, "J")] }
  assert.equal(
    junctionReach(graded([long, jc, north]), () => 100)("B", set({ C: 90 }), all),
    undefined,
  )
})

// Regression: the junction 3.4 m from the Pontremolese's bridge 617064928 over the primary
// 1295717964 by Vezzano Ligure, set by the primary fitted before it at 22.0 m, held the road 2.27 m
// under the deck where its clearance asked 5.5 m.
test("junctionReach keeps a junction within reach of the levels a link not yet fitted keeps on the way", () => {
  // A rail bridge over the link from B to A asks it 94 m at most 4 m from B: B at 94.9 m at most;
  // with A set at 100 m, the span between their cones; the link fitted, nothing.
  const under = [{ piece: ab, grade: GRADE, limits: () => [{ s: 8, z: 94, kind: "max" as const }] }]
  const reach = junctionReach(under, () => 100)
  assert.deepEqual(
    reach("B", set({}), all)?.map((z) => z.toFixed(2)),
    ["-Infinity", "94.90"],
  )
  assert.ok(near(reach("B", set({ A: 100 }), all), 94.9, 97.3))
  assert.equal(
    reach("B", set({}), (l) => l !== ab),
    undefined,
  )
  // A level it keeps over: B at 103.1 m at least.
  const over = [{ piece: ab, grade: GRADE, limits: () => [{ s: 8, z: 104, kind: "min" as const }] }]
  assert.deepEqual(
    junctionReach(over, () => 100)("B", set({}), all)?.map((z) => z.toFixed(2)),
    ["103.10", "Infinity"],
  )
})
