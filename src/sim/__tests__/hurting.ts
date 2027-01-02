/**
 * Hurts the player by hand, for the tests of what health does after.
 *
 * @module sim/__tests__/hurting
 */
import { Fighter, Footing, Game, Motion, Player, Pose, Time } from "../index.ts"

/** Leaves the player with `health`, last hit `ago` steps before now. */
export const leftWith = (health: number, ago = 0) =>
  Game.Schedule(
    Game.System(
      "Test/LeftWith",
      {
        queries: { player: Game.Query({ selection: {}, with: [Player, Pose, Motion, Footing] }) },
        resources: { time: Game.System.readResource(Time) },
        commands: Game.System.commands(Game.System.inserts(Fighter)),
      },
      ({ queries, resources, commands }) => {
        const hit = resources.time.get().step - ago
        for (const { entity } of queries.player.each())
          commands.insert(entity, [Fighter, { health, hit, next: "left" }])
      },
    ),
    Game.Schedule.applyDeferred(),
  )
