import assert from "node:assert/strict"
import { test } from "node:test"

import { stageOf } from "../damage.ts"
import { walkIndex } from "../route.ts"
import type { WildfireValue } from "../scars.ts"
import { Game, Wildfire } from "../schema.ts"
import { parkedCar, pedestrian } from "../spawning.ts"
import { LOOK, start } from "../testing.ts"
import { FIRE_CELL } from "../wildfire.ts"
import { field, roadOverMeadow } from "./vegetation.ts"

interface Place {
  readonly x: number
  readonly y: number
}

/** Someone standing at `at`, their route on the nearest walk edge. */
const bystander = (at: Place) =>
  pedestrian(
    LOOK,
    { ...at, angle: 0 },
    { edge: walkIndex.nearest(at.x, at.y), forward: true, side: 0 },
    { mood: "walk", until: 1e6, fx: 0, fy: 0 },
  )

/** Sets the cells within `r` cells of each place alight for `seconds`, spreading no farther. */
const ablaze = (places: ReadonlyArray<Place>, r: number, seconds = 60) =>
  Game.Schedule(
    Game.System(
      "Test/Ablaze",
      { resources: { fire: Game.System.writeResource(Wildfire) } },
      ({ resources }) => {
        const burning: WildfireValue["burning"] = []
        for (const { x, y } of places)
          for (let di = -r; di <= r; di++)
            for (let dj = -r; dj <= r; dj++)
              burning.push({
                i: Math.floor(x / FIRE_CELL) + di,
                j: Math.floor(y / FIRE_CELL) + dj,
                lit: 0,
                out: seconds * 60,
                left: 0,
              })
        resources.fire.set({ burning, burnt: [] })
      },
    ),
  )

test("wildfire: the player standing in the flames loses health and dies, in some seconds on grass; a step out of them, nothing", () => {
  const at = field("meadow", 16)
  const inside = start([], [{ ...at, angle: 0 }], { alone: true })
  assert.ok(inside.runtime.tick(ablaze([at], 1)).ok)
  inside.run(120)
  const hurt = inside.view()!
  assert.ok(hurt.health !== undefined && hurt.health > 40 && hurt.health < 90, `${hurt.health}`)
  inside.run(480)
  assert.equal(inside.view()!.mode, "dead")
  assert.equal(inside.view()!.knockedOut, undefined, "burnt to death, not knocked out")
  const outside = start([], [{ x: at.x + 3 * FIRE_CELL, y: at.y, angle: 0 }], { alone: true })
  assert.ok(outside.runtime.tick(ablaze([at], 1)).ok)
  outside.run(600)
  assert.deepEqual([outside.view()!.mode, outside.view()!.health], ["foot", undefined])
})

// Regression: a cell of 4 m burns by the ground at its middle, so one beside a road reaches over it, and burnt who stood there.
test("wildfire: a road through the flames is safe to stand on", () => {
  const at = roadOverMeadow()
  const { runtime, run, view } = start([], [{ ...at, angle: 0 }], { alone: true })
  assert.ok(runtime.tick(ablaze([at], 1)).ok)
  run(300)
  assert.deepEqual([view()!.mode, view()!.health], ["foot", undefined])
})

test("wildfire: people near the flames run, those farther off do not, and who is caught in them dies", () => {
  const at = field("meadow", 16),
    east = (m: number) => ({ x: at.x + m, y: at.y })
  const { runtime, run, world } = start(
    [],
    [
      { x: at.x, y: at.y + 60, angle: 0 },
      { peds: [bystander(east(12)), bystander(east(40)), bystander(at)] },
    ],
    { alone: true },
  )
  const [near, far, caught] = world().peds.map(({ id }) => id),
    ped = (id: number) => world().peds.find((p) => p.id === id)!
  assert.ok(runtime.tick(ablaze([at], 1)).ok)
  run(31)
  assert.deepEqual([ped(near!).mood, ped(far!).mood], ["flee", "walk"])
  assert.ok(runtime.tick(ablaze([at], 12)).ok)
  run(900)
  assert.ok(ped(caught!).dead !== undefined && ped(caught!).down)
})

test("wildfire: a car left in the flames smokes, catches fire and blows up; one on the grass beside them stays as it is", () => {
  const at = field("meadow", 16),
    aside = { x: at.x, y: at.y + 24, angle: 0 }
  const { runtime, run, world, heard } = start(
    [],
    [
      { x: at.x + 60, y: at.y, angle: 0 },
      { cars: [parkedCar("panda", 0x3d6155, { ...at, angle: 0 }), parkedCar("panda", 0, aside)] },
    ],
    { alone: true },
  )
  const [burns, spared] = world().vehicles.map(({ id }) => id),
    damage = (id: number) => world().vehicles.find((v) => v.id === id)!.damage
  assert.ok(runtime.tick(ablaze([at], 2)).ok)
  run(330)
  assert.equal(stageOf(damage(burns!).amount), "medium", `${damage(burns!).amount} after 5.5 s`)
  run(360)
  assert.equal(stageOf(damage(burns!).amount), "destroyed")
  assert.equal(damage(spared!).amount, 0)
  run(600)
  assert.deepEqual(
    heard.explosions.map(({ source }) => source),
    [burns],
  )
})
