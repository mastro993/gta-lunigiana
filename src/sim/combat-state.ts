/**
 * A fight as it is saved: how hurt a person or an animal is, the strike they throw next, and the move they are in the middle
 * of. Their own module for its size; the rest of the sim takes them from `schema.ts`.
 *
 * @module combat-state
 */
import { Descriptor } from "@typeonce/ritmo"
import * as v from "valibot"

const finite = v.pipe(v.number(), v.finite())
const integer = v.pipe(v.number(), v.safeInteger())

const FISTS = ["left", "right"] as const
const STRIKES = [...FISTS, "heavy", "kick"] as const
/** A committed melee strike. */
export type Strike = (typeof STRIKES)[number]
/** Full health: that of a character nobody has struck or shot and no fire has burnt. */
export const FULL_HEALTH = 100
/**
 * Health, which blows, flames and bullets take, the step of the last `hit` that took any (in a game with guns only, where the player's
 * comes back after it), and the next light strike in the sequence; absent until first used or hurt.
 */
export const Fighter = Descriptor.ConstructedComponent(
  v.object({
    health: v.pipe(integer, v.minValue(0), v.maxValue(FULL_HEALTH)),
    hit: v.optional(integer),
    next: v.picklist([...FISTS, "kickLeft", "kickRight"]),
  }),
)("Lunigiana/Fighter")
const timing = { since: integer, until: integer }
const timed = v.object(timing)
const timedStrike = v.object({ ...timing, kind: v.picklist(STRIKES) })
/** The person's temporary combat phase, timed in fixed simulation steps. */
export const CombatMove = Descriptor.EntityState("Lunigiana/CombatMove", {
  windup: timedStrike,
  recovery: timedStrike,
  guard: timed,
  dodge: timed,
  counter: timed,
  stagger: timed,
  fall: v.object({ ...timing, fx: finite, fy: finite }),
})
/** A CombatMove value. */
export type CombatMoveValue = Descriptor.Descriptor.Value<typeof CombatMove>
