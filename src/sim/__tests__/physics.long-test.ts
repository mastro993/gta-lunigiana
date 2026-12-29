import assert from "node:assert/strict"
import { test } from "node:test"

import { VEHICLE_MODELS } from "../vehicles.ts"
import { awayFrom } from "./road-edge.ts"

// Regression (issue #298): a vehicle hung on its bumpers over a road's edge could not drive away.
test("road edge: every vehicle rolled off a sheer edge of 0.8 to 1.2 m at up to 3 m/s drives away, forward or in reverse first", () => {
  const hung = VEHICLE_MODELS.flatMap((model) =>
    [0.8, 1, 1.2].flatMap((height) =>
      [1, 2, 3].flatMap((speed) =>
        ([1, -1] as const).flatMap((first) => {
          const away = awayFrom(model, height, speed, first)
          return away > 2
            ? []
            : [`${model}, ${height} m at ${speed} m/s, ${first}: ${away.toFixed(2)} m`]
        }),
      ),
    ),
  )
  assert.deepEqual(hung, [])
})
