/**
 * The guns a person carries: a low-poly mesh of each gun (`GUNS`), its grip at the origin and its
 * barrel along +x, held in the hand or slung on the back. In the hand it lies along the forearm, so a
 * pistol hangs at the walker's side and points ahead of who aims, and a long gun is carried across
 * the front. A pistol is drawn larger than life, as the figures' heads are (at its real size it is
 * three texels long); the long guns about their size.
 *
 * @module render/gun-in-hand
 */
import type { Descriptor } from "@typeonce/ritmo"
import { BoxGeometry, type BufferGeometry, Matrix4, Mesh } from "three"

import { inHand } from "../sim/carried.ts"
import { type Gun, GUN_CLASSES, GUNS } from "../sim/guns.ts"
import type { AimingValue, Fighter, GunsValue } from "../sim/index.ts"
import { FACES_SHOT, shaky } from "../sim/spread.ts"
import { actorMaterial, merge, paint } from "./geometry.ts"
import { PALETTE } from "./palette.ts"

/** A box from `min` to `max` (m, x ahead, y up, z right), painted `hex`. */
const block = (
  [x0, y0, z0]: readonly [number, number, number],
  [x1, y1, z1]: readonly [number, number, number],
  hex: number,
): BufferGeometry =>
  paint(
    new BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate(
      (x0 + x1) / 2,
      (y0 + y1) / 2,
      (z0 + z1) / 2,
    ),
    hex,
  )

/**
 * Each gun's mesh. The Basco 92: the slide open at the top as the real one's, the frame under it, the grip raked back. The
 * Schietti 12: its tube under the barrel in a wide ribbed forend, and the stock folded over the top with its hook. The
 * Motosega 42: a long barrel in its jacket, the wooden stock, the belt's box under it and the bipod folded along the barrel.
 */
const SHAPES: Record<Gun, BufferGeometry> = {
  basco92: merge([
    block([-0.06, 0.04, -0.028], [0.26, 0.1, 0.028], PALETTE.canopyGrey),
    block([-0.04, 0, -0.024], [0.2, 0.045, 0.024], PALETTE.outline),
    block([-0.07, -0.13, -0.026], [0.01, 0.01, 0.026], PALETTE.outline),
  ]),
  schietti12: merge([
    block([-0.12, 0.02, -0.04], [0.22, 0.12, 0.04], PALETTE.outline),
    block([0.22, 0.085, -0.022], [0.78, 0.12, 0.022], PALETTE.canopyGrey),
    block([0.22, 0.03, -0.022], [0.68, 0.06, 0.022], PALETTE.canopyGrey),
    block([0.3, 0, -0.05], [0.54, 0.085, 0.05], PALETTE.outline),
    block([-0.08, -0.13, -0.028], [0, 0.02, 0.028], PALETTE.outline),
    block([-0.2, 0.15, -0.025], [0.24, 0.175, 0.025], PALETTE.canopyGrey),
    block([-0.22, 0.07, -0.025], [-0.18, 0.175, 0.025], PALETTE.canopyGrey),
  ]),
  motosega42: merge([
    block([-0.1, 0.02, -0.045], [0.32, 0.13, 0.045], PALETTE.outline),
    block([0.32, 0.05, -0.035], [0.86, 0.12, 0.035], PALETTE.canopyGrey),
    block([0.86, 0.065, -0.022], [0.95, 0.105, 0.022], PALETTE.outline),
    block([-0.42, -0.02, -0.035], [-0.1, 0.1, 0.035], PALETTE.woodBrown),
    block([-0.07, -0.13, -0.028], [0.01, 0.02, 0.028], PALETTE.woodBrown),
    block([0.05, -0.13, -0.09], [0.24, 0.02, 0.09], PALETTE.shutterGreen),
    block([0.5, 0.015, -0.055], [0.84, 0.045, -0.03], PALETTE.outline),
    block([0.5, 0.015, 0.03], [0.84, 0.045, 0.055], PALETTE.outline),
  ]),
}

/** Whether `gun` is a long one, held in both hands and slung on the back when stowed. */
export const isLong = (gun: Gun): boolean => GUN_CLASSES[GUNS[gun].class].size === "long"

/** How far a long gun on the back stands off the spine, m, and the way its barrel points, rad from level: two cross. */
const SLUNG = { off: 0.19, up: [(55 * Math.PI) / 180, (125 * Math.PI) / 180] } as const

/** `gun` slung on the back of a figure `height` m tall, the `at`th of those there (0 or 1). */
export const onBack = (gun: Gun, height: number, at: number): BufferGeometry => {
  const shape = SHAPES[gun].clone()
  shape.computeBoundingBox()
  const { min, max } = shape.boundingBox!
  // Its middle between the shoulders, its length up the back (y–z), the barrel over one shoulder.
  return shape
    .translate(-(min.x + max.x) / 2, 0, 0)
    .rotateY(Math.PI / 2)
    .rotateX(SLUNG.up[at % SLUNG.up.length]!)
    .translate(-SLUNG.off - 0.01 * at, 0.66 * height, 0)
}

/** Where a hand is in its figure's frame, m, and the angle its forearm points at, rad from straight down toward ahead. */
export interface Hand {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly angle: number
}

/** How far shaking hands let the gun drop, as a share of raising it, and how often, rad a second. */
const SHAKE = { by: 0.07, rate: 55 } as const

/** The gun someone has in hand: how far it is raised (0 hanging … 1 held up), and whether their hands shake. */
export interface Armed {
  readonly gun: Gun
  readonly raised: number
  readonly shaky: boolean
}

/** How a `fighter` holds the gun in hand of `guns` at `step`; nothing while it cannot be used. */
export const armedWith = (
  guns: GunsValue | undefined,
  aiming: AimingValue | undefined,
  fighter: Descriptor.Descriptor.Value<typeof Fighter> | undefined,
  step: number,
): Armed | undefined =>
  guns === undefined || aiming === undefined
    ? undefined
    : {
        gun: inHand(guns).gun,
        // A shot from the hip brings it up too, for as long as the body faces the shot.
        raised: step - guns.shot < FACES_SHOT ? 1 : aiming.raised,
        shaky: fighter !== undefined && shaky(fighter.health),
      }

/** The long guns of `guns` on the back: all of them but the one in the hand (`armed`). */
export const slungOn = (
  guns: GunsValue | undefined,
  armed: Armed | undefined,
): ReadonlyArray<Gun> =>
  guns === undefined
    ? []
    : guns.slots.flatMap((slot, i) =>
        slot === null || !isLong(slot.gun) || (armed !== undefined && i === guns.held)
          ? []
          : [slot.gun],
      )

/** How far the gun is up at sim time `clock` (s), as their hands let it shake. */
export const raisedNow = ({ raised, shaky }: Armed, clock: number): number =>
  shaky ? Math.max(0, raised - SHAKE.by * (1 + Math.sin(clock * SHAKE.rate))) : raised

/** `gun` as `hand` holds it, in its figure's frame. */
export const gunIn = (gun: Gun, { x, y, z, angle }: Hand): BufferGeometry =>
  SHAPES[gun]
    .clone()
    .applyMatrix4(new Matrix4().makeRotationZ(angle - Math.PI / 2).setPosition(x, y, z))

/** The gun in a person's hand, a part of their body; hidden while they hold none. */
export class GunInHand extends Mesh {
  constructor() {
    super(SHAPES.basco92, actorMaterial)
    this.castShadow = true
    this.visible = false
  }

  /** Hides the gun. */
  stow(): void {
    this.visible = false
  }

  /** Shows `gun` in the hand `share` of the way from `from` to `to`. */
  hold(gun: Gun, from: Hand, to: Hand, share: number): void {
    const mix = (a: number, b: number) => a + (b - a) * share
    this.geometry = SHAPES[gun]
    this.visible = true
    this.position.set(mix(from.x, to.x), mix(from.y, to.y), mix(from.z, to.z))
    this.rotation.z = mix(from.angle, to.angle) - Math.PI / 2
  }
}
