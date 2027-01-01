/**
 * How hard a driver takes its vehicle: the speed a curve allows and the roll it fears.
 *
 * @module systems/comfort
 */
import { Ops } from "@typeonce/ritmo-math"

import { GRAVITY, rigFor, RIGS } from "../chassis.ts"
import { type HandlingValue, REAL_HANDLING } from "../handling.ts"
import type { ChassisValue } from "../schema.ts"
import type { VehicleModel } from "../vehicles.ts"
import { steerLimit } from "./physics.ts"

/**
 * AI drivers keep their sideways acceleration under this (m/s²), or under this share of what would
 * tip their vehicle over (the Ape, the laden truck): they slow for the curve they are steering.
 */
const COMFORT = 3.5
const COMFORT_TIP = 0.45
/**
 * Rolled sideways more than this share of its tipping angle (the Ape ≈ 14°, the laden truck ≈ 16°, a
 * Panda ≈ 26°), a wheel up a bank or the road falling away to one side, a driver brakes, and once
 * stopped holds the handbrake with the wheel straight, rather than tip over; stuck there, it backs off.
 */
const LEANING = 0.5

/**
 * The fastest an AI driver takes the curve it steers with `steer` at `speed` (m/s): its sideways acceleration within comfort. The
 * wheels turn as far as the physics turns them under `handling` on ground leaving `weather` of the dry grip; the comfort is the
 * vehicle's real one, scaled by that share too.
 */
export const comfortSpeed = (
  model: VehicleModel,
  steer: number,
  speed: number,
  handling: HandlingValue = REAL_HANDLING,
  weather = 1,
): number => {
  const rig = RIGS[model],
    wheel = Math.abs(steer) * steerLimit(rigFor(model, handling), Math.abs(speed), weather)
  return wheel < 1e-3
    ? Number.MAX_VALUE
    : Math.sqrt(
        (Math.min(COMFORT, COMFORT_TIP * rig.tipping * GRAVITY) * weather * rig.wheelbase) /
          Ops.tan(wheel),
      )
}

/** Whether a vehicle rolls far enough over to fear tipping (a wheel up a bank, down a stream's edge). */
export const leans = (model: VehicleModel, chassis: Pick<ChassisValue, "roll">): boolean =>
  Math.abs(chassis.roll) > LEANING * Ops.atan(RIGS[model].tipping)
