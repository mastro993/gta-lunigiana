/**
 * The gun a person holds: a low-poly mesh of each gun (`GUNS`), its grip at the origin and its barrel
 * along +x, and the arms that hold it up. It lies along the forearm of the hand that holds it, so it
 * hangs at the walker's side and points ahead of who aims. Larger than life, as the figures' heads
 * are: at its real size a pistol is three texels long.
 *
 * @module render/gun-in-hand
 */
import type { Descriptor } from "@typeonce/ritmo"
import { BoxGeometry, type BufferGeometry, Matrix4, Mesh } from "three"

import type { Gun } from "../sim/guns.ts"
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

/** Each gun's mesh. The Basco 92: the slide open at the top as the real one's, the frame under it, the grip raked back. */
const SHAPES: Record<Gun, BufferGeometry> = {
  basco92: merge([
    block([-0.06, 0.04, -0.028], [0.26, 0.1, 0.028], PALETTE.canopyGrey),
    block([-0.04, 0, -0.024], [0.2, 0.045, 0.024], PALETTE.outline),
    block([-0.07, -0.13, -0.026], [0.01, 0.01, 0.026], PALETTE.outline),
  ]),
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

/** How a `fighter` holds the gun they carry (`guns`) at `step`; nothing while it cannot be used. */
export const armedWith = (
  guns: GunsValue | undefined,
  aiming: AimingValue | undefined,
  fighter: Descriptor.Descriptor.Value<typeof Fighter> | undefined,
  step: number,
): Armed | undefined =>
  guns === undefined || aiming === undefined
    ? undefined
    : {
        gun: guns.gun,
        // A shot from the hip brings it up too, for as long as the body faces the shot.
        raised: step - guns.shot < FACES_SHOT ? 1 : aiming.raised,
        shaky: fighter !== undefined && shaky(fighter.health),
      }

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
