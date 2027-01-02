import assert from "node:assert/strict"
import { test } from "node:test"

import { Game, Guns, Player, WeatherRng, RailRng } from "../index.ts"
import { shotSteps } from "../spread.ts"
import { scripted } from "../testing-controls.ts"
import { start } from "../testing.ts"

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
        data.guns.update((guns) => ({ ...guns, rounds: 200 }))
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
          aimOf: () => ({ by: "pointer", x: 15, y: 5, yaw: 0 }),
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
    assert.deepEqual(loud.world(), quiet.world(), `seed ${seed}`)
    assert.deepEqual(loud.runtime.inspect(Streams), quiet.runtime.inspect(Streams))
  }
})
