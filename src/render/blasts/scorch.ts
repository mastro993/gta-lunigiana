/**
 * The craters blasts leave: a ragged patch of burnt, thrown-up earth under the wreck, draped on the
 * ground as drawn there, black at its middle and torn into rays at its rim. All of them are one
 * mesh in the tyre marks' material, so they compile no program of their own. A crater stays until
 * `CRATERS` later blasts have each left theirs. Host state for the page's life.
 *
 * @module render/blasts/scorch
 */
import { BufferAttribute, BufferGeometry, Color, Mesh } from "three"

import { linear } from "../geometry.ts"
import { markMaterial } from "../marks.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import type { Ground } from "../shards.ts"
import { between } from "../smoke.ts"

/** Craters on the map at once: the oldest gives way to a new one. */
export const CRATERS = 64
/** A crater's radius to the tips of its rays, m. */
export const CRATER_RADIUS = 4.6
/** Metres over the ground as drawn: clear of a road's centre dash, as the tyre marks are. */
const LIFT = 0.05
/** Rays round the rim, two edges each: a long one and the notch beside it. */
const EDGES = 36
/**
 * The crater's rings, from the middle out: how far out (share of the radius), how much the rays pull
 * it in and out (share), how far from burnt black to the earth's colour, and how much of the ground it hides. Two rings at the same
 * place make the hard edge between two colours.
 */
const RINGS = [
  { out: 0.34, ragged: 0.35, earth: 0, alpha: 0.95 },
  { out: 0.34, ragged: 0.35, earth: 0.25, alpha: 0.9 },
  { out: 0.55, ragged: 0.5, earth: 0.25, alpha: 0.9 },
  { out: 0.55, ragged: 0.5, earth: 0.75, alpha: 0.7 },
  { out: 0.8, ragged: 0.8, earth: 0.75, alpha: 0.7 },
] as const
/** The steepest ground a crater lies on, m up or down for each metre out: past it (a bridge's edge, a wall's foot) it stops. */
export const STEEPEST = 1.2

const VERTICES = 1 + RINGS.length * EDGES
const TRIANGLES = EDGES + 2 * (RINGS.length - 1) * EDGES

/** Every crater on the map: one mesh, a ring buffer of `CRATERS`. */
export class Scorch {
  readonly mesh: Mesh
  private readonly random: () => number
  private readonly position: BufferAttribute
  private readonly color: BufferAttribute
  /** Craters ever left. */
  private left = 0

  constructor(random: () => number) {
    this.random = random
    this.position = new BufferAttribute(new Float32Array(CRATERS * VERTICES * 3), 3)
    this.color = new BufferAttribute(new Float32Array(CRATERS * VERTICES * 4), 4)
    const normal = new Float32Array(CRATERS * VERTICES * 3)
    for (let v = 0; v < CRATERS * VERTICES; v++) normal[v * 3 + 1] = 1
    const index: Array<number> = []
    for (let c = 0; c < CRATERS; c++) {
      const middle = c * VERTICES,
        on = (ring: number, edge: number) => middle + 1 + ring * EDGES + (edge % EDGES)
      for (let e = 0; e < EDGES; e++) {
        index.push(middle, on(0, e + 1), on(0, e))
        for (let ring = 1; ring < RINGS.length; ring++)
          index.push(
            on(ring - 1, e),
            on(ring, e + 1),
            on(ring, e),
            on(ring - 1, e),
            on(ring - 1, e + 1),
            on(ring, e + 1),
          )
      }
    }
    const geometry = new BufferGeometry()
      .setAttribute("position", this.position)
      .setAttribute("normal", new BufferAttribute(normal, 3))
      .setAttribute("color", this.color)
      .setIndex(index)
    geometry.setDrawRange(0, 0)
    this.mesh = new Mesh(geometry, markMaterial)
    this.mesh.frustumCulled = false // spread over the whole map
    this.mesh.receiveShadow = true
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = DRAW_ORDER.marks
  }

  /** Craters drawn. */
  get count(): number {
    return Math.min(this.left, CRATERS)
  }

  /** A crater round three-space (x, z), draped on `ground`, its thrown-up earth in `earth` (sRGB hex), `scale` times `CRATER_RADIUS` across. */
  add(x: number, z: number, ground: Ground, earth: number, scale: number): void {
    const r = this.random,
      first = (this.left++ % CRATERS) * VERTICES,
      burnt = new Color(...linear(PALETTE.outline)),
      soil = new Color(...linear(earth)),
      tint = new Color(),
      foot = ground(x, z)
    const set = (v: number, px: number, py: number, pz: number, mix: number, alpha: number) => {
      this.position.setXYZ(first + v, px, py + LIFT, pz)
      tint.copy(burnt).lerp(soil, mix)
      this.color.setXYZW(first + v, tint.r, tint.g, tint.b, alpha)
    }
    set(0, x, foot, z, 0, RINGS[0].alpha)
    const size = CRATER_RADIUS * scale * between(r, [0.9, 1.1])
    for (let e = 0; e < EDGES; e++) {
      const angle = ((e + 0.7 * (r() - 0.5)) / EDGES) * 2 * Math.PI,
        // Every other edge a ray, each its own length, and a notch between.
        ray = e % 2 === 0 ? 0.1 + 0.4 * r() : -0.5 * r()
      let px = x,
        py = foot,
        pz = z,
        out = 0,
        stopped = false
      RINGS.forEach((ring, k) => {
        const to = size * ring.out * (1 + ring.ragged * ray),
          qx = x + Math.cos(angle) * to,
          qz = z + Math.sin(angle) * to,
          qy = ground(qx, qz)
        // Off a deck's edge or up a wall: the crater ends at the last ring that lies on the level it is on.
        stopped ||= Math.abs(qy - py) > STEEPEST * (to - out) + 1e-3
        if (!stopped) {
          px = qx
          py = qy
          pz = qz
          out = to
        }
        set(1 + k * EDGES + e, px, py, pz, ring.earth, stopped ? 0 : ring.alpha)
      })
    }
    this.position.addUpdateRange(first * 3, VERTICES * 3)
    this.color.addUpdateRange(first * 4, VERTICES * 4)
    this.position.needsUpdate = true
    this.color.needsUpdate = true
    this.mesh.geometry.setDrawRange(0, this.count * TRIANGLES * 3)
  }
}
