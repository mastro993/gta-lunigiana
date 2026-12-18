import assert from "node:assert/strict"
import { test } from "node:test"

import { vehicleTravel, vehicleWorldSpeed } from "../tuning.ts"

test("50 km/h of nominal vehicle speed covers 2x the road distance in 15 game seconds", () => {
  const speed = 50 / 3.6,
    worldSpeed = vehicleWorldSpeed(speed)
  let distance = 0
  for (let frame = 0; frame < 15 * 60; frame++) distance += vehicleTravel(speed / 60)
  assert.ok(Math.abs(distance - worldSpeed * 15) < 1e-9)
  assert.ok(Math.abs(distance - 1250 / 3) < 1e-9, `${distance} m`)
  assert.ok(Math.abs(worldSpeed - 100 / 3.6) < 1e-12)
})
