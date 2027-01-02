/**
 * The guns' saved state, and the event a shot is told by. Their own module for its size; the rest of
 * the sim takes them from `schema.ts`.
 *
 * @module gun-state
 */
import { Descriptor, Schema } from "@typeonce/ritmo"
import { Random } from "@typeonce/ritmo-math"
import * as v from "valibot"

import { type Gun, type GunClass, GUN_KEYS } from "./guns.ts"
import type { Ray } from "./shots.ts"

const finite = v.pipe(v.number(), v.finite())
const integer = v.pipe(v.number(), v.safeInteger())
type Component = Parameters<typeof Schema.requires>[0]

/** One slot's gun and the rounds in its magazine. */
const slot = v.nullable(v.object({ gun: v.picklist(GUN_KEYS), rounds: integer }))
/** A slot's index, or −1 for hands free. */
const held = v.pipe(integer, v.minValue(-1), v.maxValue(3))
/**
 * The guns the player carries (carried.ts): the four `slots`, small guns in the first two and long ones in the last two; the
 * slot in hand (`held`, −1 hands free) and the one held before it (`last`); each class's `stock` of rounds; the step of the
 * last `shot`, long past when there is none; and the `wheel`, while it is open: since which step, whether the gamepad's
 * button holds it open or a tap did (`by`), and what the gamepad's stick has picked on it; and the aim's `lock`, from the
 * pad's wheel opening until the stick may aim again: the way the gun points meanwhile (`toward`, rad) and how the stick
 * leaned as the wheel opened (`lean`, null once it has moved), and whether it has since `sprung` back near the middle.
 * Absent in a game without guns.
 */
export const Guns = Descriptor.ConstructedComponent(
  v.object({
    slots: v.tuple([slot, slot, slot, slot]),
    held,
    last: held,
    stock: v.object({
      pistol: integer,
      revolver: integer,
      smg: integer,
      shotgun: integer,
      assault: integer,
      tactical: integer,
      sniper: integer,
      lmg: integer,
      launcher: integer,
    } satisfies Record<GunClass, typeof integer>),
    shot: integer,
    wheel: v.nullable(
      v.object({ since: integer, by: v.picklist(["pad", "touch"]), pick: v.nullable(held) }),
    ),
    lock: v.nullable(
      v.object({
        toward: finite,
        lean: v.nullable(v.object({ x: finite, y: finite })),
        sprung: v.boolean(),
      }),
    ),
  }),
)("Lunigiana/Guns")
/** A Guns value. */
export type GunsValue = Readonly<Omit<Descriptor.Descriptor.Value<typeof Guns>, "slots">> & {
  readonly slots: Slots
}
/** The aim held while the pad's stick picks on the wheel. */
export type AimLock = NonNullable<GunsValue["lock"]>
/** What one slot holds. */
export type Slot = Readonly<v.InferOutput<typeof slot>>
/** The four slots. */
export type Slots = readonly [Slot, Slot, Slot, Slot]
/**
 * The gun in hand, while it can be used (drawn, on foot, out of the water, nobody dragged): how far it is `raised` (0…1) and
 * whether the player `holds` it up; the spread's `heat`, degrees the shots, the hits taken and the swings have opened it by, and
 * how fast the aim has been `swing`ing, degrees a second (spread.ts); the way it points (`toward`, rad; null until it is first aimed);
 * the step of the last pull of the trigger not yet answered (`pull`, long past when there is none), and the one a reload ends
 * at (`reload`, 0 with none under way); and the crosshair (crosshair.ts): its place (x, y), how high a bullet passes there (`z`)
 * and the `ground` under it, m a.s.l., and whether a `person` stands in it.
 */
export const Aiming = Descriptor.ConstructedComponent(
  v.object({
    raised: finite,
    holds: v.boolean(),
    heat: finite,
    swing: finite,
    toward: v.nullable(finite),
    pull: integer,
    reload: integer,
    x: finite,
    y: finite,
    z: finite,
    ground: finite,
    person: v.boolean(),
  }),
)("Lunigiana/Aiming")
/** An Aiming value. */
export type AimingValue = Descriptor.Descriptor.Value<typeof Aiming>
/** The guns' own random stream (saved), apart from `Rng` so a shot never changes traffic, people or weather. */
export const GunRng = Descriptor.ConstructedResource(Random.codec)("Lunigiana/GunRng")
/** Whether the game has guns (`makeRuntime`'s `gunplay`): without them the player starts with none. Not saved. */
export const Gunplay = Descriptor.TransientResource<boolean>()("Lunigiana/Gunplay")
/** A request to put `gun` in the player's slots, loaded, with two magazines beside it (`gta.gun`, and the tests). Not saved. */
export const GiveGun = Descriptor.Event<{ readonly gun: Gun }>()("Lunigiana/GiveGun")
/**
 * A launcher's round in flight, an entity of its own: it left the muzzle 1.4 m over `x`, `y`, `z` (the ground the shooter stood on) the
 * way `angle` (rad), climbing `climb` m a metre, and has `flown` m of the `range` to where the crosshair was; `aim` is that point, whose
 * vehicle is no cover. `FlyRockets` moves it and bursts it.
 */
export const Rocket = Descriptor.ConstructedComponent(
  v.object({
    x: finite,
    y: finite,
    z: finite,
    angle: finite,
    climb: finite,
    range: finite,
    flown: finite,
    aim: v.object({ x: finite, y: finite }),
  }),
)("Lunigiana/Rocket")
/** A Rocket value. */
export type RocketValue = Descriptor.Descriptor.Value<typeof Rocket>
/**
 * A `rocket` burst this step at (x, y, and z m a.s.l.), on the vehicle `direct` when it struck one. Not saved: `Explode` blows it
 * in the same step.
 */
export const RocketBurst = Descriptor.Event<{
  readonly rocket: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly direct?: number
}>()("Lunigiana/RocketBurst")
/**
 * A trigger was pulled this step and `gun` fired: who by (`shooter`, an entity id), from where (x, y, and the muzzle's z m a.s.l.),
 * and where each of its bullets ended and on what (`rays`; a launcher's is one to where it was aimed, as its round flies on as a
 * `Rocket`), at simulation `step`. Not saved; the render draws the flash, the streaks and the marks.
 */
export const Shot = Descriptor.Event<{
  readonly gun: Gun
  readonly shooter: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly rays: ReadonlyArray<Ray>
  readonly step: number
}>()("Lunigiana/Shot")

/** The guns' descriptors as the game's schema binds them: `player` carries them. */
export const gunFragment = <P extends Component>(player: P) =>
  Schema.fragment({
    components: { Guns, Aiming, Rocket },
    resources: { GunRng, Gunplay },
    events: { GiveGun, Shot, RocketBurst },
    requires: [Schema.requires(Guns, player), Schema.requires(Aiming, Guns)],
  })
