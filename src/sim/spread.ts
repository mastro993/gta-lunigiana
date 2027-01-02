/**
 * How wide a gun's spread is now (GLOSSARY.md), in degrees to either side: what it rests at, and what
 * opens it. Beside it, the steps a gun's timings take.
 *
 * @module spread
 */
import type { Random } from "@typeonce/ritmo-math"

import { type Gun, GUN_CLASSES, GUNS } from "./guns.ts"
import { STEP } from "./schema.ts"
import { WALK_SPEED } from "./tuning.ts"

/** Steps in `seconds` of sim time. */
const steps = (seconds: number): number => Math.round(seconds / STEP.dt)

/**
 * Steps from one shot of `gun` to the next, with `rounds` left in its magazine. A rate that falls between two steps takes
 * turns: the Motosega's 800 a minute is a shot every 4 and 5 steps.
 */
export const shotSteps = (gun: Gun, rounds = 0): number => {
  const each = (60 * STEP.hz) / GUNS[gun].rate
  return Math.floor((rounds + 1) * each) - Math.floor(rounds * each)
}
/** Steps `gun` takes to reload, or to load one shell. */
export const reloadSteps = (gun: Gun): number => steps(GUNS[gun].reload)
/** What `raised` rises by in a step while `gun` comes up, and falls by as it goes down. */
export const raiseStep = (gun: Gun): number => STEP.dt / GUNS[gun].raise

/** After a shot from the hip the body goes on facing the crosshair this many steps (0.5 s). */
export const FACES_SHOT = steps(0.5)

/** The spread closes again this many steps after the last shot (0.12 s). */
const CLOSES_AFTER = steps(0.12)
/** A hit taken opens the spread by this, degrees. */
const HIT = 3
/** Swinging the aim opens the spread from `from` degrees a second on, by up to `most` degrees at twice that. */
const SWING = { from: 180, most: 3 } as const
/** How long the aim's speed is averaged over, s: a pointer moves once a frame, which at 30 frames a second is every other step. */
const SWINGS_OVER = 0.1
/** Under this much health the hands shake, which opens the spread by `by` degrees as long as it lasts. */
const SHAKY = { health: 30, by: 2 } as const

/** Whether the hands of someone with `health` left shake. */
export const shaky = (health: number): boolean => health < SHAKY.health

/** How fast the aim swings, degrees a second, after a step that turned it by `turned` rad, given how fast it `was` swinging. */
export const swung = (was: number, turned: number): number =>
  was + ((Math.abs(turned) * 180) / Math.PI / STEP.dt - was) * (STEP.dt / SWINGS_OVER)

/**
 * What the shots, the hits taken and the swings have opened `gun`'s spread by after one more step,
 * degrees over its resting width: `heat` closes at the gun's pace once `sinceShot` steps have gone by
 * since the last shot, then a hit taken this step adds its own, and swinging the aim at `swing` degrees a
 * second holds it open.
 */
export const cooled = (
  gun: Gun,
  heat: number,
  {
    sinceShot,
    hit,
    swing,
  }: { readonly sinceShot: number; readonly hit: boolean; readonly swing: number },
): number => {
  const { closes, aimed, widest } = GUNS[gun]
  const closed = sinceShot > CLOSES_AFTER ? Math.max(0, heat - closes * STEP.dt) : heat,
    share = Math.max(0, Math.min(1, (swing - SWING.from) / SWING.from))
  return Math.min(widest - aimed, Math.max(closed + (hit ? HIT : 0), share * SWING.most))
}

/** What a shot of `gun` leaves of its spread's `heat`. */
export const heated = (gun: Gun, heat: number): number =>
  Math.min(GUNS[gun].widest - GUNS[gun].aimed, heat + GUNS[gun].opens)

/**
 * `gun`'s spread now, degrees: from the hip's width to the aimed one as it is `raised` (0…1), opened by
 * its `heat` (`cooled`), by moving at `speed` m/s, 1.5° at a walk for a pistol, and by shaking hands,
 * never past its widest.
 */
export const spreadOf = (
  gun: Gun,
  {
    raised,
    heat,
    speed,
    health,
  }: {
    readonly raised: number
    readonly heat: number
    readonly speed: number
    readonly health: number
  },
): number => {
  const { aimed, hip, widest, class: gunClass } = GUNS[gun]
  return Math.min(
    widest,
    hip * (1 - raised) +
      aimed * raised +
      heat +
      (GUN_CLASSES[gunClass].moving * speed) / WALK_SPEED +
      (shaky(health) ? SHAKY.by : 0),
  )
}

/** The way a bullet aimed along `angle` (rad) leaves a gun with this `spread` (degrees): as likely anywhere inside it. */
export const scattered = (random: Random.Random, angle: number, spread: number): number =>
  angle + (random.range(-spread, spread) * Math.PI) / 180
