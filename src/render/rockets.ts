/**
 * The launchers' rounds in flight (the sim's `Rocket`s): the green warhead on its motor, a flame at its back and the smoke it
 * leaves along its way. Placed each frame between two steps, by sim time; the smoke hangs and thins after the rocket has burst.
 * Host state for the page's life.
 *
 * @module render/rockets
 */
import { BoxGeometry, Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three"

import { ROCKET_SPEED } from "../sim/guns.ts"
import { type RocketValue, STEP } from "../sim/index.ts"
import { MUZZLE } from "../sim/shots.ts"
import { fireMaterial, fireShape, hot } from "./fire.ts"
import { actorMaterial, paint } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { Pool } from "./pool.ts"
import { type PuffLook, Smoke } from "./smoke.ts"

/** As many rockets and puffs of their smoke at once. */
const MAX = { rockets: 8, puffs: 96 } as const
/** The round's length and width, and its flame's, m: larger than life, as the pistols are. */
const BODY = { long: 0.6, wide: 0.16 } as const
const FLAME = { long: 0.5, wide: 0.2 } as const
/** A round is drawn no nearer the shooter than this, m: out of the tube's mouth. */
const OUT = 1.3
/** A puff of smoke every so many metres of its way. */
const EVERY = 1
const TRAIL: PuffLook = {
  drift: [0.1, 0.4],
  rise: [0.2, 0.6],
  life: [0.8, 1.6],
  size: [0.2, 0.4],
  scatter: 0.1,
}

const body = paint(new BoxGeometry(1, 1, 1), 0xffffff)
const matrix = new Matrix4(),
  at = new Vector3(),
  way = new Vector3(),
  size = new Vector3(),
  turn = new Quaternion(),
  ahead = new Vector3(1, 0, 0),
  green = new Color(PALETTE.shutterGreen),
  flame = hot(PALETTE.signYellow)

/** Every rocket in the air. */
export class Rockets {
  private readonly rounds = new Pool(body, actorMaterial, MAX.rockets, 1)
  private readonly flames = new Pool(fireShape, fireMaterial, MAX.rockets, 1, DRAW_ORDER.sparks)
  readonly smoke: Smoke
  /** How far each rocket, by its entity id, has left smoke, m. */
  private trailed = new Map<number, number>()

  constructor(random: () => number = Math.random) {
    this.smoke = new Smoke(random, MAX.puffs, true)
  }

  /** Every kind's mesh, for the scene. */
  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.rounds.mesh, this.smoke.mesh, this.flames.mesh]
  }

  /** Places the `rockets` as they are `alpha` of the way from the step before the last to the last, at sim time `now` (s). */
  draw(
    rockets: ReadonlyArray<{ readonly id: number; readonly rocket: RocketValue }>,
    alpha: number,
    now: number,
  ): void {
    const trailed = new Map<number, number>()
    this.rounds.clear()
    this.flames.clear()
    for (const { id, rocket } of rockets) {
      const { x, y, z, angle, climb, flown } = rocket,
        d = Math.max(OUT, flown - (1 - alpha) * ROCKET_SPEED * STEP.dt),
        level = Math.hypot(1, climb)
      way.set(Math.cos(angle) / level, climb / level, -Math.sin(angle) / level)
      const place = (along: number) =>
        at.set(
          x + Math.cos(angle) * along,
          yOf(z + MUZZLE + climb * along),
          -(y + Math.sin(angle) * along),
        )
      let puffed = this.trailed.get(id) ?? OUT
      for (; puffed < d; puffed += EVERY) {
        place(puffed)
        this.smoke.puff(at.x, at.y, at.z, now, PALETTE.limestone, TRAIL)
      }
      trailed.set(id, puffed)
      turn.setFromUnitVectors(ahead, way)
      this.lay(this.rounds, green, place(d), size.set(BODY.long, BODY.wide, BODY.wide))
      place(d).addScaledVector(way, -(BODY.long + FLAME.long) / 2)
      this.lay(this.flames, flame, at, size.set(FLAME.long, FLAME.wide, FLAME.wide))
    }
    this.trailed = trailed
    this.smoke.update(now)
    this.rounds.upload()
    this.flames.upload()
  }

  private lay(pool: Pool, tint: Color, p: Vector3, scale: Vector3): void {
    const i = pool.take()
    if (i < 0) return
    pool.mesh.setMatrixAt(i, matrix.compose(p, turn, scale))
    pool.mesh.setColorAt(i, tint)
  }
}
