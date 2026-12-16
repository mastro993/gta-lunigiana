import assert from "node:assert/strict"
import { test } from "node:test"

import { standsLevel } from "../map/parked-spots.ts"
import {
  LANE_CLASS_SPECS,
  LANE_CLASSES,
  PARKABLE_CLASSES,
  parks,
  VEHICLE_MODELS,
  VEHICLES,
} from "../vehicles.ts"

test("check 7: no model is longer or wider than the class model whose footprint its lane class's lanes and level bits were fitted to", () => {
  for (const model of VEHICLE_MODELS) {
    const own = VEHICLES[model],
      fitted = VEHICLES[LANE_CLASS_SPECS[own.laneClass].model]
    assert.ok(own.length <= fitted.length, `${model}: ${own.length} m long in ${own.laneClass}`)
    assert.ok(own.width <= fitted.width, `${model}: ${own.width} m wide in ${own.laneClass}`)
  }
})

test("each lane class's model reads that class's lanes", () => {
  for (const cls of LANE_CLASSES) assert.equal(VEHICLES[LANE_CLASS_SPECS[cls].model].laneClass, cls)
})

test("the tractor's and the bus's classes never park: no parked spot holds their level bits, nor stands them level", () => {
  assert.deepEqual(
    LANE_CLASSES.filter((cls) => !parks(cls)),
    ["tractor", "bus"],
  )
  for (const cls of ["tractor", "bus"] as const) {
    assert.ok(!PARKABLE_CLASSES.includes(cls as never))
    assert.ok(!standsLevel({ level: 0xff }, cls))
  }
})
