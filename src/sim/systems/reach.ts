/**
 * What the sim steps: what lies within the player's reach. The host keeps in memory only the map
 * tiles over [player ± `STEP_REACH`]² (map/tiles.ts), so nothing the sim steps may read the map
 * farther out. A vehicle more than `FROZEN_BEYOND` m from the player along either axis stands frozen
 * (`inReach`): no physics, contacts, blasts or AI driving, its state kept exactly, until the player
 * comes back within reach. People and animals never get that far in play (`Populate` takes them
 * within 320 m, every half second); when the player jumps away from them (coming back at the start,
 * a dev `SetPlayer`), those left beyond reach go at once (`LeaveBehind`).
 *
 * @module systems/reach
 */
import type { Vec2 } from "@typeonce/ritmo-math"

import { settle } from "../chassis.ts"
import { carFooting } from "../footing.ts"
import { atGrade } from "../map/ground.ts"
import { inPlay } from "../map/index.ts"
import { FROZEN_BEYOND } from "../map/tiles.ts"
import {
  Animal,
  CarInput,
  Chassis,
  CombatMove,
  Driving,
  Footing,
  Game,
  Jump,
  Motion,
  Pedestrian,
  Player,
  Pose,
  PrevPose,
  SetPlayer,
  Vehicle,
} from "../schema.ts"

/**
 * People left farther than this from the player (m, along either axis) by a jump go at once, nearer than a vehicle's `FROZEN_BEYOND`:
 * a walker choosing its next edge reads the residents of edges up to about 300 m past its node (`wayAhead`: 120 m of walk, the
 * edge's midpoint, `EDGE_REACH` and a cell of the buildings' lattice), so from 250 m that stays inside `STEP_REACH` (600 m), and
 * from 500 m it would not. In play people stand within about 160 m.
 */
export const PEOPLE_BEYOND = 250

/** Whether `at` lies within `reach` m (`FROZEN_BEYOND`: a vehicle steps only there) of the player at `player` along both axes (everywhere, with no player). */
export const inReach = (
  at: Vec2.Vec2,
  player: Vec2.Vec2 | undefined,
  reach = FROZEN_BEYOND,
): boolean =>
  player === undefined || (Math.abs(at.x - player.x) <= reach && Math.abs(at.y - player.y) <= reach)

/** The player's Pose, read by every system that freezes what lies beyond its reach. */
export const playerPose = () =>
  Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Player] })

/**
 * At the end of each step, once the player has moved: the people (the dead too) beyond `PEOPLE_BEYOND` and the animals beyond
 * the vehicles' reach go, so the next step reads no map where the host keeps it no longer. Only a jump of the player leaves
 * anyone there: a traffic wreck beyond `PEOPLE_BEYOND` gets no fleeing driver (`CrashDamage`).
 */
export const LeaveBehind = Game.System(
  "Lunigiana/LeaveBehind",
  {
    queries: {
      player: playerPose(),
      bodies: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Pedestrian] }),
      animals: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Animal] }),
    },
    commands: Game.System.commands(Game.System.despawns(Pedestrian, Animal)),
  },
  ({ queries, commands }) => {
    const player = queries.player.each()[0]?.data.pose.get()
    if (player === undefined) return
    for (const { entity, data } of queries.bodies.each())
      if (!inReach(data.pose.get(), player, PEOPLE_BEYOND)) commands.despawn(entity)
    for (const { entity, data } of queries.animals.each())
      if (!inReach(data.pose.get(), player)) commands.despawn(entity)
  },
)

/** A `SetPlayer` request's pose, or undefined when a number in it is not finite or it lies outside the play area. */
const target = (request: { readonly x: number; readonly y: number; readonly angle: number }) => {
  const { x, y, angle } = request
  return Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(angle) && inPlay(x, y)
    ? { x, y, angle }
    : undefined
}

const STILL = { vx: 0, vy: 0, spin: 0 }

/**
 * Each `SetPlayer` request puts the player at its pose, standing still: on foot on the ground there at the terrain's level
 * (`Footing`), or in the vehicle they drive, settled on its springs there (`settle`), their footing under it; in a train, which keeps to its line, or
 * outside the play area (`inPlay`), it is dropped. The pose and the previous pose both jump, so nothing is drawn sliding from the old place, and a
 * `Jump` says where it was.
 */
export const ApplyPlayer = Game.System(
  "Lunigiana/ApplyPlayer",
  {
    queries: {
      player: Game.Query({
        selection: {
          pose: Game.Query.write(Pose),
          prev: Game.Query.write(PrevPose),
          motion: Game.Query.write(Motion),
          driving: Game.Query.optional(Driving),
          footing: Game.Query.write(Footing),
          combat: Game.Query.optional(CombatMove),
        },
        with: [Player],
      }),
      vehicles: Game.Query({
        selection: {
          pose: Game.Query.write(Pose),
          prev: Game.Query.write(PrevPose),
          motion: Game.Query.write(Motion),
          chassis: Game.Query.write(Chassis),
          vehicle: Game.Query.read(Vehicle),
        },
        with: [CarInput],
      }),
    },
    events: { requests: Game.System.readEvent(SetPlayer), jumps: Game.System.writeEvent(Jump) },
    commands: Game.System.commands(Game.System.removes(CombatMove)),
  },
  ({ queries, events, commands }) => {
    for (const request of events.requests.all()) {
      const at = target(request)
      if (at === undefined) continue
      for (const { entity, data } of queries.player.each()) {
        const driving = data.driving.value()
        if (driving === undefined) data.footing.set({ z: atGrade(at.x, at.y) })
        else {
          const car = queries.vehicles.getHandle(driving.vehicle)
          if (!car.ok) continue
          const { model } = car.value.data.vehicle.get(),
            chassis = settle(model, at)
          car.value.data.pose.set(at)
          car.value.data.prev.set(at)
          car.value.data.motion.set(STILL)
          car.value.data.chassis.set(chassis)
          data.footing.set({ z: carFooting(at, model, chassis) })
        }
        const { x, y } = data.pose.get()
        events.jumps.emit({ x, y })
        data.pose.set(at)
        data.prev.set(at)
        data.motion.set(STILL)
        const combat = data.combat.value()
        if (combat !== undefined && combat._tag !== "fall") commands.remove(entity, CombatMove)
      }
    }
  },
)
