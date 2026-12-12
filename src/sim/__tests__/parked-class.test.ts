import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { MAP } from "../map/index.ts"
import { assertParksByClass } from "./parked-class-checks.ts"

/** Monzone, and the spots within this of it (m): the sample `bake.test.ts` bakes again. */
const MONZONE = { x: -493.8, y: 436.9 },
  REACH = 1000

test("every model stands upright on the spots by Monzone where its lane class's level bit says it does", () => {
  const spots = MAP.spawns.parked.filter(
    (s) => Ops.hypot(s.x - MONZONE.x, s.y - MONZONE.y) <= REACH,
  )
  assert.ok(spots.length > 10, `${spots.length} parked spots`)
  assertParksByClass(spots)
})
