/**
 * The bodies that shade the street lamps and the headlights (`sky/actor-shade` holds the shader's
 * side): each frame, while the lamps are on, every person, animal, vehicle and train car near the
 * view is written as boxes cut from the geometry it is drawn with, so a stride, a fall or a car's
 * cabin shows in the shadow, and each light lists the bodies near it.
 *
 * @module render/actor-shadows
 */
import { Box3, type BufferGeometry, type Matrix4, Sphere, Vector3 } from "three"

import type { ActorNode, VehicleNode } from "./actors.ts"
import type { AnimalNode } from "./animals.ts"
import type { PersonNode } from "./people.ts"
import {
  BEAMS,
  BOXES,
  CASTER_TEXELS,
  MOST_CASTERS,
  PER_LIGHT,
  SHADE_UNIFORMS,
} from "./sky/actor-shade.ts"
import { lightOf } from "./sky/lamp-field.ts"
import { MOST_LAMPS } from "./sky/lamp-light.ts"
import type { StreetLamp } from "./sky/lamp-places.ts"
import { floatsOf } from "./sky/textures.ts"
import type { TrainNode } from "./train.ts"

/** Where a body's lower part ends and its top begins, shares of its height: a person's hips and shoulders, a vehicle's and a train's sills and the slope of its cabin. */
const CUTS = { figure: [0.47, 0.84], vehicle: [0.58, 0.82] } as const
/** Bodies within this of the view's focus cast, m along either axis: past the ground the widest view shows, and a shadow's length. */
const REACH = 90
/** A light casts the shadows of the bodies within `most` m of it, fading out from `full` m, where its own light is faint. */
const RANGE = { lamp: { full: 9, most: 12 }, beam: { full: 24, most: 32 } } as const
/** A light standing in a body, or this near it, m, is that body's own (a headlight): it casts no shadow of it. */
const OWN = 0.3

/** A body's boxes in its geometry's frame, and the one round them. */
export interface Shape {
  readonly boxes: ReadonlyArray<Box3>
  readonly whole: Box3
  readonly ball: Sphere
}

type Corner = readonly [number, number, number]

/** The part of the convex `ring` where axis `axis` lies on `side` (1: over, −1: under) of `at`. */
const clip = (
  ring: ReadonlyArray<Corner>,
  axis: 1 | 2,
  at: number,
  side: 1 | -1,
): Array<Corner> => {
  const kept: Array<Corner> = []
  for (const [k, a] of ring.entries()) {
    const b = ring[(k + 1) % ring.length]!,
      da = (a[axis] - at) * side,
      db = (b[axis] - at) * side
    if (da >= 0) kept.push(a)
    if (da * db < 0) {
      const t = da / (da - db)
      kept.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t])
    }
  }
  return kept
}

/** `geometry` as boxes: under the lower of `cuts` (shares of its height) one a side, one between the cuts and one over them. */
export const shapeOf = (geometry: BufferGeometry, cuts: readonly [number, number]): Shape => {
  const position = geometry.getAttribute("position"),
    index = geometry.getIndex(),
    whole = new Box3()
  for (let i = 0; i < position.count; i++)
    whole.expandByPoint(new Vector3(position.getX(i), position.getY(i), position.getZ(i)))
  const height = whole.max.y - whole.min.y,
    low = whole.min.y + cuts[0] * height,
    high = whole.min.y + cuts[1] * height,
    middle = (whole.min.z + whole.max.z) / 2,
    boxes = Array.from({ length: BOXES }, () => new Box3()),
    point = new Vector3(),
    grow = (box: Box3, ring: ReadonlyArray<Corner>) => {
      for (const [x, y, z] of ring) box.expandByPoint(point.set(x, y, z))
    }
  const corners = index?.count ?? position.count
  for (let k = 0; k < corners; k += 3) {
    const face = [k, k + 1, k + 2].map((c): Corner => {
      const v = index === null ? c : index.getX(c)
      return [position.getX(v), position.getY(v), position.getZ(v)]
    })
    const under = clip(face, 1, low, -1),
      over = clip(face, 1, low, 1)
    grow(boxes[0]!, clip(under, 2, middle, -1))
    grow(boxes[1]!, clip(under, 2, middle, 1))
    grow(boxes[2]!, clip(over, 1, high, -1))
    grow(boxes[3]!, clip(over, 1, high, 1))
  }
  return { boxes, whole, ball: whole.getBoundingSphere(new Sphere()) }
}

/** Each geometry's shape, kept until its corners are written again (a melee pose's blend). */
const shapes = new WeakMap<BufferGeometry, { readonly version: number; readonly shape: Shape }>()
const kept = (geometry: BufferGeometry, cuts: readonly [number, number]): Shape => {
  const position = geometry.getAttribute("position"),
    version = "version" in position ? position.version : 0,
    held = shapes.get(geometry)
  if (held?.version === version) return held.shape
  const shape = shapeOf(geometry, cuts)
  shapes.set(geometry, { version, shape })
  return shape
}

interface Nodes<Node> {
  entries(): Iterable<readonly [number, Node]>
}

/** The nodes that cast (`makeRegistries`). */
export interface Casters {
  readonly people: Nodes<PersonNode>
  readonly animals: Nodes<AnimalNode>
  readonly vehicles: Nodes<VehicleNode>
  readonly trains: Nodes<TrainNode>
}

/** What shines this frame: how far the lamps are on, the street lamps in their list's order, and the headlights. */
export interface Lights {
  readonly on: number
  readonly lamps: ReadonlyArray<StreetLamp>
  readonly beams: ReadonlyArray<{ readonly position: Vector3; readonly intensity: number }>
}

/** A body cast this frame, its row its place in the list. */
interface Cast {
  readonly shape: Shape
  readonly matrix: Matrix4
  /** The ball round it, three space. */
  readonly ball: Sphere
  /** How far it stands from the view's focus, m. */
  readonly away: number
}

/** Writes the bodies near the view and near each light: `update` once a frame, after the nodes are placed and the lamps picked. */
export class ActorShadows {
  private readonly nodes: Casters
  private readonly local = new Vector3()

  constructor(nodes: Casters) {
    this.nodes = nodes
  }

  /** Casts the bodies round `focus` (three space) in `lights`; by day, or with Shadows Off, it does nothing. */
  update(focus: Vector3, lights: Lights): void {
    if (lights.on <= 0 || !SHADE_UNIFORMS.uActorShadows.value) return
    const casts = this.near(focus)
    this.write(casts)
    const { uCastersNear, uBeamAt } = SHADE_UNIFORMS,
      near = floatsOf(uCastersNear.value).fill(-1),
      at = new Vector3()
    for (const [k, lamp] of lights.lamps.entries()) {
      const [x, y, h] = lightOf(lamp)
      if (Math.abs(x - focus.x) < REACH && Math.abs(-y - focus.z) < REACH)
        this.list(near, k, at.set(x, h, -y), casts, RANGE.lamp)
    }
    for (const [k, beam] of lights.beams.entries()) {
      uBeamAt.value[k]!.copy(beam.position)
      if (k < BEAMS && beam.intensity > 0)
        this.list(near, MOST_LAMPS + k, beam.position, casts, RANGE.beam)
    }
    uCastersNear.value.needsUpdate = true
  }

  /** The bodies round `focus`, the nearest first, `MOST_CASTERS` at most. */
  private near(focus: Vector3): ReadonlyArray<Cast> {
    const found: Array<Cast> = []
    const take = (node: ActorNode, cuts: readonly [number, number]) => {
      node.updateWorldMatrix(true, true)
      const shape = kept(node.body.geometry, cuts),
        matrix = node.body.matrixWorld,
        ball = shape.ball.clone().applyMatrix4(matrix),
        dx = Math.abs(ball.center.x - focus.x),
        dz = Math.abs(ball.center.z - focus.z)
      if (dx < REACH + ball.radius && dz < REACH + ball.radius)
        found.push({ shape, matrix, ball, away: Math.hypot(dx, dz) })
    }
    // A node's own place says it is far, before its boxes are cut.
    const close = ({ position: p }: ActorNode) =>
      Math.abs(p.x - focus.x) < REACH + 20 && Math.abs(p.z - focus.z) < REACH + 20
    for (const [, node] of this.nodes.people.entries())
      if (node.visible && close(node)) take(node, CUTS.figure)
    for (const [, node] of this.nodes.animals.entries())
      if (node.visible && close(node)) take(node, CUTS.figure)
    for (const [, node] of this.nodes.vehicles.entries())
      if (node.visible && close(node)) take(node, CUTS.vehicle)
    for (const [, train] of this.nodes.trains.entries())
      for (const car of train.cars) if (close(car)) take(car, CUTS.vehicle)
    return found.sort((a, b) => a.away - b.away).slice(0, MOST_CASTERS)
  }

  private write(casts: ReadonlyArray<Cast>): void {
    const texture = SHADE_UNIFORMS.uCasters.value,
      out = floatsOf(texture)
    for (const [row, { shape, matrix, ball }] of casts.entries()) {
      const o = row * CASTER_TEXELS * 4,
        e = matrix.elements
      ball.center.toArray(out, o)
      out[o + 3] = ball.radius
      // The nodes only turn and move, so the matrix's columns are the rows back into the body's frame.
      for (let axis = 0; axis < 3; axis++)
        out.set([e[4 * axis]!, e[4 * axis + 1]!, e[4 * axis + 2]!, e[12 + axis]!], o + 4 + 4 * axis)
      shape.whole.min.toArray(out, o + 16)
      shape.whole.max.toArray(out, o + 20)
      // An empty box (min over max) is one no ray meets: written as a point far under the body.
      for (const [b, box] of shape.boxes.entries())
        if (box.isEmpty()) out.fill(-1e4, o + 24 + 8 * b, o + 32 + 8 * b)
        else {
          box.min.toArray(out, o + 24 + 8 * b)
          box.max.toArray(out, o + 28 + 8 * b)
        }
    }
    texture.needsUpdate = true
  }

  /** Lists in row `row` of `near` the bodies within `range` of a light at `at`, the nearest first, but the light's own. */
  private list(
    near: Float32Array,
    row: number,
    at: Vector3,
    casts: ReadonlyArray<Cast>,
    range: { readonly full: number; readonly most: number },
  ): void {
    const found: Array<{ readonly k: number; readonly d: number }> = []
    for (const [k, { shape, matrix, ball }] of casts.entries()) {
      const d = Math.max(0, at.distanceTo(ball.center) - ball.radius)
      if (d >= range.most) continue
      if (d === 0 && shape.whole.distanceToPoint(this.into(matrix, at)) < OWN) continue
      found.push({ k, d })
    }
    found.sort((a, b) => a.d - b.d)
    for (const [n, { k, d }] of found.slice(0, PER_LIGHT).entries())
      near[row * PER_LIGHT + n] =
        k + 0.9 * Math.min(1, (range.most - d) / (range.most - range.full))
  }

  /** `at` in the frame `matrix` places. */
  private into(matrix: Matrix4, at: Vector3): Vector3 {
    const e = matrix.elements,
      dx = at.x - e[12],
      dy = at.y - e[13],
      dz = at.z - e[14]
    return this.local.set(
      e[0] * dx + e[1] * dy + e[2] * dz,
      e[4] * dx + e[5] * dy + e[6] * dz,
      e[8] * dx + e[9] * dy + e[10] * dz,
    )
  }
}
