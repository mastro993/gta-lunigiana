import { Clock } from "@typeonce/ritmo"
import { Ops, type Vec2 } from "@typeonce/ritmo-math"

import { forwardSpeed } from "./body.ts"
import { HANDS, inHand } from "./carried.ts"
import { type Gun, GUNS } from "./guns.ts"
import { combatBlocksGrab, GRAB_REACH, INSULT_REACH, personInReach } from "./interactions.ts"
import { boardingAt } from "./rail/boarding.ts"
import { TRAINS } from "./rail/models.ts"
import {
  Aiming,
  type AimingValue,
  CarInput,
  BodyDrag,
  Chassis,
  Damage,
  CombatMove,
  Dead,
  Down,
  Driving,
  Fighter,
  Footing,
  FULL_HEALTH,
  Game,
  GameClock,
  Guns,
  type GunsValue,
  Handling,
  Input,
  Motion,
  Pedestrian,
  Player,
  Pose,
  type PoseValue,
  PrevPose,
  Rivers,
  Stolen,
  Time,
  Traffic,
  Train,
  TrainMotion,
  TrainRun,
  Vehicle,
  View,
  Weather,
  type WeatherValue,
  Breaches,
} from "./schema.ts"
import { type RomeTime, romeTime } from "./sky/calendar.ts"
import { spreadOf } from "./spread.ts"
import { WASTED } from "./systems/explosions.ts"
import { VEHICLES, type VehicleModel } from "./vehicles.ts"
import { FLOW, specificDischarge } from "./water/flow.ts"

/**
 * The player's guns as the host shows them: the one in hand, or held before when they go hands free, its `name`, its rounds in
 * the magazine and in stock, whether it is `drawn`; what is in each of the four `slots`, the one `held` (−1 hands free) and,
 * while the wheel of guns is open, what the gamepad has picked on it.
 */
export interface GunViewModel {
  readonly gun: Gun
  readonly name: string
  readonly rounds: number
  readonly stock: number
  readonly drawn: boolean
  readonly reloading: boolean
  /** Whether it loads shell by shell, its rounds then counted as they go in. */
  readonly shells: boolean
  readonly slots: ReadonlyArray<{ readonly gun: Gun; readonly name: string } | null>
  readonly held: number
  readonly wheel?: { readonly pick: number | null }
  /**
   * Where it points, while it can be used: the crosshair's place on the `ground` (m a.s.l.), whether that is as far as the gun
   * reaches (`far`), the spread's radius there, m, whether the player `holds` the gun up, and whether a `person` stands in it.
   */
  readonly aim?: {
    readonly x: number
    readonly y: number
    readonly ground: number
    readonly far: boolean
    readonly radius: number
    readonly holds: boolean
    readonly person: boolean
  }
}

/** Plain view data for the camera and HUD. */
export interface PlayerViewModel {
  /** Player pose at the start and end of the last step (lerp with the frame alpha). */
  readonly prev: PoseValue
  readonly pose: PoseValue
  /** Player velocity, m/s (the vehicle's while driving; zero on the step they get in or out). */
  readonly velocity: Vec2.Vec2
  readonly mode: "foot" | "driving" | "down" | "dead"
  /** While dead: the steps left before the respawn (`Respawn`) puts the player back at the start, which the host must have the map round by then. */
  readonly respawnIn?: number
  /** Melee health in points, omitted at full health. */
  readonly health?: number
  /** This respawn was caused by a knockout, not a fatal crash or explosion. */
  readonly knockedOut?: true
  /** The vehicle being driven: label, forward speed in m/s (negative when reversing), a car's `model`, and `kind` "train" for a train. */
  readonly vehicle:
    | {
        readonly label: string
        readonly speed: number
        readonly model?: VehicleModel
        readonly kind?: "train"
      }
    | undefined
  /**
   * The player's `Footing`, m a.s.l., where the camera stands: on foot (down or dead too) the ground they stand on, swimming
   * where their feet hang in the water, driving a car
   * the ground under it on its wheels' ground, driving a train the rail head under its active cab (on a rail bridge too, which
   * the map's ground has not). Never the highest level there: after a jump under a bridge, the road, not the deck.
   */
  readonly z: number
  /** The vehicle or train the action key would enter right now, when on foot (not knocked down). */
  readonly nearby:
    | { readonly label: string; readonly occupied: boolean; readonly stolen: boolean }
    | undefined
  /** The nearest person the on-foot interaction buttons can reach, through no walk wall. */
  readonly nearbyPerson:
    | { readonly grab: boolean; readonly down: boolean; readonly dead: boolean }
    | undefined
  /** The player's gun, in a game that has guns. */
  readonly gun?: GunViewModel
  /** The player is physically dragging one NPC. */
  readonly dragging: boolean
  /** Net quarter turns of the view to the left of its home seat (the `View` resource). */
  readonly turns: number
  /** The controls the player used last were a gamepad's: the HUD names its buttons, not the keys. */
  readonly gamepad?: true
}

/** The ring is the spread's width where the crosshair is, m, a bullet going at most that far to either side of it. */
const gunView = (
  guns: GunsValue,
  aiming: AimingValue | undefined,
  me: PoseValue,
  speed: number,
  health: number,
): GunViewModel => {
  const { gun, rounds } = inHand(guns),
    spec = GUNS[gun],
    shown = {
      gun,
      name: spec.name,
      rounds,
      stock: guns.stock[spec.class],
      drawn: guns.held !== HANDS,
      reloading: (aiming?.reload ?? 0) > 0,
      shells: spec.shells,
      slots: guns.slots.map((slot) =>
        slot === null ? null : { gun: slot.gun, name: GUNS[slot.gun].name },
      ),
      held: guns.held,
      ...(guns.wheel === null ? {} : { wheel: { pick: guns.wheel.pick } }),
    }
  if (aiming === undefined) return shown
  const { x, y, ground, holds, person, raised, heat } = aiming,
    away = Ops.hypot(x - me.x, y - me.y),
    spread = spreadOf(gun, { raised, heat, speed, health })
  return {
    ...shown,
    aim: {
      x,
      y,
      ground,
      far: away > spec.range - 0.1,
      radius: Ops.tan((spread * Math.PI) / 180) * away,
      holds,
      person,
    },
  }
}

/** The one projection the host reads for the camera and HUD. */
export const PlayerView = Game.Inspector(
  "Lunigiana/PlayerView",
  {
    queries: {
      player: Game.Query({
        selection: {
          prev: Game.Query.read(PrevPose),
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          driving: Game.Query.optional(Driving),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          combat: Game.Query.optional(CombatMove),
          fighter: Game.Query.optional(Fighter),
          footing: Game.Query.read(Footing),
          drag: Game.Query.optional(BodyDrag),
          guns: Game.Query.optional(Guns),
          aiming: Game.Query.optional(Aiming),
        },
        with: [Player],
      }),
      vehicles: Game.Query({
        selection: {
          vehicle: Game.Query.read(Vehicle),
          pose: Game.Query.read(Pose),
          chassis: Game.Query.read(Chassis),
          damage: Game.Query.read(Damage),
          motion: Game.Query.read(Motion),
          traffic: Game.Query.optional(Traffic),
          stolen: Game.Query.optional(Stolen),
        },
        with: [CarInput],
      }),
      trains: Game.Query({
        selection: {
          train: Game.Query.read(Train),
          motion: Game.Query.read(TrainMotion),
          run: Game.Query.optional(TrainRun),
          stolen: Game.Query.optional(Stolen),
        },
        with: [CarInput],
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          combat: Game.Query.optional(CombatMove),
        },
        with: [Pedestrian],
      }),
    },
    resources: {
      view: Game.System.readResource(View),
      time: Game.System.readResource(Time),
      breaches: Game.System.readResource(Breaches),
      input: Game.System.readResource(Input),
    },
  },
  ({ queries, resources }): PlayerViewModel | undefined => {
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return undefined
    const { data } = found.value
    const pose = data.pose.get()
    const motion = data.motion.get()
    const driving = data.driving.value()
    const dead = data.dead.value()
    const health = data.fighter.value()?.health ?? FULL_HEALTH
    const car = driving === undefined ? undefined : queries.vehicles.getHandle(driving.vehicle)
    const train =
      driving === undefined || car?.ok === true
        ? undefined
        : queries.trains.getHandle(driving.vehicle)
    const driven =
      train?.ok === true
        ? { motion: train.value.data.motion.get(), model: train.value.data.train.get().model }
        : undefined
    const vehicle =
      car?.ok === true
        ? {
            label: VEHICLES[car.value.data.vehicle.get().model].label,
            speed: forwardSpeed(car.value.data.motion.get(), car.value.data.pose.get().angle),
            model: car.value.data.vehicle.get().model,
          }
        : driven === undefined
          ? undefined
          : {
              label: TRAINS[driven.model].label,
              // 0 − v, not −v: a standing train reads 0, not −0.
              speed: driven.motion.facing > 0 ? driven.motion.v : 0 - driven.motion.v,
              kind: "train" as const,
            }
    const { z } = data.footing.get()
    const near =
      driving !== undefined || data.down.present
        ? undefined
        : boardingAt(
            pose,
            z,
            queries.vehicles.each(),
            ({ data: v }) => ({
              model: v.vehicle.get().model,
              pose: v.pose.get(),
              chassis: v.chassis.get(),
              damage: v.damage.get(),
            }),
            queries.trains.each(),
            ({ data: t }) => ({ motion: t.motion.get(), model: t.train.get().model }),
            resources.breaches.get(),
          )
    const canInteract =
      driving === undefined &&
      !data.down.present &&
      !data.dead.present &&
      !combatBlocksGrab(data.combat.value())
    const grabbable = canInteract
      ? personInReach(
          pose,
          z,
          queries.people
            .each()
            .filter(
              ({ data }) =>
                data.dead.present || (data.down.present && !combatBlocksGrab(data.combat.value())),
            ),
          ({ data: person }) => ({
            ...person.pose.get(),
            ground: person.footing.get().z,
          }),
          GRAB_REACH,
          resources.breaches.get(),
        )
      : undefined
    const person =
      driving !== undefined || data.down.present || data.dead.present || data.combat.present
        ? undefined
        : personInReach(
            pose,
            z,
            queries.people
              .each()
              .filter(
                ({ data }) => !data.combat.present && !data.down.present && !data.dead.present,
              ),
            ({ data: person }) => ({
              ...person.pose.get(),
              ground: person.footing.get().z,
            }),
            INSULT_REACH,
            resources.breaches.get(),
          )
    const interactionPerson = grabbable ?? person
    const guns = data.guns.value(),
      aiming = data.aiming.value()
    return {
      prev: data.prev.get(),
      pose,
      velocity: { x: motion.vx, y: motion.vy },
      mode:
        driving === undefined
          ? data.dead.present
            ? "dead"
            : data.down.present
              ? "down"
              : "foot"
          : "driving",
      ...(dead === undefined
        ? {}
        : {
            respawnIn: Math.max(0, dead.since + Clock.steps(WASTED) - resources.time.get().step),
          }),
      ...(health < FULL_HEALTH ? { health } : {}),
      ...(dead !== undefined && data.combat.value()?._tag === "fall" ? { knockedOut: true } : {}),
      vehicle,
      z,
      nearby:
        near === undefined
          ? undefined
          : near.kind === "vehicle"
            ? {
                label: VEHICLES[near.vehicle.data.vehicle.get().model].label,
                occupied: near.vehicle.data.traffic.present,
                stolen: near.vehicle.data.stolen.present,
              }
            : {
                label: TRAINS[near.train.data.train.get().model].label,
                occupied: near.train.data.run.present,
                stolen: near.train.data.stolen.present,
              },
      nearbyPerson:
        interactionPerson === undefined
          ? undefined
          : {
              grab: grabbable !== undefined,
              down: interactionPerson.data.down.present,
              dead: interactionPerson.data.dead.present,
            },
      dragging: data.drag.present,
      ...(guns === undefined
        ? {}
        : { gun: gunView(guns, aiming, pose, Ops.hypot(motion.vx, motion.vy), health) }),
      turns: resources.view.get().turns,
      ...(resources.input.get().lastUsed === "gamepad" ? { gamepad: true } : {}),
    }
  },
)

/** The handling knobs' current values, for the host's handling store (the settings and the dev debug menu). */
export const HandlingView = Game.Inspector(
  "Lunigiana/HandlingView",
  {
    resources: { handling: Game.System.readResource(Handling) },
  },
  ({ resources }) => resources.handling.get(),
)

/** The game clock, the weather and the rivers, as plain data for the render's sky, the audio, the HUD clock and the dev debug menu. */
export interface SkyViewModel {
  /** Game time (Unix UTC seconds) and game seconds per step: the sky moves smoothly drawn at `seconds + alpha · rate`. */
  readonly seconds: number
  readonly rate: number
  /** The Europe/Rome wall clock at `seconds`. */
  readonly local: RomeTime
  /** The `Weather` resource: the sky module's pure functions (`conditionsAt`, `fogLayers`, `windAt`, `sunAt`…) take it. */
  readonly weather: WeatherValue
  /** What the rivers carry, m³/s per km² of catchment: `waterAt` and `channelOf` turn it into the water's depth and current. */
  readonly flow: number
}

/** The sky the host draws, plays and shows: the clock, Rome's wall clock, the weather and what the rivers carry. */
export const SkyView = Game.Inspector(
  "Lunigiana/SkyView",
  {
    resources: {
      clock: Game.System.readResource(GameClock),
      weather: Game.System.readResource(Weather),
      rivers: Game.System.readResource(Rivers),
    },
  },
  ({ resources }): SkyViewModel => {
    const { seconds, rate } = resources.clock.get()
    return {
      seconds,
      rate,
      local: romeTime(seconds),
      weather: resources.weather.get(),
      flow: specificDischarge(resources.rivers.get(), FLOW),
    }
  },
)

/** The gaps in the fences and hedges and the trees the blasts felled, for the renderer: the same list until one is made or mended; and the step they stand at. */
export const BreachesView = Game.Inspector(
  "Lunigiana/BreachesView",
  {
    resources: {
      breaches: Game.System.readResource(Breaches),
      time: Game.System.readResource(Time),
    },
  },
  ({ resources }) => ({ breaches: resources.breaches.get(), step: resources.time.get().step }),
)

/** The traffic, each vehicle's model and place, for the dev handle `gta.traffic` (the playtest bot's counts). */
export const TrafficView = Game.Inspector(
  "Lunigiana/TrafficView",
  {
    queries: {
      traffic: Game.Query({
        selection: { vehicle: Game.Query.read(Vehicle), pose: Game.Query.read(Pose) },
        with: [Traffic],
      }),
    },
  },
  ({ queries }) =>
    queries.traffic.each().map(({ data }) => {
      const { x, y } = data.pose.get()
      return { model: data.vehicle.get().model, x, y }
    }),
)
