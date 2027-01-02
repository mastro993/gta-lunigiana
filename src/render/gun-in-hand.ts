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

/** A gun as it is drawn: each gun, and the Razzo 7 with no rocket in its tube. */
export type Drawn = Gun | "razzo7Empty"

/** `gun` with `rounds` in it, as it is drawn. */
const drawnAs = (gun: Gun, rounds: number): Drawn =>
  gun === "razzo7" && rounds === 0 ? "razzo7Empty" : gun

/** The Razzo 7 less its warhead. */
const razzoTube = (): Array<BufferGeometry> => [
  block([-0.42, 0.05, -0.036], [0.44, 0.125, 0.036], PALETTE.canopyGrey),
  block([-0.08, 0.043, -0.046], [0.2, 0.132, 0.046], PALETTE.woodBrown),
  block([-0.56, 0.03, -0.06], [-0.42, 0.145, 0.06], PALETTE.outline),
  block([-0.06, -0.12, -0.026], [0, 0.05, 0.026], PALETTE.outline),
  block([0.16, -0.08, -0.022], [0.21, 0.05, 0.022], PALETTE.outline),
  block([0.02, 0.125, -0.012], [0.1, 0.2, 0.012], PALETTE.outline),
]

/**
 * Each gun's mesh. The Basco 92: the slide open at the top as the real one's, the frame under it, the grip raked back. The
 * Puledro Pitone: a long barrel under its vented rib, the fat drum and a wooden grip. The Basco 12: a tube of a receiver, the
 * magazine straight down before the grip, a fore grip and a wire stock. The Schietti 12: its tube under the barrel in a wide
 * ribbed forend, and the stock folded over the top with its hook. The Kalinka 47: wooden stock and handguard, and the magazine
 * curving forward. The Dragone: a long thin barrel, a wooden stock with a hole for the thumb, and a scope. The Barile .50: a
 * heavy barrel with its muzzle brake, a high scope, a box magazine and the bipod. The Motosega 42: a long barrel in its jacket,
 * the wooden stock, the belt's box under it and the bipod folded along the barrel. The Razzo 7: its tube with the wooden heat
 * guard, the flared back, two grips, the sight and the green warhead out in front, which is gone while its tube is empty.
 */
const SHAPES: Record<Drawn, BufferGeometry> = {
  basco92: merge([
    block([-0.06, 0.04, -0.028], [0.26, 0.1, 0.028], PALETTE.canopyGrey),
    block([-0.04, 0, -0.024], [0.2, 0.045, 0.024], PALETTE.outline),
    block([-0.07, -0.13, -0.026], [0.01, 0.01, 0.026], PALETTE.outline),
  ]),
  pitone: merge([
    block([0.07, 0.05, -0.02], [0.3, 0.085, 0.02], PALETTE.canopyGrey),
    block([0.07, 0.085, -0.008], [0.3, 0.105, 0.008], PALETTE.outline),
    block([-0.03, 0.035, -0.034], [0.07, 0.1, 0.034], PALETTE.canopyGrey),
    block([-0.06, 0.02, -0.022], [-0.03, 0.09, 0.022], PALETTE.outline),
    block([-0.08, -0.13, -0.028], [-0.01, 0.03, 0.028], PALETTE.woodBrown),
  ]),
  basco12: merge([
    block([-0.1, 0.03, -0.035], [0.3, 0.11, 0.035], PALETTE.outline),
    block([0.3, 0.05, -0.018], [0.44, 0.085, 0.018], PALETTE.canopyGrey),
    block([0.11, -0.22, -0.018], [0.17, 0.03, 0.018], PALETTE.canopyGrey),
    block([0.23, -0.07, -0.022], [0.28, 0.03, 0.022], PALETTE.outline),
    block([-0.05, -0.12, -0.026], [0.01, 0.03, 0.026], PALETTE.outline),
    block([-0.34, 0.085, -0.008], [-0.1, 0.105, 0.008], PALETTE.canopyGrey),
    block([-0.34, 0.01, -0.012], [-0.31, 0.105, 0.012], PALETTE.canopyGrey),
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
  kalinka47: merge([
    block([-0.08, 0.02, -0.032], [0.26, 0.11, 0.032], PALETTE.outline),
    block([-0.38, -0.03, -0.03], [-0.08, 0.08, 0.03], PALETTE.woodBrown),
    block([0.26, 0.035, -0.035], [0.44, 0.1, 0.035], PALETTE.woodBrown),
    block([0.44, 0.07, -0.014], [0.66, 0.098, 0.014], PALETTE.canopyGrey),
    block([0.6, 0.098, -0.008], [0.62, 0.15, 0.008], PALETTE.outline),
    block([0.08, -0.09, -0.02], [0.17, 0.02, 0.02], PALETTE.canopyGrey),
    block([0.13, -0.17, -0.02], [0.23, -0.08, 0.02], PALETTE.canopyGrey),
    block([-0.06, -0.12, -0.026], [0, 0.02, 0.026], PALETTE.woodBrown),
  ]),
  dragone: merge([
    block([-0.08, 0.03, -0.03], [0.28, 0.11, 0.03], PALETTE.outline),
    block([-0.46, -0.04, -0.028], [-0.28, 0.08, 0.028], PALETTE.woodBrown),
    block([-0.28, 0.045, -0.026], [-0.08, 0.08, 0.026], PALETTE.woodBrown),
    block([-0.28, -0.04, -0.026], [-0.08, -0.005, 0.026], PALETTE.woodBrown),
    block([0.28, 0.035, -0.032], [0.52, 0.095, 0.032], PALETTE.woodBrown),
    block([0.52, 0.065, -0.012], [0.98, 0.09, 0.012], PALETTE.canopyGrey),
    block([-0.02, 0.135, -0.024], [0.24, 0.18, 0.024], PALETTE.outline),
    block([0.04, 0.11, -0.01], [0.16, 0.135, 0.01], PALETTE.canopyGrey),
    block([0.08, -0.07, -0.018], [0.18, 0.03, 0.018], PALETTE.canopyGrey),
  ]),
  barile50: merge([
    block([-0.16, 0.01, -0.05], [0.4, 0.13, 0.05], PALETTE.canopyGrey),
    block([0.4, 0.05, -0.028], [1.04, 0.105, 0.028], PALETTE.outline),
    block([1.04, 0.035, -0.06], [1.14, 0.12, 0.06], PALETTE.canopyGrey),
    block([-0.46, -0.02, -0.04], [-0.16, 0.12, 0.04], PALETTE.outline),
    block([0, 0.165, -0.032], [0.36, 0.22, 0.032], PALETTE.outline),
    block([0.1, 0.13, -0.012], [0.24, 0.165, 0.012], PALETTE.outline),
    block([0.12, -0.14, -0.035], [0.26, 0.02, 0.035], PALETTE.outline),
    block([0.56, 0.01, -0.07], [0.92, 0.045, -0.045], PALETTE.outline),
    block([0.56, 0.01, 0.045], [0.92, 0.045, 0.07], PALETTE.outline),
    block([-0.07, -0.14, -0.028], [0.01, 0.02, 0.028], PALETTE.outline),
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
  razzo7: merge([
    ...razzoTube(),
    block([0.44, 0.035, -0.055], [0.58, 0.14, 0.055], PALETTE.shutterGreen),
    block([0.58, 0.055, -0.035], [0.68, 0.12, 0.035], PALETTE.shutterGreen),
    block([0.68, 0.075, -0.015], [0.74, 0.1, 0.015], PALETTE.shutterGreen),
  ]),
  razzo7Empty: merge(razzoTube()),
}

/** Whether `gun` is a long one, held in both hands and slung on the back when stowed. */
export const isLong = (gun: Drawn): boolean =>
  GUN_CLASSES[GUNS[gun === "razzo7Empty" ? "razzo7" : gun].class].size === "long"

/** How far a long gun on the back stands off the spine, m, and the way its barrel points, rad from level: two cross. */
const SLUNG = { off: 0.19, up: [(55 * Math.PI) / 180, (125 * Math.PI) / 180] } as const

/** `gun` slung on the back of a figure `height` m tall, the `at`th of those there (0 or 1). */
export const onBack = (gun: Drawn, height: number, at: number): BufferGeometry => {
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
  readonly gun: Drawn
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
        gun: drawnAs(inHand(guns).gun, inHand(guns).rounds),
        // A shot from the hip brings it up too, for as long as the body faces the shot.
        raised: step - guns.shot < FACES_SHOT ? 1 : aiming.raised,
        shaky: fighter !== undefined && shaky(fighter.health),
      }

/** The long guns of `guns` on the back: all of them but the one in the hand (`armed`). */
export const slungOn = (
  guns: GunsValue | undefined,
  armed: Armed | undefined,
): ReadonlyArray<Drawn> =>
  guns === undefined
    ? []
    : guns.slots.flatMap((slot, i) =>
        slot === null || !isLong(slot.gun) || (armed !== undefined && i === guns.held)
          ? []
          : [drawnAs(slot.gun, slot.rounds)],
      )

/** How far the gun is up at sim time `clock` (s), as their hands let it shake. */
export const raisedNow = ({ raised, shaky }: Armed, clock: number): number =>
  shaky ? Math.max(0, raised - SHAKE.by * (1 + Math.sin(clock * SHAKE.rate))) : raised

/** `gun` as `hand` holds it, in its figure's frame. */
export const gunIn = (gun: Drawn, { x, y, z, angle }: Hand): BufferGeometry =>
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
  hold(gun: Drawn, from: Hand, to: Hand, share: number): void {
    const mix = (a: number, b: number) => a + (b - a) * share
    this.geometry = SHAPES[gun]
    this.visible = true
    this.position.set(mix(from.x, to.x), mix(from.y, to.y), mix(from.z, to.z))
    this.rotation.z = mix(from.angle, to.angle) - Math.PI / 2
  }
}
