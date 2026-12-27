import assert from "node:assert/strict"
import { test } from "node:test"

import { oldBuildings } from "../building-age.ts"
import type { Claim } from "../building-evidence.ts"
import { STONE_CORES } from "../stone-cores.ts"

const [CX, CY, R] = STONE_CORES[0]!
/** A 6 m house `x` m east of the first stone core's rim (negative: inside it). */
const house = (x: number, claim: Claim = "home") => {
  const [x0, y0] = [CX + R + x, CY]
  return {
    evidence: { claims: [claim] } as const,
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
