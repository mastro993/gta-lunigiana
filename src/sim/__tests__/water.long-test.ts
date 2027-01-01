import assert from "node:assert/strict"
import { test } from "node:test"

import { HostClock } from "@typeonce/ritmo"
import { Determinism } from "@typeonce/ritmo-devtools"
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { wheelsAt } from "../chassis.ts"
import { Game, PlayerInput, makeRuntime, SetClock, setup, update } from "../index.ts"
import { groundZ } from "../map/ground.ts"
import { scripted } from "../testing-controls.ts"
import { flood, rolling, stage, start } from "../testing.ts"
import { VEHICLES } from "../vehicles.ts"
import { waterAt } from "../water/rivers.ts"
import { MEAN, SPATE } from "./flows.ts"
import { SWIM, swimCast } from "./lucido.ts"

test("determinism: swimming, wading and a car afloat in a spate replay bit for bit", () => {
  const result = Determinism.check(
    ({ hostClock }) => {
      const made = makeRuntime({
        seed: 5,
        services: Game.Runtime.services(Game.Runtime.service(PlayerInput, scripted(SWIM))),
        debug: { hostClock },
      })
      if (!made.ok) throw new Error(JSON.stringify(made.error))
      const ready = made.value.tick(setup, stage(...swimCast()), flood(SPATE))
      if (!ready.ok) throw new Error(JSON.stringify(ready.error))
      // A minute a step: the spate drains as it runs.
      made.value.send(SetClock, { rate: 60 })
      return { runtime: made.value, schedules: { update } }
    },
    { schedule: "update", frames: 600, hostClock: HostClock.test() },
  )
  assert.deepEqual(result, { ok: true, frames: 600 })
})

// Regression: the two bores of the A15's Punta Monte tunnel pass under a stream, which floated the cars in them
// off the floor, drowned their engines and threw them over the hill.
test("a car driving through a motorway tunnel under a stream stays dry on its floor", () => {
  for (const { x, y, angle, level } of [
    { x: -20952.3, y: 27542, angle: 0.97, level: 502 },
    { x: -20972.9, y: 27550.6, angle: -2.15, level: 501 },
  ]) {
    const floor = groundZ(x, y, level)
    assert.ok(waterAt(x, y, floor + 3, MEAN) !== undefined, "the stream runs over the bore")
    assert.equal(waterAt(x, y, floor, MEAN), undefined)
    const from = { x: x - Ops.cos(angle) * 30, y: y - Ops.sin(angle) * 30, angle },
      car = rolling("panda", from, 22, 0.5, 0, groundZ(from.x, from.y, level)),
      game = start([], [{ x: x - 12, y: y - 60, angle: 0 }, { cars: [car] }], { alone: true })
    assert.ok(game.runtime.tick(flood(MEAN)).ok)
    game.run(150)
    const panda = game.world().vehicles[0]!
    assert.ok(Vec2.distance(panda, from) > 45, "through and past it")
    assert.ok(!panda.damage.drowned && Math.abs(panda.chassis.vz) < 2)
    assert.ok(Math.abs(wheelsAt(VEHICLES.panda, panda.chassis) - floor) < 3, "on its floor")
  }
})
