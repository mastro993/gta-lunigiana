import assert from "node:assert/strict"
import { test } from "node:test"

import { oldBuildings } from "../building-age.ts"
import type { Claim } from "../building-evidence.ts"
import { STONE_CORES } from "../stone-cores.ts"

const [CX, CY, R] = STONE_CORES[0]!
/** A 6 m house `x` m east of the first stone core's rim (negative: inside it). */
const house = (x: number, claim: Claim = "home", old?: boolean) => {
  const [x0, y0] = [CX + R + x, CY]
  return {
    evidence: { claims: [claim], ...(old === undefined ? {} : { old }) } as const,
    outer: [x0, y0, x0 + 6, y0, x0 + 6, y0 + 6, x0, y0 + 6],
  }
}

test("a stone core's homes are old, and past its rim those of a hamlet mostly in it, a tie new; a castle counts, a church does not", () => {
  // Rows of houses 10 m apart, wall to wall: one hamlet each. The centroid decides the core.
  const inside = [house(-34), house(-22), house(-10)],
    outside = [house(4), house(16)]
  assert.deepEqual(oldBuildings([...inside, ...outside]), [true, true, true, true, true])
  assert.deepEqual(oldBuildings([...inside.slice(1), ...outside]), [true, true, false, false])
  const castle = [house(-34, "castle"), ...inside.slice(1), ...outside]
  assert.deepEqual(oldBuildings(castle), [true, true, true, true, true])
  const church = [house(-34, "worship"), ...inside.slice(1), ...outside]
  assert.deepEqual(oldBuildings(church), [false, true, true, false, false])
})

test("a dated footprint's word stands over the stone core's and the hamlet's, and moves no neighbour's age", () => {
  const inside = [house(-34), house(-22, "home", false), house(-10)],
    outside = [house(4), house(16, "home", false), house(500), house(600, "home", true)]
  assert.deepEqual(oldBuildings([...inside, ...outside]), [
    true,
    false, // rebuilt in the core
    true,
    true, // the hamlet's age, by its place alone
    false,
    false,
    true, // an old house off every core
  ])
})

test("a home of a place mostly built before 1946 is old as in a stone core, and its terrace with it, but for a dated footprint's word", () => {
  // Off every core: a row of two in the old place and one past its edge, wall to wall, and a house 500 m on.
  const row = [house(5000), house(5006), house(5012)],
    far = house(5500),
    oldPlace = (x: number) => x < CX + R + 5012
  assert.deepEqual(oldBuildings([...row, far]), [false, false, false, false])
  assert.deepEqual(oldBuildings([...row, far], oldPlace), [true, true, true, false])
  assert.deepEqual(oldBuildings([house(5000, "home", false)], oldPlace), [false])
})
