/**
 * Entity drafts shared by the systems that spawn: parked and traffic
 * vehicles, pedestrians and animals, and random looks for the people and
 * paint for the cars. Every draft sets PrevPose = Pose so the first
 * rendered frame does not smear, and every person and animal comes with
 * its footing.
 *
 * @module spawning
 */
import { Ops, type Random } from "@typeonce/ritmo-math"

import { settle } from "./chassis.ts"
import { UNDAMAGED } from "./damage.ts"
import { gearFor } from "./drivetrain.ts"
import { firstFooting } from "./footing.ts"
import { groundZ, roadLevel } from "./map/ground.ts"
import { graph } from "./map/index.ts"
import { ELDERS, lookOf } from "./population/looks.ts"
import { type Step } from "./route.ts"
import {
  Animal,
  type AnimalValue,
  Autopilot,
  CarInput,
  Chassis,
  type ChassisValue,
  Damage,
  Footing,
  Game,
  type Look,
  type Mood,
  Motion,
  Pedestrian,
  Person,
  Pose,
  type PoseValue,
  PrevPose,
  Roam,
  Route,
  type RouteValue,
  Traffic,
  Vehicle,
} from "./schema.ts"
import { type Kind, type VehicleModel, VEHICLES } from "./vehicles.ts"

/** A random grown-up's look (an adult or an elder, as many as live here): a driver, someone out alone. */
export const randomLook = (random: Random.Random): Look =>
  lookOf(random, random.next() < ELDERS ? "elder" : "adult")

/**
 * Civilian paints (sRGB hex) and their shares, %: grey (with silver), white and black as Carvago's
 * study of Italy's used cars counts them (25.7%, 24.2% and 21.5%), the rest estimates.
 */
const PAINTS = [
  [0x74746f, 16], // grey
  [0xb5b8b8, 10], // silver
  [0xf2efe6, 24], // white
  [0x1f1f22, 21], // black
  [0x1d2b4f, 10], // blue
  [0xb8312b, 8], // red
  [0x3d6155, 3], // green
  [0x8db4b0, 3], // teal
  [0xd4a85e, 3], // beige
  [0x4a3222, 2], // brown
] as const

/** A paint (sRGB hex) and its share, %. */
type Paint = readonly [color: number, share: number]

/**
 * Van paints and their shares, %: white and silver as the UK's light goods vehicles counted them in 2011 and 2013 (57% and 11%;
 * no Italian count is published), the rest estimates.
 */
const VAN_PAINTS = [
  [0xf2efe6, 57], // white
  [0xb5b8b8, 11], // silver
  [0x74746f, 12], // grey
  [0x1d2b4f, 8], // blue
  [0x1f1f22, 6], // black
  [0xb8312b, 4], // red
  [0x3d6155, 2], // green
] as const

/**
 * Tractor paints and their shares, %: its maker's colour, estimates of the makes in Lunigiana's
 * yards (New Holland's and Landini's blue, John Deere's, Deutz-Fahr's and Fendt's green, Massey
 * Ferguson's, Case IH's and the old Fiats' red, Kubota's and Antonio Carraro's orange).
 */
const TRACTOR_PAINTS = [
  [0x1f4f9a, 35], // blue
  [0x3f7a35, 30], // green
  [0xa8231d, 20], // red
  [0xe0731c, 15], // orange
] as const

/** Bus paints and their shares, %: a plain livery of no real operator, white most, estimates. */
const BUS_PAINTS = [
  [0xf2efe6, 70], // white
  [0xb5b8b8, 20], // silver
  [0xe3d3ad, 10], // cream
] as const

/** The paints of the kinds that have their own: any other kind takes the cars'. */
const PAINTS_OF: Partial<Record<Kind, readonly [Paint, ...Array<Paint>]>> = {
  van: VAN_PAINTS,
  tractor: TRACTOR_PAINTS,
  bus: BUS_PAINTS,
}

/** A random civilian paint colour for `model`, by its share: from its kind's paints (`PAINTS_OF`), else the cars' (one draw). */
export const randomColor = (random: Random.Random, model: VehicleModel): number => {
  const paints = PAINTS_OF[VEHICLES[model].kind] ?? PAINTS
  return (random.weighted(paints, ([, share]) => share) ?? paints[0])[0]
}

/** A vehicle at rest at `pose` on `chassis` (settled on the ground there unless given): no driver, handbrake on. */
export const parkedCar = (
  model: VehicleModel,
  color: number,
  pose: PoseValue,
  chassis: ChassisValue = settle(model, pose),
) =>
  Game.Command.spawn(
    [Vehicle, { model, color }],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: 0, vy: 0, spin: 0 }],
    [CarInput, { throttle: 0, steer: 0, handbrake: true }],
    [Chassis, chassis],
    [Damage, UNDAMAGED],
  )

/**
 * A vehicle of `model` on its springs at `pose`, rolling at `speed` (m/s) along its heading, in the gear for that speed: on the
 * level `level` (m a.s.l., its road's: a deck, a tunnel's floor), or at grade.
 */
export const rollingChassis = (
  model: VehicleModel,
  pose: PoseValue,
  speed: number,
  level?: number,
) => ({
  ...settle(model, pose, level === undefined ? undefined : (x, y) => groundZ(x, y, level)),
  gear: gearFor(VEHICLES[model], speed),
})

/** An AI vehicle on `edge` (travelled a -> b when `forward`) moving at `speed` along its heading. */
export const trafficCar = (
  model: VehicleModel,
  color: number,
  pose: PoseValue,
  speed: number,
  route: RouteValue,
  next: Step,
) =>
  Game.Command.spawn(
    [Vehicle, { model, color }],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: Ops.cos(pose.angle) * speed, vy: Ops.sin(pose.angle) * speed, spin: 0 }],
    [CarInput, { throttle: 0, steer: 0, handbrake: false }],
    [
      Chassis,
      rollingChassis(model, pose, speed, roadLevel(graph.edgeRoad(route.edge), pose.x, pose.y)),
    ],
    [Damage, UNDAMAGED],
    [Traffic, {}],
    [Route, route],
    [
      Autopilot,
      {
        next: next.edge,
        nextForward: next.forward,
        stuck: 0,
        reverseUntil: 0,
        tries: 0,
        turning: 0,
        stop: -1,
        leaves: 0,
      },
    ],
  )

/**
 * An animal of `species` standing at `pose`, at home there, on `footing` (m a.s.l.; the terrain's level when omitted: a dog on
 * a lead takes its walker's way's, a deck's or a tunnel's floor, as `firstFooting` gives it).
 */
export const animal = (
  look: AnimalValue,
  pose: PoseValue,
  footing = firstFooting(pose.x, pose.y),
) =>
  Game.Command.spawn(
    [Animal, look],
    [Roam, { mood: "idle", until: 0, hx: pose.x, hy: pose.y, tx: pose.x, ty: pose.y }],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: 0, vy: 0, spin: 0 }],
    [Footing, { z: footing }],
  )

/**
 * A pedestrian on `route` in `mood` until step `until`, about the point (fx, fy) (see `Pedestrian`), standing on `footing` (m
 * a.s.l.; their first footing on `route`'s level when omitted).
 */
export const pedestrian = (
  look: Look,
  pose: PoseValue,
  route: RouteValue,
  mood: { readonly mood: Mood; readonly until: number; readonly fx: number; readonly fy: number },
  footing = firstFooting(pose.x, pose.y, route),
) =>
  Game.Command.spawn(
    [Pedestrian, { ...mood, blocked: 0 }],
    [Person, look],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: 0, vy: 0, spin: 0 }],
    [Route, route],
    [Footing, { z: footing }],
  )
