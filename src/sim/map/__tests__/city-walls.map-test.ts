import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { segmentDistance } from "../../collide.ts"
import { wallsNear } from "../index.ts"
import { segsOf, WHOLE } from "./map-checks.ts"

// Map check (pnpm test:map): every city wall of the map.
const CITY_WALLS = WHOLE.barriers.filter((b) => b.kind === "city_wall")

/** The length of the city walls with an end within `reach` m of (x, y), m. */
const lengthNear = (x: number, y: number, reach: number): number =>
  CITY_WALLS.flatMap((b) => segsOf(b.pts))
    .filter((s) => Ops.hypot(s.ax - x, s.ay - y) < reach)
    .reduce((sum, s) => sum + Ops.hypot(s.bx - s.ax, s.by - s.ay), 0)

test("every city wall has a height and stops walkers and vehicles all along", () => {
  assert.ok(CITY_WALLS.length > 0)
  for (const { height, pts } of CITY_WALLS) {
    assert.ok(height !== undefined && height > 0 && height <= 10, `${height} m high`)
    for (const s of segsOf(pts)) {
      const x = (s.ax + s.bx) / 2,
        y = (s.ay + s.by) / 2
      for (const kind of ["walk", "drive"] as const)
        assert.ok(
          wallsNear(kind, x - 1, y - 1, x + 1, y + 1).some((w) => segmentDistance(w, x, y) < 0.075),
          `no ${kind} wall at (${x.toFixed(1)}, ${y.toFixed(1)})`,
        )
    }
  }
})

// Issue #134. OSM's lines: 613 m of Sarzana's walls by the Cittadella (306487914) and Sarzanello's 421 m ring (233737328).
test("Sarzana's walls and Sarzanello's ring stand, and Roman Luni's, no longer to be seen, do not", () => {
  assert.ok(lengthNear(-13290, -5600, 250) > 600, "Sarzana by the Cittadella")
  assert.ok(lengthNear(-12690, -5270, 300) > 400, "Sarzanello")
  assert.equal(lengthNear(-9000, -10800, 700), 0, "Luni")
})
