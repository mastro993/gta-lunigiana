import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { atGrade, groundZ, ROAD_LIFT } from "../map/ground.ts"
import { MAP } from "../map/index.ts"
import { DECK_BALLAST } from "../map/kinds.ts"
import { surfaceAt } from "../map/surface.ts"
import { rolling, start } from "../testing.ts"
import { VEHICLES } from "../vehicles.ts"
import { railDeckFaults } from "./rail-decks.ts"

/** How far from the player's start the rail bridges this checks lie, m: out past the Lucido's by Monzone and the underpass east of its station. */
const NEAR = 2200
const near = ({ pts }: { readonly pts: ReadonlyArray<number> }) =>
  Ops.hypot(pts[0]! - MAP.spawns.player.x, pts[1]! - MAP.spawns.player.y) < NEAR

// Regression: the track over a rail bridge was no ground, so cars and people on it fell through the drawn deck onto the ground under
// it: on the Lucido's bridge by Monzone from 210.4 m to 201.2 m. rail-decks.map-test.ts goes over every rail bridge of the map.
test("rail decks: near Monzone someone walking the track over a rail bridge, and a car driven along it, go over it on its deck", () => {
  const { walked, faults } = railDeckFaults(MAP.rail, near)
  assert.ok(walked > 10, `${walked} walks`)
  assert.deepEqual(faults, [], faults.join("\n"))
})

/** The middle of the longest straight of the rail decks near Monzone that stands 6 m or more over the ground, the way along it, its top there and the ground under it. */
const SPAN = (() => {
  const spans = MAP.rail
    .filter((rail) => rail.bridge === true && near(rail))
    .flatMap(({ pts, z }) =>
      z.slice(1).map((zb, k) => {
        const [ax, ay, bx, by] = pts.slice(2 * k, 2 * k + 4) as [number, number, number, number],
          length = Ops.hypot(bx - ax, by - ay)
        return {
          x: (ax + bx) / 2,
          y: (ay + by) / 2,
          ux: (bx - ax) / length,
          uy: (by - ay) / length,
          length,
          top: (z[k]! + zb) / 2 + ROAD_LIFT.track,
        }
      }),
    )
    .filter(({ x, y, top }) => top - atGrade(x, y) > 6)
  return spans.reduce((a, b) => (b.length > a.length ? b : a))
})()

test("rail decks: on a high rail bridge the deck is gravel ground, and the ground under it stays its own", () => {
  const { x, y, top } = SPAN,
    under = atGrade(x, y)
  assert.ok(Math.abs(groundZ(x, y, top) - top) < 0.01)
  assert.equal(groundZ(x, y, under), under)
  assert.equal(surfaceAt(x, y, top), "gravel")
  assert.notEqual(Math.round(under), Math.round(top))
})

test("rail decks: a Panda driven at a high rail bridge's railing, either way, stays on the deck", () => {
  const { x, y, ux, uy, top } = SPAN
  for (const side of [1, -1]) {
    // Half as much across the track as along it.
    const pose = { x, y, angle: Ops.atan2(side * (uy + 0.5 * ux), side * (ux - 0.5 * uy)) },
      away = { x: x + 30, y: y + 30, angle: 0 }
    const game = start([], [away, { cars: [rolling("panda", pose, 8, 0.6, 0, top)] }], {
      alone: true,
    })
    let widest = 0,
      lowest = Infinity
    game.run(60, () => {
      const car = game.world().vehicles[0]!
      widest = Math.max(widest, Math.abs((car.x - x) * -uy + (car.y - y) * ux))
      lowest = Math.min(lowest, car.chassis.z - VEHICLES.panda.cg)
    })
    assert.ok(
      widest < DECK_BALLAST.width / 2 + 0.25 && lowest > top - 0.5,
      `side ${side}: ${widest.toFixed(2)} m off the track, its wheels down to ${lowest.toFixed(2)} m (the deck at ${top.toFixed(2)} m)`,
    )
  }
})
