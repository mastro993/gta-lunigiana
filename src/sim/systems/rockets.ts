/**
 * The launchers' rounds in flight (`Rocket`): each flies on at `ROCKET_SPEED` and bursts on the first thing it meets, or where the
 * crosshair was. `Explode` blows what burst.
 *
 * @module systems/rockets
 */
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { ROCKET_SPEED } from "../guns.ts"
import { Breaches, Game, Rocket, RocketBurst, STEP } from "../schema.ts"
import { flight } from "../shots.ts"
import { hittableQueries, hittables } from "./hittables.ts"
import { inReach, playerPose } from "./reach.ts"

/** How far past a step's way a body's middle may lie with its side still in it, m: half the longest train's car, and more. */
const AROUND = 20

/**
 * Moves each rocket one step along its line and asks `flight` what it meets on that stretch: the walls, the ground, and the bodies
 * where they stand now. It bursts there, or at the end of its range, and goes. One the player has jumped away from (`inReach`) goes
 * unburst, as the map round it may be gone.
 */
export const FlyRockets = Game.System(
  "Lunigiana/FlyRockets",
  {
    queries: {
      rockets: Game.Query({ selection: { rocket: Game.Query.write(Rocket) } }),
      player: playerPose(),
      ...hittableQueries(),
    },
    resources: { breaches: Game.System.readResource(Breaches) },
    events: { bursts: Game.System.writeEvent(RocketBurst) },
    commands: Game.System.commands(Game.System.despawns(Rocket)),
  },
  ({ queries, resources, events, commands }) => {
    const player = queries.player.each()[0]?.data.pose.get()
    for (const { entity, data } of queries.rockets.each()) {
      const rocket = data.rocket.get(),
        { x, y, z, angle, climb, range, aim, flown: from } = rocket
      if (!inReach(rocket, player)) {
        commands.despawn(entity)
        continue
      }
      const flown = Math.min(range, from + ROCKET_SPEED * STEP.dt),
        at = { x: x + Ops.cos(angle) * flown, y: y + Ops.sin(angle) * flown }
      const ray = flight(
        { x, y, z, angle, climb, from, range: flown, aim, pierces: 0 },
        hittables(queries, (body) => Vec2.distance(body, at) < flown - from + AROUND),
        resources.breaches.get(),
      )
      if (ray.met === undefined && flown < range) {
        data.rocket.set({ ...rocket, flown })
        continue
      }
      events.bursts.emit({
        rocket: entity.id,
        x: ray.x,
        y: ray.y,
        z: ray.z,
        ...(ray.met === "vehicle" ? { direct: ray.who! } : {}),
      })
      commands.despawn(entity)
    }
  },
)
