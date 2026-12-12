import assert from "node:assert/strict"
import { test } from "node:test"

import { LANE_CLASS_SPECS, LANE_CLASSES, VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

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
