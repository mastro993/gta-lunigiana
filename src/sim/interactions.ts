import { Vec2 } from "@typeonce/ritmo-math"

import { crossesAny, wallsAlong } from "./body.ts"
import type { Breach } from "./breaches.ts"
import { onOneLevel } from "./one-level.ts"

/** Close enough to grab a person and connect cleanly to their body, m. */
export const GRAB_REACH = 1.6
/** Close enough to be heard speaking an insult, m. */
export const INSULT_REACH = 3.5

/** A committed combat move blocks a grab, except the recovery phase after a strike landed. */
export const combatBlocksGrab = (move: { readonly _tag: string } | undefined): boolean =>
  move !== undefined && move._tag !== "recovery"

interface PersonInReach {
  readonly x: number
  readonly y: number
  readonly ground: number
}

/**
 * The nearest person to `at` within `reach`, on its footing level and with no walk wall between.
 * The interaction systems and the HUD's `PlayerView` both use this answer.
 */
export const personInReach = <T>(
  at: Vec2.Vec2,
  ground: number,
  people: ReadonlyArray<T>,
  bodyOf: (person: T) => PersonInReach,
  reach = GRAB_REACH,
  breaches?: ReadonlyArray<Breach>,
): T | undefined => {
  let best = reach
  let found: T | undefined
  for (const person of people) {
    const body = bodyOf(person)
    const gap = Vec2.distance(at, body)
    if (gap > best || !onOneLevel(ground, body.ground)) continue
    if (
      crossesAny(
        wallsAlong("walk", at.x, at.y, body.x - at.x, body.y - at.y, 0.5, ground, breaches),
        at,
        body,
      )
    )
      continue
    best = gap
    found = person
  }
  return found
}
