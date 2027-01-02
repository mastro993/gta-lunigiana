// A runtime with everything the render schedule reads and writes, drawing into a scene of its own, which index.test.ts and
// effects-cold.long-test.ts share.
import assert from "node:assert/strict"

import { Group } from "three"

import { Game, makeRuntime, PlayerInput } from "../../sim/index.ts"
import { scripted, type Timeline } from "../../sim/testing-controls.ts"
import {
  Animals,
  Crossings,
  Cut,
  Effects,
  makeEffects,
  makeRegistries,
  People,
  RenderClock,
  Sky,
  Trains,
  Vehicles,
} from "../index.ts"
import { SeeThrough } from "../see-through-host.ts"
import { SkyHost } from "../sky/host.ts"

/**
 * A runtime of `seed` drawing into a scene of its own with every service the render schedule reads: the `keys`, the registries,
 * the effects with their level crossings, the sky, the see-through cut and the render clock (`clock.alpha`, written by the test).
 */
export const drawing = (seed: number, keys: Timeline = []) => {
  const scene = new Group(),
    registries = makeRegistries(scene),
    effects = makeEffects(scene, { reduced: () => false, yaw: () => 0 }),
    sky = new SkyHost(scene, { reduced: () => false }),
    cut = new SeeThrough({ yaw: 0, texelsPerMetre: 8, view: { y: 270 } }, () => false),
    clock = { alpha: 0 }
  const made = makeRuntime({
    seed,
    services: Game.Runtime.services(
      Game.Runtime.service(PlayerInput, scripted(keys)),
      Game.Runtime.service(People, registries.people),
      Game.Runtime.service(Animals, registries.animals),
      Game.Runtime.service(Vehicles, registries.vehicles),
      Game.Runtime.service(Trains, registries.trains),
      Game.Runtime.service(RenderClock, clock),
      Game.Runtime.service(Effects, effects),
      Game.Runtime.service(Crossings, effects.crossings),
      Game.Runtime.service(Sky, sky),
      Game.Runtime.service(Cut, cut),
    ),
  })
  assert.ok(made.ok)
  return { runtime: made.value, scene, ...registries, effects, sky, cut, clock }
}
