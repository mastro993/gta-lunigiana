// Check 7's rest half (issue #170): a spot's level bit is its lane class's, which the build works
// out on the class model alone, and every model of the class parks by it (`carOn`, `parkedOn` in
// population/parked.ts), which throws where the model's own rest tilts past the limit. Rests are
// worked out where a car parks (ADR 0009), so each model stands on its own rig; what must hold is
// that it stands upright wherever its class's bit says so.
import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { byTile, MAP } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { restOn } from "../parking.ts"
import { VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

/** Monzone, and the spots within this of it (m): the sample `bake.test.ts` bakes again. */
const MONZONE = { x: -493.8, y: 436.9 },
  REACH = 1000

test("every model stands upright on the spots by Monzone where its lane class's level bit says it does", () => {
  const spots = MAP.spawns.parked.filter(
    (s) => Ops.hypot(s.x - MONZONE.x, s.y - MONZONE.y) <= REACH,
  )
  assert.ok(spots.length > 10, `${spots.length} parked spots`)
  for (const k of byTile(spots.length, (k) => spots[k]!))
    for (const model of VEHICLE_MODELS) {
      const spot = spots[k]!
      if (standsLevel(spot, VEHICLES[model].laneClass))
        assert.notEqual(restOn(model, spot), undefined, `${model} on ${JSON.stringify(spot)}`)
    }
})
