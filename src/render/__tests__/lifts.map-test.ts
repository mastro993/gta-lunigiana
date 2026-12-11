import assert from "node:assert/strict"
import { test } from "node:test"

import { LIFT_SHAPES, MAP } from "../../sim/map/index.ts"
import { tileFromDisk } from "../../sim/map/source.ts"
import { isResident, provideTile, tilesOver } from "../../sim/map/tiles.ts"
import { liftPieces, ropeClearance } from "../lifts.ts"

/** The least height (m) a rope may hang over the ground: a person's, 1.8 m, and a little more, so nobody walking under it is hit. */
const CLEAR = 2

// Map check (pnpm test:map) of issue #26's acceptance "the lifts are drawn": no rope of any lift of
// the map dips under the ground between two masts (a crest between them would clip it), and none
// hangs lower than a walker's head. On the build of 2026-12-10 (Lunigiana ac0181ac3349ed51) the
// Zum Zeri lifts' ropes hang 3.26 m (chair lift Fabei 49049396) and 2.75 m (platter Cippo 15
// 49049395) over the ground at the least, every metre of each span sampled.
test("every lift's ropes clear the ground between their masts", () => {
  const roped = (MAP.lifts ?? []).filter((l) => LIFT_SHAPES[l.kind] !== "carpet")
  assert.ok(roped.length > 0, "the map has lifts with ropes")
  for (const lift of roped) {
    const xs = lift.pts.filter((_, k) => k % 2 === 0),
      ys = lift.pts.filter((_, k) => k % 2 === 1)
    for (const key of tilesOver(
      Math.min(...xs) - 50,
      Math.min(...ys) - 50,
      Math.max(...xs) + 50,
      Math.max(...ys) + 50,
    ))
      if (!isResident(key)) provideTile(tileFromDisk(key))
    const clearance = ropeClearance(lift)
    assert.ok(
      clearance >= CLEAR,
      `${lift.kind} ${lift.id}: ${clearance.toFixed(2)} m over the ground`,
    )
  }
})

test("the map's lifts are one piece each: Zum Zeri's platter, chair lift and magic carpet", () => {
  assert.deepEqual(
    (MAP.lifts ?? []).map((l) => [l.id, l.kind]),
    [
      [49049395, "platter"],
      [49049396, "chair_lift"],
      [325060822, "magic_carpet"],
    ],
  )
  assert.equal(liftPieces().length, 3)
})
