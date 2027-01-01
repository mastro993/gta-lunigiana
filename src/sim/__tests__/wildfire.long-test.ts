import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Random } from "@typeonce/ritmo-math"

import { MENDS_BEYOND } from "../breaches.ts"
import { Game, SetWeather, Wildfire } from "../schema.ts"
import { burning, jsonSave, start, teleport } from "../testing.ts"
import {
  type Fire,
  type FireWeather,
  light,
  middleOf,
  MOST_BURNING,
  spread,
  SPREADS_EVERY,
} from "../wildfire.ts"
import { field } from "./vegetation.ts"

const FireView = Game.Inspector(
  "Test/Fire",
  { resources: { fire: Game.System.readResource(Wildfire) } },
  ({ resources }) => resources.fire.get(),
)

const NONE: Fire = { burning: [], burnt: [] }
const STILL: FireWeather = {
  ground: () => ({ wet: 0, snow: 0 }),
  wind: () => ({ x: 0, y: 0 }),
  drought: 0,
}
const everywhere = () => true

/** A fire lit at (x, y) in `weather` and let burn out: the cells it burnt and how long it took, s. */
const burnt = (
  { x, y }: { readonly x: number; readonly y: number },
  weather: FireWeather,
  seed: number,
) => {
  const random = Random.make(seed)
  let fire = light(NONE, x, y, 6, 0, weather, random),
    step = 0,
    most = 0
  const lit = fire.burning.length
  for (; fire.burning.length > 0; step += SPREADS_EVERY) {
    fire = spread(fire, step, weather, random, everywhere)
    most = Math.max(most, fire.burning.length)
    assert.ok(step < 60 * 300, "burns out")
  }
  const reach = Math.max(
    0,
    ...fire.burnt.map(({ i, j }) => Ops.hypot(middleOf(i) - x, middleOf(j) - y)),
  )
  return { lit, cells: fire.burnt, seconds: step / 60, reach, most }
}
const mean = (values: ReadonlyArray<number>): number =>
  values.reduce((sum, v) => sum + v, 0) / values.length
const SEEDS = [1, 2, 3, 4, 5, 6]

test("a car that blows up on a meadow sets it alight: a save keeps the fire, which plays on the same, and the burnt ground is whole once the player is over 400 m off", () => {
  const at = field("meadow", 16),
    staged = start(
      [],
      [{ x: at.x + 60, y: at.y, angle: 0 }, { cars: [burning("panda", { ...at, angle: 0 }, 10)] }],
      { alone: true },
    ),
    fire = () => staged.runtime.inspect(FireView)
  staged.runtime.send(SetWeather, { regime: "clear", settle: true })
  staged.run(300)
  const lit = fire()
  assert.ok(lit.burning.length > 0, "burns 5 s later")
  const again = start([], undefined, { alone: true })
  assert.ok(again.runtime.restore(jsonSave(staged.runtime)).ok)
  staged.run(540)
  again.run(540)
  assert.deepEqual(again.runtime.inspect(FireView), fire())
  assert.ok(fire().burnt.length > 0)
  assert.ok(
    staged.runtime.tick(Game.Schedule(teleport({ x: at.x + MENDS_BEYOND + 60, y: at.y, angle: 0 })))
      .ok,
  )
  staged.run(SPREADS_EVERY)
  assert.deepEqual(fire(), { burning: [], burnt: [] })
})

test("a blast on dry grass leaves a fire that spreads over some tens of metres and burns out; on wet ground or snow it lights next to nothing", () => {
  const at = field("meadow", 16)
  const dry = SEEDS.map((seed) => burnt(at, STILL, seed))
  for (const { lit, cells, seconds, reach } of dry) {
    assert.ok(lit >= 3, `${lit} cells lit`)
    assert.ok(cells.length > 2 * lit, `${lit} lit, ${cells.length} burnt`)
    assert.ok(reach < 45, `reached ${reach.toFixed(0)} m`)
    assert.ok(seconds > 15 && seconds < 120, `${seconds} s`)
    assert.equal(new Set(cells.map(({ i, j }) => `${i},${j}`)).size, cells.length, "each once")
  }
  const wet = { ...STILL, ground: () => ({ wet: 0.9, snow: 0 }) },
    snow = { ...STILL, ground: () => ({ wet: 0, snow: 1 }) }
  assert.ok(mean(SEEDS.map((seed) => burnt(at, wet, seed).cells.length)) < 1)
  assert.ok(SEEDS.every((seed) => burnt(at, snow, seed).cells.length === 0))
})

test("the wind carries a fire downwind, and a drought farther", () => {
  const at = field("forest", 32),
    windy = { ...STILL, wind: () => ({ x: 6, y: 0 }) },
    dry = { ...STILL, drought: 1 }
  const drift = mean(
    SEEDS.map((seed) => mean(burnt(at, windy, seed).cells.map(({ i }) => middleOf(i) - at.x))),
  )
  assert.ok(drift > 5, `${drift.toFixed(1)} m downwind`)
  const reached = (weather: FireWeather) =>
    mean(SEEDS.map((seed) => burnt(at, weather, seed).reach))
  assert.ok(reached(dry) > 1.3 * reached(STILL), `${reached(dry)} m, ${reached(STILL)} m`)
  for (const seed of SEEDS) assert.ok(burnt(at, dry, seed).most <= MOST_BURNING)
})
