/**
 * Tyre marks: a dynamic mesh for the whole map, a ring buffer of quads, each wheel of each car
 * drawing a strip of them through the points it lays (`Marks.lay`). The skid marks are one ring,
 * laid from the sim's Skid events: a wheel's strip joins its consecutive steps, and a step without
 * a skid breaks it. The colour follows the surface (rubber on asphalt and stone, an earth rut on the
 * rest, the damp sand a rut turns up on a beach; a dark slush rut where snow lies), the opacity how far past its grip the tyre slid, and a mark
 * fades to nothing over `FADE` seconds of sim time. When the buffer is full, the oldest quad is
 * overwritten. The snow tracks (`render/trails`) and the footprints (`render/cold`, each a quad of
 * its own: `Marks.stamp`) are rings of their own in the same program, so they never evict a skid mark. Drawn after the blob shadows and before every other transparent effect (`DRAW_ORDER`: smoke, fire, bolts, rain and snow).
 *
 * @module render/marks
 */
import type { Descriptor } from "@typeonce/ritmo"
import { BufferAttribute, BufferGeometry, DynamicDrawUsage, Mesh, MeshLambertMaterial } from "three"

import { type Skid, STEP } from "../sim/index.ts"
import { drawnZ } from "../sim/map/ground.ts"
import type { Surface } from "../sim/map/surface.ts"
import type { VehicleModel } from "../sim/vehicles.ts"
import { linear } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { weatherMaterial } from "./sky/surface.ts"

/** A Skid event. */
export type SkidValue = Descriptor.Descriptor.Value<typeof Skid>

/** Seconds of sim time a mark takes to fade out. */
export const FADE = 60
/** Metres over the ground the skid names (road surfaces included): clears the centre dash, 0.02 m over its road. */
const LIFT = 0.04
/** Sim seconds between fade passes: each lowers an alpha by under 0.5 %, too little to see. */
const REFADE = 0.25

/** The tread each model's tyres leave, m (the truck's and the bus's twin rear tyres, the tractor's wide rear ones). */
export const TREAD = {
  panda: 0.18,
  ape: 0.1,
  truck: 0.35,
  cinquecento: 0.18,
  punto: 0.18,
  duster: 0.22,
  tipo: 0.21,
  van: 0.22,
  tractor: 0.42,
  bus: 0.32,
  carabinieri: 0.22,
} as const satisfies Record<VehicleModel, number>

/** What a sliding tyre leaves on each surface (rubber on the hard ones, a rut on the soft ones) and its opacity at a full slide. */
const MARK = {
  asphalt: { hex: PALETTE.outline, alpha: 0.8 },
  stone: { hex: PALETTE.outline, alpha: 0.6 },
  gravel: { hex: PALETTE.woodBrown, alpha: 0.6 },
  dirt: { hex: PALETTE.woodBrown, alpha: 0.75 },
  grass: { hex: PALETTE.woodBrown, alpha: 0.55 },
  leaves: { hex: PALETTE.woodBrown, alpha: 0.5 },
  // A rut in dry sand turns up the damper, darker sand under it; its loose sides slump back, so it shows less than dirt's.
  sand: { hex: PALETTE.sandWet, alpha: 0.6 },
} as const satisfies Record<Surface, { readonly hex: number; readonly alpha: number }>
/** What a sliding tyre leaves in snow (Skid.snow 1): a dark rut of slush, plainer on the white. */
const RUT = { hex: PALETTE.snowRut, alpha: 0.9 } as const

/** The colour (linear) and opacity of `skid`'s mark: the surface's, turning to a slush rut with the snow on it, as dark as the tyre slid. */
const markOf = (skid: SkidValue): readonly [number, number, number, number] => {
  const m = MARK[skid.surface],
    [r, g, b] = linear(m.hex),
    [sr, sg, sb] = linear(RUT.hex),
    k = skid.snow
  return [
    r + (sr - r) * k,
    g + (sg - g) * k,
    b + (sb - b) * k,
    (m.alpha + (RUT.alpha - m.alpha) * k) * skid.amount,
  ]
}

/** A point a wheel lays its strip through: map x, y and its ground's height z (m a.s.l.), its colour (linear) and opacity, and when (sim s). */
export interface MarkPoint {
  readonly x: number
  readonly y: number
  readonly z: number
  readonly colour: readonly [number, number, number, number]
  readonly time: number
}

/** How a ring's strips go on: a point within `spacing` m of its strip's end only moves the end's time on, and an end laid over `hold` s of sim time ago is let go. */
interface Strips {
  readonly spacing: number
  readonly hold: number
}

/** The skid marks' strips: a wheel spinning on the spot carries its strip on, and an end is kept two steps, so the next step's skid can join it. */
const SKIDS: Strips = { spacing: 1e-3, hold: 2 * STEP.dt }

/** A strip's end: the wheel's last point and, once the strip has a direction, the edges (left x, y, right x, y) the next quad starts from. */
interface Tip {
  readonly point: MarkPoint
  readonly edges?: readonly [number, number, number, number]
}

/**
 * Like decalMaterial, pulled towards the camera in depth; lit, so marks darken in shadow (and under the clouds' shadows) like
 * the road. The blob shadows share it, and its program (`render/blobs`).
 */
export const markMaterial = weatherMaterial(
  new MeshLambertMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -2,
  }),
  "actor",
)

/** A ring of tyre marks over the whole map: the skid marks, or the snow tracks (`render/trails`). Host state for the page's life: nothing loads a save in the browser. */
export class Marks {
  readonly mesh: Mesh
  private readonly capacity: number
  private readonly position: BufferAttribute
  private readonly color: BufferAttribute
  /** Each vertex's alpha before fading, and each quad's sim time of birth (s). */
  private readonly base: Float32Array
  private readonly born: Float64Array
  private readonly strips: Strips
  /** Quads ever written, and how many of them are on the GPU. */
  private written = 0
  private uploaded = 0
  /** Sim time of the last fade pass. */
  private faded = -Infinity
  /** Each (car, wheel)'s strip end. */
  private readonly tips = new Map<number, Tip>()

  constructor(capacity = 4096, strips: Strips = SKIDS) {
    this.capacity = capacity
    this.strips = strips
    this.base = new Float32Array(capacity * 4)
    this.born = new Float64Array(capacity)
    const geometry = new BufferGeometry()
    this.position = new BufferAttribute(new Float32Array(capacity * 12), 3).setUsage(
      DynamicDrawUsage,
    )
    this.color = new BufferAttribute(new Float32Array(capacity * 16), 4).setUsage(DynamicDrawUsage)
    const normal = new Float32Array(capacity * 12)
    for (let v = 0; v < capacity * 4; v++) normal[v * 3 + 1] = 1
    const index = new Uint16Array(capacity * 6)
    for (let q = 0; q < capacity; q++)
      index.set([4 * q, 4 * q + 1, 4 * q + 2, 4 * q, 4 * q + 2, 4 * q + 3], q * 6)
    geometry
      .setAttribute("position", this.position)
      .setAttribute("normal", new BufferAttribute(normal, 3))
      .setAttribute("color", this.color)
    geometry.setIndex(new BufferAttribute(index, 1))
    geometry.setDrawRange(0, 0)
    this.mesh = new Mesh(geometry, markMaterial)
    this.mesh.frustumCulled = false // spread over the whole map, and the bounds would change every frame
    this.mesh.receiveShadow = true
    this.mesh.matrixAutoUpdate = false
    this.mesh.renderOrder = DRAW_ORDER.marks
  }

  /** Quads drawn. */
  get count(): number {
    return Math.min(this.written, this.capacity)
  }

  /** One step of a sliding tyre `width` m wide: extends its wheel's strip when the wheel slid the step before too. */
  add(skid: SkidValue, width: number): void {
    const time = skid.step * STEP.dt,
      before = (skid.step - 1) * STEP.dt
    this.lay(
      skid.car * 16 + skid.wheel,
      { x: skid.x, y: skid.y, z: skid.z, colour: markOf(skid), time },
      width,
      (end) => end.time === before,
    )
  }

  /**
   * Lays strip `key`'s next `point`, `width` m wide: a quad on from its end when `joins` says the end
   * leads on to it, else a new strip from here. A point within the ring's spacing of the end only
   * moves the end's time on: a wheel spinning on the spot has no direction to draw along.
   */
  lay(key: number, point: MarkPoint, width: number, joins: (end: MarkPoint) => boolean): void {
    const tip = this.tips.get(key)
    if (tip === undefined || !joins(tip.point)) {
      this.tips.set(key, { point })
      return
    }
    const dx = point.x - tip.point.x,
      dy = point.y - tip.point.y,
      d = Math.hypot(dx, dy)
    if (d < this.strips.spacing) {
      this.tips.set(key, { ...tip, point: { ...tip.point, time: point.time } })
      return
    }
    const nx = (-dy / d) * (width / 2),
      ny = (dx / d) * (width / 2)
    const start = tip.edges ?? [
      tip.point.x + nx,
      tip.point.y + ny,
      tip.point.x - nx,
      tip.point.y - ny,
    ]
    const end = [point.x + nx, point.y + ny, point.x - nx, point.y - ny] as const
    this.quad(start, tip.point, end, point)
    this.tips.set(key, { point, edges: end })
  }

  /** Lays one quad on its own, `width` m wide, from point `from` to `to`: a footprint from its heel to its toe. */
  stamp(from: MarkPoint, to: MarkPoint, width: number): void {
    const dx = to.x - from.x,
      dy = to.y - from.y,
      half = width / 2 / Math.hypot(dx, dy)
    const edges = (p: MarkPoint) =>
      [p.x - dy * half, p.y + dx * half, p.x + dy * half, p.y - dx * half] as const
    this.quad(edges(from), from, edges(to), to)
  }

  /** Ends strip `key`: its next point starts a new one. */
  cut(key: number): void {
    this.tips.delete(key)
  }

  /** Fades the marks to sim time `now` (s), lets go of the strips' ends laid too long ago, and hands the GPU what changed. */
  update(now: number): void {
    // Nothing ever laid (the prints, all summer): nothing to fade or upload.
    if (this.written === 0) return
    for (const [key, tip] of this.tips)
      if (tip.point.time < now - this.strips.hold) this.tips.delete(key)
    const runs = this.fresh()
    for (const [first, count] of runs) this.position.addUpdateRange(first * 12, count * 12)
    if (runs.length > 0) this.position.needsUpdate = true
    if (now - this.faded >= REFADE || now < this.faded) {
      this.faded = now
      const c = this.color.array
      for (let q = 0; q < this.count; q++) {
        const fade = Math.max(0, 1 - (now - this.born[q]!) / FADE)
        for (let v = 0; v < 4; v++) c[q * 16 + v * 4 + 3] = this.base[q * 4 + v]! * fade
      }
      this.color.clearUpdateRanges() // the whole buffer
      this.color.needsUpdate = true
    } else if (runs.length > 0) {
      for (const [first, count] of runs) this.color.addUpdateRange(first * 16, count * 16)
      this.color.needsUpdate = true
    }
    this.uploaded = this.written
    this.mesh.geometry.setDrawRange(0, this.count * 6)
  }

  /** The slots written since the last upload, as up to two runs (first slot, count): the ring may have wrapped. */
  private fresh(): Array<readonly [number, number]> {
    const count = Math.min(this.written - this.uploaded, this.capacity),
      first = (this.written - count) % this.capacity
    if (count === 0) return []
    return first + count <= this.capacity
      ? [[first, count]]
      : [
          [first, this.capacity - first],
          [0, first + count - this.capacity],
        ]
  }

  /** Writes the quad from point `a`'s edges to point `b`'s into the next slot: start left, start right, end right, end left. */
  private quad(
    start: readonly [number, number, number, number],
    a: MarkPoint,
    end: readonly [number, number, number, number],
    b: MarkPoint,
  ): void {
    const q = this.written++ % this.capacity
    // On the ribbon as drawn: the wheel's ground blends a junction's (or a hairpin's) overlapping ribbons, the highest is the one seen.
    const ya = yOf(drawnZ(a.x, a.y, a.z)) + LIFT,
      yb = yOf(drawnZ(b.x, b.y, b.z)) + LIFT
    // Three space is (east, up, −north).
    this.position.array.set(
      [start[0], ya, -start[1], start[2], ya, -start[3], end[2], yb, -end[3], end[0], yb, -end[1]],
      q * 12,
    )
    const [ar, ag, ab, aa] = a.colour,
      [br, bg, bb, ba] = b.colour
    this.color.array.set([ar, ag, ab, aa, ar, ag, ab, aa, br, bg, bb, ba, br, bg, bb, ba], q * 16)
    this.base.set([aa, aa, ba, ba], q * 4)
    this.born[q] = b.time
  }
}
