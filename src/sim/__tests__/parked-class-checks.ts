// Check 7's rest half (issue #170), which parked-class.test.ts (the spots by Monzone) and
// parked-class.map-test.ts (every spot of the map) share: a spot's level bit is its lane class's,
// which the build works out on the class model alone, and every model of the class parks by it
// (`carOn`, `parkedOn` in population/parked.ts), which throws where the model's own rest tilts past
// the limit. Rests are worked out where a car parks (ADR 0009), so each model stands on its own rig;
// what must hold is that it stands upright wherever its class's bit says so.
import assert from "node:assert/strict"

import { byTile, type ParkedSpot } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { restOn } from "../parking.ts"
import { VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

/** Asserts every model stands upright on each of `spots` where its lane class's bit says it does, visiting them tile by tile; returns how many it checked. */
export const assertParksByClass = (spots: ReadonlyArray<ParkedSpot>): number => {
  let checked = 0
  for (const k of byTile(spots.length, (k) => spots[k]!))
    for (const model of VEHICLE_MODELS) {
      const spot = spots[k]!
      if (!standsLevel(spot, VEHICLES[model].laneClass)) continue
      assert.notEqual(restOn(model, spot), undefined, `${model} on ${JSON.stringify(spot)}`)
      checked++
    }
  return checked
}
