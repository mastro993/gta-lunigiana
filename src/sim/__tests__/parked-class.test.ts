import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { restOn } from "../parking.ts"
import { standing } from "../population/parked.ts"
import { assertParksByClass, byMonzone } from "./parked-class-checks.ts"

/** The parked spots by Monzone. */
const spotsByMonzone = (reach?: number) =>
  byMonzone(reach).map((index) => MAP.spawns.parked[index]!)

test("every model, or a Panda in its place, parks upright on the spots by Monzone where its lane class's level bit says it does", () => {
  const spots = spotsByMonzone()
  assert.ok(spots.length > 10, `${spots.length} parked spots`)
  assertParksByClass(spots)
})

test("a 500 drawn for a spot on a bank's edge where its own wheels tilt it past the limit and a Panda's do not parks as a Panda", () => {
  const spots = spotsByMonzone(4000)
  const bank = spots.find((s) => standsLevel(s, "panda") && restOn("cinquecento", s) === undefined)
  assert.ok(
    bank !== undefined,
    "a spot within 4 km of Monzone where the 500 tilts and the Panda stands level",
  )
  assert.deepEqual(standing("cinquecento", bank), ["panda", restOn("panda", bank)])
})
