/**
 * A player on Via Cesare Battisti given guns, for the tests of carrying them.
 *
 * @module sim/__tests__/armoury
 */
import type { Gun } from "../guns.ts"
import { GiveGun } from "../index.ts"
import { play } from "./shooter.ts"

/** A game (`play`) in which the player is given `guns`, all in the first step, in that order. */
export const armed = (guns: ReadonlyArray<Gun>, ...args: Parameters<typeof play>) => {
  const game = play(...args)
  for (const gun of guns) game.runtime.send(GiveGun, { gun })
  return game
}
