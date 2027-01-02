import assert from "node:assert/strict"
import { test } from "node:test"

import { withSlot } from "../carried.ts"
import { Aiming, Game, Guns, Player, WeatherRng, RailRng } from "../index.ts"
import { shotSteps } from "../spread.ts"
import { press, scripted } from "../testing-controls.ts"
import { jsonSave, start } from "../testing.ts"

/** A minute's play with no gun in it: a walk, the view turned, a punch, a run and the guard. */
const PLAYED = [
  { frame: 30, press: ["up" as const] },
  ...press(200, "turnLeft"),
  ...press(600, "punch"),
  { frame: 900, press: ["sprint" as const, "left" as const] },
  { frame: 1500, release: ["sprint" as const, "left" as const, "up" as const] },
  { frame: 2000, press: ["guard" as const] },
  { frame: 2400, release: ["guard" as const] },
  { frame: 2500, press: ["down" as const] },
]
/** Takes the gun from the player. */
const disarm = Game.Schedule(
  Game.System(
    "Test/Disarm",
    {
      queries: { player: Game.Query({ selection: {}, with: [Player] }) },
      commands: Game.System.commands(Game.System.removes(Aiming, Guns)),
    },
    ({ queries, commands }) => {
      for (const { entity } of queries.player.each()) commands.remove(entity, Aiming, Guns)
    },
  ),
  Game.Schedule.applyDeferred(),
)
for (const seed of [1, 7, 42])
  test(`a minute hands free saves the same with guns and without, seed ${seed}`, () => {
    const played = (gunplay: boolean) => {
      const game = start([...press(0, "handsFree"), ...PLAYED], undefined, { seed, gunplay })
      game.run(3600)
      if (gunplay) assert.ok(game.runtime.tick(disarm).ok)
      return jsonSave(game.runtime)
    }
    assert.deepEqual(played(true), played(false))
  })

const SHOTS = 100
const INTERVAL = shotSteps("basco92")

/** Gives the player a magazine of a hundred rounds and more, so that no reload comes between the shots. */
const fill = Game.Schedule(
  Game.System(
    "Test/Fill",
    {
      queries: {
        player: Game.Query({ selection: { guns: Game.Query.write(Guns) }, with: [Player] }),
      },
    },
    ({ queries }) => {
      for (const { data } of queries.player.each())
        data.guns.update((guns) => ({
          ...guns,
          slots: withSlot(guns.slots, 0, { gun: "basco92", rounds: 200 }),
        }))
    },
  ),
)
const Streams = Game.Inspector(
  "Test/Streams",
  {
    resources: {
      weather: Game.System.readResource(WeatherRng),
      rail: Game.System.readResource(RailRng),
    },
  },
  ({ resources }) => ({ weather: resources.weather.get(), rail: resources.rail.get() }),
)

test("a hundred shots nobody hears change nothing that traffic, people, trains and weather draw", () => {
  for (const seed of [1, 7, 42]) {
    /** A game of 100 shots' time, in which the player stands and aims, and `fires` or not. */
    const play = (fires: boolean) => {
      const game = start([], undefined, {
        seed,
        gunplay: true,
        trains: true,
        input: scripted([], {
          mouse: [
            { frame: 0, press: ["secondary"] },
            ...(fires ? Array.from({ length: SHOTS }, (_, i) => i) : []).flatMap((i) => [
              { frame: INTERVAL * (i + 1), press: ["primary" as const] },
              { frame: INTERVAL * (i + 1) + 1, release: ["primary" as const] },
            ]),
          ],
          aimOf: () => ({ by: "pointer", x: 5, y: 15, yaw: 0 }),
        }),
      })
      assert.ok(game.runtime.tick(fill).ok)
      game.run(INTERVAL * (SHOTS + 2))
      return game
    }
    const quiet = play(false),
      loud = play(true)
    assert.equal(loud.heard.shots.length, SHOTS)
    assert.equal(quiet.heard.shots.length, 0)
    assert.ok(
      loud.heard.shots.every(({ rays }) => rays.every(({ met }) => met !== "person")),
      "a way nobody comes by",
    )
    assert.deepEqual(loud.world(), quiet.world(), `seed ${seed}`)
    assert.deepEqual(loud.runtime.inspect(Streams), quiet.runtime.inspect(Streams))
  }
})
