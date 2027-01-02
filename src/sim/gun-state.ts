/**
 * The guns' saved state, and the event a shot is told by. Their own module for its size; the rest of
 * the sim takes them from `schema.ts`.
 *
 * @module gun-state
 */
import { Descriptor, Schema } from "@typeonce/ritmo"
import { Random } from "@typeonce/ritmo-math"
import * as v from "valibot"

import { type Gun, GUN_KEYS } from "./guns.ts"
import type { Ray } from "./shots.ts"

const finite = v.pipe(v.number(), v.finite())
const integer = v.pipe(v.number(), v.safeInteger())
type Component = Parameters<typeof Schema.requires>[0]

/**
 * The gun the player carries, the rounds in its magazine and in stock beside it, whether it is drawn or they go hands free, and
 * the step of its last `shot`, long past when there is none. Absent in a game without guns.
 */
export const Guns = Descriptor.ConstructedComponent(
  v.object({
    gun: v.picklist(GUN_KEYS),
    rounds: integer,
    stock: integer,
    drawn: v.boolean(),
    shot: integer,
  }),
)("Lunigiana/Guns")
/** A Guns value. */
export type GunsValue = Descriptor.Descriptor.Value<typeof Guns>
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
/**
 * A trigger was pulled this step and `gun` fired: who by (`shooter`, an entity id), from where (x, y, and the muzzle's z m a.s.l.),
 * and where each of its bullets ended and on what (`rays`), at simulation `step`. Not saved; the render draws the flash, the streaks and the marks.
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
    components: { Guns, Aiming },
    resources: { GunRng, Gunplay },
    events: { Shot },
    requires: [Schema.requires(Guns, player), Schema.requires(Aiming, Guns)],
  })
