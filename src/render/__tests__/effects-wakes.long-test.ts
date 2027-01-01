import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops } from "@typeonce/ritmo-math"

import { MEAN, SPATE } from "../../sim/__tests__/flows.ts"
import { atLucido } from "../../sim/__tests__/lucido.ts"
import { PlayerView, setup, update } from "../../sim/index.ts"
import { parkedCar } from "../../sim/spawning.ts"
import { press } from "../../sim/testing-controls.ts"
import { door, flood, stage, World } from "../../sim/testing.ts"
import { render } from "../index.ts"
import { drawing } from "./drawing.ts"

test("DrawEffects trails a wake behind the player swimming across a river in spate, and none behind them drifting down it", () => {
  const { runtime, effects } = drawing(1, [
      { frame: 120, press: ["up"] },
      { frame: 240, release: ["up"] },
    ]),
    [foam] = effects.wakes.meshes
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(atLucido(-4))).ok)
  assert.ok(runtime.tick(flood(SPATE)).ok)
  /** The foam on the water after each of the next `frames` steps. */
  const after = (frames: number) =>
    Array.from({ length: frames }, () => {
      assert.ok([update, render].every((schedule) => runtime.tick(schedule).ok))
      return foam.count
    })
  after(119)
  const drifting = runtime.inspect(PlayerView)!.velocity
  assert.ok(Ops.hypot(drifting.x, drifting.y) > 1, "carried down by the current")
  assert.equal(foam.count, 0)
  assert.ok(Math.max(...after(120)) > 5, "swimming")
  assert.equal(after(300).at(-1), 0, "drifting again")
})

test("DrawEffects trails no wake behind the player wading across a river at its mean flow", () => {
  const { runtime, effects } = drawing(1, [{ frame: 0, press: ["up"] }])
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(atLucido(-4))).ok)
  assert.ok(runtime.tick(flood(MEAN)).ok)
  let waded = 0
  for (let n = 0; n < 240; n++) {
    assert.ok([update, render].every((schedule) => runtime.tick(schedule).ok))
    waded += runtime.inspect(World).water === "wading" ? 1 : 0
    assert.equal(effects.wakes.meshes[0].count, 0)
  }
  assert.ok(waded > 60, `${waded} steps in the water`)
})

// Lago Fario's west shore: a level run into still water, deep enough to float a car within a length of it.
test("DrawEffects raises one splash where a car the player drives goes into a lake, and a wake behind it", () => {
  const shore = { x: -4375, y: 5030, angle: 0 },
    cars = [parkedCar("panda", 0xb8312b, shore)],
    { runtime, effects } = drawing(1, [...press(0, "action"), { frame: 60, press: ["up"] }]),
    [foam, drops] = effects.wakes.meshes
  assert.ok(runtime.tick(setup).ok && runtime.tick(stage(door(shore), { cars })).ok)
  assert.ok(runtime.tick(flood(MEAN)).ok)
  const splashes: Array<{ readonly x: number; readonly speed: number }> = []
  let flying = 0,
    most = 0
  for (let n = 0; n < 480; n++) {
    assert.ok([update, render].every((schedule) => runtime.tick(schedule).ok))
    const { pose, velocity } = runtime.inspect(PlayerView)!
    if (drops.count > flying) splashes.push({ x: pose.x, speed: Ops.hypot(velocity.x, velocity.y) })
    flying = drops.count
    if (flying === 0) most = Math.max(most, foam.count)
    if (splashes.length === 0) assert.equal(foam.count, 0, "dry land")
  }
  assert.equal(splashes.length, 1, JSON.stringify(splashes))
  assert.ok(splashes[0]!.speed > 8, `in at ${splashes[0]!.speed.toFixed(1)} m/s`)
  assert.ok(splashes[0]!.x > shore.x + 20 && splashes[0]!.x < shore.x + 45, "by the shore")
  assert.ok(most > 5, `${most} flecks behind it`)
})
