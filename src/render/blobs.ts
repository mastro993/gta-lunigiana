/**
 * Blob shadows: with the graphics settings' Shadows Off there is no sun shadow, so each standing
 * person, animal and vehicle in view gets a dark disc under it, fading to nothing at the rim, laid
 * on the ground on its level. One dynamic mesh in the tyre marks' material, so it shares their
 * program (no shader of its own to compile), made the first time Shadows is Off and rebuilt each
 * frame from the nodes' places, so a redraw behind the paused Settings shows it at once. Drawn
 * before the tyre marks (`DRAW_ORDER`). Trains cast none: their track's ballast already reads
 * under them.
 *
 * @module render/blobs
 */
import {
  BufferAttribute,
  BufferGeometry,
  DynamicDrawUsage,
  Mesh,
  type Object3D,
  type Vector2,
  type Vector3,
} from "three"

import { VEHICLES } from "../sim/vehicles.ts"
import type { VehicleNode } from "./actors.ts"
import type { AnimalNode } from "./animals.ts"
import { drawnY } from "./ground.ts"
import { markMaterial } from "./marks.ts"
import { DRAW_ORDER } from "./order.ts"
import type { PersonNode } from "./people.ts"

/** Metres over the ground: over the centre dash (0.02 m), under the tyre marks (0.04 m). */
const LIFT = 0.03
/** Corners round the rim. */
const SIDES = 12
/** The inner ring's share of the radius, and the disc's opacity inside it (it fades from there to 0 at the rim). */
const CORE = { share: 0.6, alpha: 0.45 } as const
/** A blob's vertices (centre, inner ring, rim) and indices (the centre's fan, the ring's quads). */
const VERTICES = 1 + 2 * SIDES,
  INDICES = 3 * SIDES * 3
/** The most blobs drawn; the standing actors in view are far fewer. */
const CAPACITY = 256
/** The ground's slope a blob follows at most, rise per run: past it a sample fell off a deck or a wall, and the blob lies flat. */
const STEEPEST = 1
/** Person's radius per metre of height: shoulders and a stride. */
const PERSON = 0.17
/** How far past its body a vehicle's or an animal's blob reaches, a share of each half-length. */
const PAD = 1.15

/** A blob: the actor's map point and render y, its heading (three's turn about +y), and the ellipse along its local x and z. */
interface Caster {
  readonly x: number
  readonly y: number
  readonly near: number
  readonly angle: number
  readonly a: number
  readonly b: number
  /** The ellipse's centre off the node's origin, local x and z. */
  readonly cx: number
  readonly cz: number
}

/** What the blobs read: the nodes of the people, animals and vehicles (`makeRegistries`). */
export interface BlobActors {
  readonly people: { entries(): Iterable<readonly [number, PersonNode]> }
  readonly animals: { entries(): Iterable<readonly [number, AnimalNode]> }
  readonly vehicles: { entries(): Iterable<readonly [number, VehicleNode]> }
}

/** Where the view looks, as the sky host reads it (`PixelView`): its focus, its texels and its zoom. */
interface BlobView {
  readonly focus: Vector3
  readonly view: Vector2
  readonly texelsPerMetre: number
}

/** An animal's ellipse round its standing frame's footprint, kept per node (the frame never changes). */
const animalShape = new WeakMap<AnimalNode, Pick<Caster, "a" | "b" | "cx" | "cz">>()
const shapeOf = (node: AnimalNode): Pick<Caster, "a" | "b" | "cx" | "cz"> => {
  let shape = animalShape.get(node)
  if (shape === undefined) {
    const stand = node.frames.get("stand")
    if (stand.boundingBox === null) stand.computeBoundingBox()
    const { min, max } = stand.boundingBox!
    shape = {
      a: ((max.x - min.x) / 2) * PAD,
      b: ((max.z - min.z) / 2) * PAD,
      cx: (max.x + min.x) / 2,
      cz: (max.z + min.z) / 2,
    }
    animalShape.set(node, shape)
  }
  return shape
}

/** Whether a person or animal stands where its blob shows: seen (not driving), on its feet and out of the water. */
const standing = (node: PersonNode | AnimalNode): boolean =>
  node.visible && !node.lying && node.afloat === undefined

/** Every blob to draw this frame, round `focus` within `reach` m along either axis. */
function* casters(actors: BlobActors, focus: Vector3, reach: number): Generator<Caster> {
  const near = (node: Object3D) =>
    Math.abs(node.position.x - focus.x) <= reach && Math.abs(node.position.z - focus.z) <= reach
  for (const [, node] of actors.people.entries()) {
    if (!standing(node) || !near(node)) continue
    const r = node.height * PERSON
    yield { ...placeOf(node, node.position.y), a: r, b: r, cx: 0, cz: 0 }
  }
  for (const [, node] of actors.animals.entries())
    if (standing(node) && near(node)) yield { ...placeOf(node, node.position.y), ...shapeOf(node) }
  for (const [, node] of actors.vehicles.entries()) {
    if (!node.visible || !near(node)) continue
    const { length, width, cg } = VEHICLES[node.model]
    yield {
      ...placeOf(node, node.position.y - cg),
      a: (length / 2) * PAD,
      b: (width / 2) * PAD,
      cx: 0,
      cz: 0,
    }
  }
}

/** A node's map point, heading, and the render y its level is nearest (its feet, or a vehicle's wheels). */
const placeOf = (node: Object3D, near: number) => ({
  x: node.position.x,
  y: -node.position.z,
  near,
  angle: node.rotation.y,
})

/** The blob shadows; `visible` is the graphics settings' (`applyGraphics`), `update` lays them each frame. */
export class Blobs {
  /** Whether to draw them (Shadows Off). */
  visible = false
  private built: { mesh: Mesh; position: BufferAttribute } | undefined
  private readonly parent: Object3D
  private readonly actors: BlobActors

  constructor(parent: Object3D, actors: BlobActors) {
    this.parent = parent
    this.actors = actors
  }

  /** The mesh, once made (dev handle and tests). */
  get mesh(): Mesh | undefined {
    return this.built?.mesh
  }

  /** Lays a blob under each standing actor in `view`, or hides them all when not `visible`. */
  update(view: BlobView): void {
    if (!this.visible) {
      if (this.built !== undefined) this.built.mesh.visible = false
      return
    }
    const { mesh, position } = (this.built ??= this.build())
    mesh.visible = true
    // The view's diagonal, m: the ground it shows reaches no further from the focus along either axis.
    const reach = Math.hypot(view.view.x, view.view.y) / view.texelsPerMetre
    let n = 0
    for (const caster of casters(this.actors, view.focus, reach)) {
      if (n === CAPACITY) break
      lay(position.array as Float32Array, n++ * VERTICES * 3, caster)
    }
    // None laid, nothing to upload: a range of 0 floats would upload the whole buffer (WebGL2's length 0 means "to the end").
    if (n > 0) {
      position.clearUpdateRanges()
      position.addUpdateRange(0, n * VERTICES * 3)
      position.needsUpdate = true
    }
    mesh.geometry.setDrawRange(0, n * INDICES)
  }

  /** The mesh, laid out once: every blob's colours, normals and triangles are the same, only the positions move. */
  private build() {
    const count = CAPACITY * VERTICES
    const position = new BufferAttribute(new Float32Array(count * 3), 3).setUsage(DynamicDrawUsage),
      normal = new Float32Array(count * 3),
      color = new Float32Array(count * 4),
      index = new Uint16Array(CAPACITY * INDICES)
    for (let v = 0; v < count; v++) normal[v * 3 + 1] = 1
    for (let blob = 0; blob < CAPACITY; blob++) {
      const v = blob * VERTICES
      // Black, opaque to CORE.alpha inside the inner ring (the centre and ring 1), then 0 on the rim.
      for (let k = 0; k <= SIDES; k++) color[(v + k) * 4 + 3] = CORE.alpha
      for (let k = 0; k < SIDES; k++) {
        const inner = v + 1 + k,
          next = v + 1 + ((k + 1) % SIDES),
          rim = inner + SIDES,
          rimNext = next + SIDES
        index.set(
          [v, next, inner, inner, next, rimNext, inner, rimNext, rim],
          blob * INDICES + k * 9,
        )
      }
    }
    const geometry = new BufferGeometry()
      .setAttribute("position", position)
      .setAttribute("normal", new BufferAttribute(normal, 3))
      .setAttribute("color", new BufferAttribute(color, 4))
      .setIndex(new BufferAttribute(index, 1))
    geometry.setDrawRange(0, 0)
    const mesh = new Mesh(geometry, markMaterial)
    mesh.frustumCulled = false // spread over the view, and the bounds would change every frame
    mesh.receiveShadow = true // as the tyre marks are, so the two draw alike
    mesh.matrixAutoUpdate = false
    mesh.renderOrder = DRAW_ORDER.blobs
    this.parent.add(mesh)
    return { mesh, position }
  }
}

/** Clamps a sampled rise over `run` m to the slope a blob follows. */
const rise = (dy: number, run: number) => (Math.abs(dy) > STEEPEST * run ? 0 : dy)

/** Writes `c`'s vertices into `out` from `at`: the ground's plane on its level under it (`drawnY`, three samples), lifted `LIFT`. */
const lay = (out: Float32Array, at: number, c: Caster): void => {
  const cos = Math.cos(c.angle),
    sin = Math.sin(c.angle)
  // Three's turn about +y by `angle` takes local (lx, lz) to map (lx cos + lz sin, lx sin − lz cos) from the node.
  const mapX = (lx: number, lz: number) => c.x + lx * cos + lz * sin,
    mapY = (lx: number, lz: number) => c.y + lx * sin - lz * cos
  const ox = mapX(c.cx, c.cz),
    oy = mapY(c.cx, c.cz),
    run = Math.max(c.a, c.b),
    h = drawnY(ox, oy, c.near),
    east = rise(drawnY(ox + run, oy, c.near) - h, run) / run,
    north = rise(drawnY(ox, oy + run, c.near) - h, run) / run
  const put = (i: number, lx: number, lz: number) => {
    const x = mapX(lx, lz),
      y = mapY(lx, lz)
    out[at + i * 3] = x
    out[at + i * 3 + 1] = h + (x - ox) * east + (y - oy) * north + LIFT
    out[at + i * 3 + 2] = -y
  }
  put(0, c.cx, c.cz)
  for (let k = 0; k < SIDES; k++) {
    const t = (k / SIDES) * 2 * Math.PI,
      ex = Math.cos(t) * c.a,
      ez = Math.sin(t) * c.b
    put(1 + k, c.cx + ex * CORE.share, c.cz + ez * CORE.share)
    put(1 + SIDES + k, c.cx + ex, c.cz + ez)
  }
}
