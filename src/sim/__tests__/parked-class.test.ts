import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { MAP } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { restOn } from "../parking.ts"
import { standing } from "../population/parked.ts"
import { assertParksByClass } from "./parked-class-checks.ts"

/** Monzone, and the spots within this of it (m): the sample `bake.test.ts` bakes again. */
const MONZONE = { x: -493.8, y: 436.9 },
  REACH = 1000

test("every model, or a Panda in its place, parks upright on the spots by Monzone where its lane class's level bit says it does", () => {
  const spots = MAP.spawns.parked.filter(
    (s) => Ops.hypot(s.x - MONZONE.x, s.y - MONZONE.y) <= REACH,
  )
  assert.ok(spots.length > 10, `${spots.length} parked spots`)
  assertParksByClass(spots)
})

test("a 500 drawn for a spot on a bank's edge where its own wheels tilt it past the limit and a Panda's do not parks as a Panda", () => {
  const spots = MAP.spawns.parked.filter(
    (s) => Ops.hypot(s.x - MONZONE.x, s.y - MONZONE.y) <= REACH,
  )
  const bank = spots.find((s) => standsLevel(s, "panda") && restOn("cinquecento", s) === undefined)
  assert.ok(bank !== undefined, "a spot by Monzone where the 500 tilts and the Panda stands level")
  assert.deepEqual(standing("cinquecento", bank), ["panda", restOn("panda", bank)])
})
