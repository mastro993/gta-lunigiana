/**
 * Health: what a blow, a flame or a bullet takes from someone, and how the player's comes back.
 *
 * @module health
 */
import type { Descriptor } from "@typeonce/ritmo"
import type { Vec2 } from "@typeonce/ritmo-math"

import { type Fighter, FULL_HEALTH, type RoamValue, STEP } from "./schema.ts"

/** A Fighter value. */
type FighterValue = Descriptor.Descriptor.Value<typeof Fighter>

/** Someone nobody has hurt, and who has struck nobody: the `Fighter` of whoever has none. */
export const UNHURT = { health: FULL_HEALTH, next: "left" } as const satisfies FighterValue

/** `fighter` once `damage` is taken from them at `step`, which is kept only in a game where health comes back (`Gunplay`). */
export const hurt = (
  fighter: FighterValue,
  damage: number,
  step: number,
  heals: boolean,
): FighterValue => ({
  ...fighter,
  health: Math.max(0, fighter.health - damage),
  ...(heals ? { hit: step } : {}),
})

/** A struck or shot animal runs for this many steps (4 s). */
const BOLTS = 4 * STEP.hz
/** How an animal that `roam`s runs from `attacker`, who hurt it at `step`. */
export const boltFrom = (roam: RoamValue, attacker: Vec2.Vec2, step: number): RoamValue => ({
  ...roam,
  mood: "flee",
  until: step + BOLTS,
  tx: attacker.x,
  ty: attacker.y,
})

/** The player's health climbs back to `to` and no further, `rate` points a second, once they have gone `after` s without a hit. */
const HEALS = { after: 10, rate: 5, to: 50 } as const
const WAIT = HEALS.after * STEP.hz
const EVERY = STEP.hz / HEALS.rate

/** Whether the health of `fighter` climbs by a point at `step`. */
export const heals = ({ health, hit }: FighterValue, step: number): boolean =>
  hit !== undefined &&
  health > 0 &&
  health < HEALS.to &&
  step - hit >= WAIT &&
  (step - hit - WAIT) % EVERY === 0
