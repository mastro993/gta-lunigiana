import assert from "node:assert/strict"
import { test } from "node:test"

import { DEFAULT_HANDLING } from "../handling.ts"
import { drive, forward } from "../testing.ts"
import { LANE_CLASS_SPECS, VEHICLE_MODELS, VEHICLES } from "../vehicles.ts"

// The map build keeps each lane class off the lanes steeper than this (`fitLanes` in lanes.ts, issue #270).
test("climb: every model starts from rest at full throttle on dry asphalt half a point steeper than its lane class's lanes, and keeps climbing", () => {
  for (const model of VEHICLE_MODELS) {
    const grade = LANE_CLASS_SPECS[VEHICLES[model].laneClass].climb + 0.005
    let slowest = Infinity
    drive(model, 60 * 20, () => ({ throttle: 1, steer: 0, handbrake: false }), {
      ground: (x) => 100 + x * grade,
      handling: DEFAULT_HANDLING,
      // Past what it can climb the truck surges and stops again, so its last 10 s count.
      each: (frame, s) => {
        if (frame >= 600) slowest = Math.min(slowest, forward(s))
      },
    })
    assert.ok(
      slowest > 1,
      `${model} on ${(100 * grade).toFixed(1)}%: ${slowest.toFixed(2)} m/s at its slowest`,
    )
  }
})
