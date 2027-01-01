/**
 * The small fires a blast leaves burning on the ground round the wreck for some seconds: each a few
 * tongues of flame that lick up, shrink and start again, in the shared look of fire (`render/fire`),
 * the whole fire dying down over its last seconds. They burn by sim time, so they stand still while
 * the game is paused. Host state for the page's life.
 *
 * @module render/blasts/flames
 */
import { Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three"

import { along, fireMaterial, fireShape, HOT } from "../fire.ts"
import { DRAW_ORDER } from "../order.ts"
import { Pool } from "../pool.ts"
import { between } from "../smoke.ts"

/** A ground fire's tongues, how long it burns (sim s), how far its tongues spread (m), and each tongue's turn (sim s), rise (m/s) and size (m). */
export const FIRES = {
  tongues: 16,
  burns: [8, 12],
  spread: 0.5,
  turn: [0.45, 0.8],
  rise: [1, 1.7],
  size: [0.28, 0.5],
} as const
/** A fire dies down over its last this share. */
const DYING = 0.4

/** Floats per tongue: its foot (three space), birth and life (sim s), turn (s), rise (m/s), size (m), yaw and where in its turn it starts. */
const STRIDE = 10
/** Where a tongue's birth sits in its floats. */
const BORN = 3
const matrix = new Matrix4(),
  at = new Vector3(),
  turn = new Quaternion(),
  size = new Vector3(),
  up = new Vector3(0, 1, 0),
  tint = new Color()

/** Every ground fire burning. */
export class Flames {
  private readonly random: () => number
  private readonly tongues: Pool

  constructor(random: () => number, fires: number) {
    this.random = random
    this.tongues = new Pool(
      fireShape,
      fireMaterial,
      fires * FIRES.tongues,
      STRIDE,
      DRAW_ORDER.flames,
      BORN,
    )
  }

  get mesh(): InstancedMesh {
    return this.tongues.mesh
  }

  /** A fire on the ground at (x, y, z) in three space, lit at sim time `born` (s). */
  light(x: number, y: number, z: number, born: number): void {
    const r = this.random,
      life = between(r, FIRES.burns)
    this.tongues.makeRoom(FIRES.tongues)
    for (let n = 0; n < FIRES.tongues; n++) {
      const i = this.tongues.take()
      const heading = r() * 2 * Math.PI,
        out = FIRES.spread * Math.sqrt(r())
      this.tongues.data.set(
        [
          x + Math.cos(heading) * out,
          y,
          z + Math.sin(heading) * out,
          born,
          life,
          between(r, FIRES.turn),
          between(r, FIRES.rise),
          between(r, FIRES.size),
          r() * 2 * Math.PI,
          r(),
        ],
        i * STRIDE,
      )
    }
  }

  /** Burns every fire to sim time `now` (s). */
  update(now: number): void {
    const { mesh, data: p } = this.tongues
    if (this.tongues.idle) return
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE,
        age = Math.max(0, now - p[o + BORN]!),
        left = 1 - age / p[o + 4]!
      if (left <= 0) {
        this.tongues.drop(i)
        continue
      }
      const u = (age / p[o + 5]! + p[o + 9]!) % 1,
        // Not lit yet: no size.
        s = now < p[o + BORN]! ? 0 : p[o + 7]! * (1 - u) * Math.min(1, left / DYING)
      at.set(p[o]!, p[o + 1]! + u * p[o + 5]! * p[o + 6]!, p[o + 2])
      turn.setFromAxisAngle(up, p[o + 8]!)
      mesh.setMatrixAt(i, matrix.compose(at, turn, size.set(s, 1.6 * s, s)))
      mesh.setColorAt(i, along(HOT, u, tint))
      i++
    }
    this.tongues.upload()
  }
}
