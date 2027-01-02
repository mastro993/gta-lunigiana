import { Clock } from "@typeonce/ritmo"
import { Ops, Vec2 } from "@typeonce/ritmo-math"

import { destroyed, STAGE_FROM } from "../damage.ts"
import { onGround } from "../felling.ts"
import { hurt, UNHURT } from "../health.ts"
import { surfaceAt } from "../map/surface.ts"
import {
  Chassis,
  Damage,
  Dead,
  Down,
  Driving,
  Fighter,
  Footing,
  Game,
  Gunplay,
  Motion,
  Pedestrian,
  Person,
  Pose,
  Route,
  STEP,
  Time,
  Vehicle,
  Wildfire,
} from "../schema.ts"
import { VEHICLES } from "../vehicles.ts"
import { FIRE_CELL, flamesAt, middleOf, SPREADS_EVERY } from "../wildfire.ts"
import { FLEE_TIME, runFrom } from "./pedestrians.ts"
import { inReach, playerPose } from "./reach.ts"

/**
 * What the flames do each second to what stands in them, for every metre they stand high: the health (of 100) they take from
 * someone on foot, and the share of its durability from a vehicle, all of it over the flames. Walkers within `scare` m of a
 * burning cell's middle run from it. TUNED: grass kills in 7 s and sets a car on fire in 9, woods in 3 and 4.
 */
const SCORCH = { health: 12, damage: 0.1, scare: 12 } as const
/** The seconds each turn of the fire stands for. */
const TURN = SPREADS_EVERY / STEP.hz
/** Where along a vehicle the flames under it are read, half lengths from its middle. */
const ALONG = [-1, 0, 1] as const

/**
 * The wildfires hurt what stands in them, every half second, right after `SpreadFire`: someone on foot loses health (`Fighter`,
 * shown by the HUD as a beating's) and dies at none; a vehicle is damaged, so it smokes, catches fire and blows up by the rules
 * of any wreck (`CrashDamage`, `Explode`), which may light more. Those sitting in one are shielded by it until then. Walkers
 * near the flames run from them. Nothing beyond the player's reach (`inReach`) is touched.
 */
export const Scorch = Game.System(
  "Lunigiana/Scorch",
  {
    queries: {
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          fighter: Game.Query.optional(Fighter),
        },
        with: [Person, Motion],
        without: [Driving, Dead],
      }),
      walkers: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          ped: Game.Query.write(Pedestrian),
          route: Game.Query.write(Route),
        },
        without: [Down],
      }),
      vehicles: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          vehicle: Game.Query.read(Vehicle),
          chassis: Game.Query.read(Chassis),
          damage: Game.Query.write(Damage),
        },
      }),
      player: playerPose(),
    },
    resources: {
      fire: Game.System.readResource(Wildfire),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      gunplay: Game.System.readResource(Gunplay),
    },
    commands: Game.System.commands(Game.System.inserts(Fighter, Down, Dead)),
  },
  ({ queries, resources, commands }) => {
    const { step } = resources.time.get()
    if (step % SPREADS_EVERY !== 0) return
    const alight = resources.fire.get().burning.filter(({ lit, out }) => lit <= step && step < out)
    if (alight.length === 0) return
    const cells = new Set(alight.map(({ i, j }) => `${i},${j}`)),
      player = queries.player.each()[0]?.data.pose.get()
    /** How high the flames stand at (x, y), m: 0 off the burning cells, and on a road that runs through one. */
    const flames = (x: number, y: number): number => {
      if (!cells.has(`${Math.floor(x / FIRE_CELL)},${Math.floor(y / FIRE_CELL)}`)) return 0
      const surface = surfaceAt(x, y)
      return surface === "grass" || surface === "leaves" ? flamesAt(x, y) : 0
    }

    for (const { entity, data } of queries.people.each()) {
      const { x, y } = data.pose.get(),
        high = flames(x, y)
      if (high === 0 || !onGround(x, y, data.footing.get().z)) continue
      const damage = Math.ceil(SCORCH.health * high * TURN),
        fighter = hurt(data.fighter.value() ?? UNHURT, damage, step, resources.gunplay.get())
      commands.insert(entity, [Fighter, fighter])
      if (fighter.health === 0)
        commands.insert(entity, [Down, { until: step }], [Dead, { since: step }])
    }

    for (const { data } of queries.walkers.each()) {
      const ped = data.ped.get(),
        at = data.pose.get()
      // Already running: it keeps its way, or between two fires it would turn on the spot.
      if (ped.mood === "flee") continue
      let from: Vec2.Vec2 | undefined,
        least: number = SCORCH.scare
      for (const { i, j } of alight) {
        const middle = { x: middleOf(i), y: middleOf(j) },
          far = Vec2.distance(middle, at)
        if (far < least) {
          least = far
          from = middle
        }
      }
      if (from === undefined) continue
      const until = step + Clock.steps(FLEE_TIME)
      data.ped.set({ mood: "flee", until, blocked: 0, fx: from.x, fy: from.y })
      data.route.set(runFrom(data.route.get(), at, from))
    }

    for (const { data } of queries.vehicles.each()) {
      const pose = data.pose.get(),
        damage = data.damage.get()
      if (destroyed(damage.amount) || !inReach(pose, player)) continue
      const half = VEHICLES[data.vehicle.get().model].length / 2
      let high = 0
      for (const k of ALONG)
        high += flames(
          pose.x + k * half * Ops.cos(pose.angle),
          pose.y + k * half * Ops.sin(pose.angle),
        )
      if (high === 0 || !onGround(pose.x, pose.y, data.chassis.get().z)) continue
      const more = (SCORCH.damage * high * TURN) / ALONG.length
      data.damage.set({ ...damage, amount: Math.min(STAGE_FROM.destroyed, damage.amount + more) })
    }
  },
)
