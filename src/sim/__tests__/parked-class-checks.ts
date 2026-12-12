// Check 7's rest half (issue #170), which parked-class.test.ts (the spots by Monzone) and
// parked-class.map-test.ts (every spot of the map) share: a spot's level bit is its lane class's,
// which the build works out on the class model alone, and every model of the class parks by it
// (`carOn`, `parkedOn` in population/parked.ts), which throws where nothing stands level. Rests are
// worked out where a car parks (ADR 0009), so each model stands on its own rig: the class's model
// stands upright wherever its bit says so, and another model of the class does too where a car parks
// (a Panda stands level) or, on the few spots where its own wheels tilt it past the limit
// (`standing`), a Panda parks in its place.
import assert from "node:assert/strict"

import { byTile, type ParkedSpot } from "../map/index.ts"
import { standsLevel } from "../map/parked-spots.ts"
import { restOn } from "../parking.ts"
import { standing } from "../population/parked.ts"
import { LANE_CLASS_SPECS, VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

/** At most this share of the spots a model's class's bit marks have a Panda park in its place (under 1% over Lunigiana's). */
const IN_ITS_PLACE = 0.02

/** Asserts every model, or a Panda in its place, parks upright on each of `spots` where its lane class's bit says it does, visiting them tile by tile; returns how many it checked. */
export const assertParksByClass = (spots: ReadonlyArray<ParkedSpot>): number => {
  const marked: Record<string, number> = {},
    inItsPlace: Record<string, number> = {}
  for (const k of byTile(spots.length, (k) => spots[k]!))
    for (const model of VEHICLE_MODELS) {
      const spot = spots[k]!,
        cls = VEHICLES[model].laneClass
      if (!standsLevel(spot, cls)) continue
      if (model === LANE_CLASS_SPECS[cls].model) {
        assert.notEqual(restOn(model, spot), undefined, `${model} on ${JSON.stringify(spot)}`)
        marked[model] = (marked[model] ?? 0) + 1
        continue
      }
      // `carOn` parks a car only where a Panda stands level.
      if (!standsLevel(spot, "panda")) continue
      const stands = standing(model, spot)
      assert.notEqual(stands, undefined, `${model} on ${JSON.stringify(spot)}`)
      marked[model] = (marked[model] ?? 0) + 1
      if (stands![0] !== model) inItsPlace[model] = (inItsPlace[model] ?? 0) + 1
    }
  for (const model of Object.keys(inItsPlace))
    assert.ok(
      inItsPlace[model]! <= IN_ITS_PLACE * marked[model]!,
      `a Panda parks in the ${model}'s place on ${inItsPlace[model]} of ${marked[model]} spots`,
    )
  return Object.values(marked).reduce((sum, n) => sum + n, 0)
}
