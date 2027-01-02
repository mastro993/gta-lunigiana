/**
 * The guns the player carries: two small ones in slots 1 and 2, two long ones in 3 and 4, and a stock
 * of ammunition for each class. Pure functions of the saved `Guns` value: switching, the wheel and
 * taking a gun.
 *
 * @module carried
 */
import { Ops } from "@typeonce/ritmo-math"

import type { GunsValue, Slot, Slots } from "./gun-state.ts"
import { type Gun, GUN_CLASSES, GUNS, LONG_AGO } from "./guns.ts"

/** No gun in hand, as `held` says it, and as the wheel offers it. */
export const HANDS = -1
/** The wheel's places, clockwise from the top: the four slots and hands free. */
export const WHEEL = [0, 1, 2, 3, HANDS] as const
/** The slots of each size. */
const SLOTS = { small: [0, 1], long: [2, 3] } as const
/** A stick leaning less than this far points at nothing on the wheel. */
const LEANS = 0.5

/** A new game's guns: a loaded Basco 92 in hand with two magazines beside it. */
export const FIRST_GUNS: GunsValue = {
  slots: [{ gun: "basco92", rounds: GUNS.basco92.magazine }, null, null, null],
  held: 0,
  last: HANDS,
  stock: { pistol: 2 * GUNS.basco92.magazine, shotgun: 0, lmg: 0 },
  shot: LONG_AGO,
  wheel: null,
}

/** `slots` with `slot` put at `at`. */
export const withSlot = (slots: Slots, at: number, slot: Slot): Slots =>
  slots.map((was, i) => (i === at ? slot : was)) as unknown as Slots

/** The gun in hand, or, hands free, the one held before: there is always one. */
export const inHand = ({ slots, held, last }: GunsValue) => slots[held === HANDS ? last : held]!

/** `guns` with `to` in hand, a slot or `HANDS`; as they were for an empty slot, or for what is held already. */
export const switched = (guns: GunsValue, to: number): GunsValue =>
  to === guns.held || (to !== HANDS && guns.slots[to] === null)
    ? guns
    : { ...guns, held: to, last: guns.held }

/** The next (`by` 1) or the previous (−1) of hands free and the filled slots. */
export const stepped = (guns: GunsValue, by: 1 | -1): GunsValue => {
  const filled = [HANDS, ...[0, 1, 2, 3].filter((slot) => guns.slots[slot] !== null)]
  return switched(guns, filled[(filled.indexOf(guns.held) + by + filled.length) % filled.length]!)
}

/** What a stick leaning (x right, y down) points at on the wheel; null at rest, or toward an empty slot. */
export const pointed = (
  guns: GunsValue,
  { x, y }: { readonly x: number; readonly y: number },
): number | null => {
  if (x * x + y * y < LEANS * LEANS) return null
  const turns = Ops.atan2(x, -y) / (2 * Math.PI),
    at = WHEEL[Math.round((turns + 1) * WHEEL.length) % WHEEL.length]!
  return at === HANDS || guns.slots[at] !== null ? at : null
}

/**
 * `guns` once `gun` is taken, loaded, with `spare` rounds beside it: into a free slot of its size, or, with both full, in place
 * of the gun in hand if it is of that size, else of the first of that size. The gun replaced and its loaded rounds are gone
 * (until guns can be dropped, #419). The spare rounds go to the class's stock, up to its ceiling.
 */
export const taken = (guns: GunsValue, gun: Gun, spare: number): GunsValue => {
  const { magazine, class: gunClass } = GUNS[gun],
    { size, stock } = GUN_CLASSES[gunClass],
    of: ReadonlyArray<number> = SLOTS[size],
    at =
      of.find((slot) => guns.slots[slot] === null) ?? (of.includes(guns.held) ? guns.held : of[0]!)
  return {
    ...guns,
    slots: withSlot(guns.slots, at, { gun, rounds: magazine }),
    stock: { ...guns.stock, [gunClass]: Math.min(stock, guns.stock[gunClass] + spare) },
  }
}
