import assert from "node:assert/strict"
import { afterEach, test } from "node:test"

import { BoxGeometry, type BufferGeometry, MeshLambertMaterial, Vector3 } from "three"

import { ActorShadows, type Casters, shapeOf } from "../actor-shadows.ts"
import { VehicleNode } from "../actors.ts"
import { BOXES, CASTER_TEXELS, PER_LIGHT, SHADE_UNIFORMS } from "../sky/actor-shade.ts"
import { MOST_LAMPS } from "../sky/lamp-light.ts"
import type { StreetLamp } from "../sky/lamp-places.ts"
import { floatsOf } from "../sky/textures.ts"

const LAMP: StreetLamp = { x: 0, y: 0, h: 4.2, nx: 0, ny: 0, kind: "pole" }
const FOCUS = new Vector3()

/** A box 4 m long, 1.5 m tall and 1.6 m wide on its wheels, as a car's body in its own frame. */
const block = (): BufferGeometry => new BoxGeometry(4, 1.5, 1.6).translate(0, 0.75, 0)
/** A car at map (x, y) on level ground at 0, facing `angle`. */
const car = (x: number, y: number, angle = 0): VehicleNode => {
  const node = new VehicleNode("panda", 0xffffff, block(), new MeshLambertMaterial())
  node.position.set(x, -node.body.position.y, -y)
  node.rotation.y = angle
  return node
}
const registries = (vehicles: ReadonlyArray<VehicleNode>): Casters => ({
  people: new Map(),
  animals: new Map(),
  vehicles: new Map(vehicles.entries()),
  trains: new Map(),
})

/** The rows and strengths light `row` lists, as the shader reads them. */
const listed = (row: number): Array<{ readonly body: number; readonly strength: number }> =>
  [...floatsOf(SHADE_UNIFORMS.uCastersNear.value).subarray(row * PER_LIGHT, (row + 1) * PER_LIGHT)]
    .filter((v) => v >= 0)
    .map((v) => ({ body: Math.floor(v), strength: (v % 1) / 0.9 }))

/** Whether the ray from `p` to `at` (three space) meets a box of body `row`, worked out from the texels as the shader does. */
const blocks = (row: number, p: Vector3, at: Vector3): boolean => {
  const t = floatsOf(SHADE_UNIFORMS.uCasters.value).subarray(
      row * CASTER_TEXELS * 4,
      (row + 1) * CASTER_TEXELS * 4,
    ),
    axis = (k: number) => new Vector3(t[4 + 4 * k], t[5 + 4 * k], t[6 + 4 * k]),
    origin = new Vector3(t[7], t[11], t[15]),
    into = (v: Vector3) => [0, 1, 2].map((k) => axis(k).dot(v)),
    from = into(p.clone().sub(origin)),
    way = into(at.clone().sub(p))
  return Array.from({ length: BOXES }, (_, b) => {
    let enter = 0,
      leave = 1
    for (let k = 0; k < 3; k++) {
      const a = (t[24 + 8 * b + k]! - from[k]!) / (way[k]! || 1e-5),
        c = (t[28 + 8 * b + k]! - from[k]!) / (way[k]! || 1e-5)
      enter = Math.max(enter, Math.min(a, c))
      leave = Math.min(leave, Math.max(a, c))
    }
    return enter < leave
  }).some(Boolean)
}

afterEach(() => {
  SHADE_UNIFORMS.uActorShadows.value = true
})

test("a body's boxes: its two sides under the sills, then its middle and its top, together the body", () => {
  const { boxes, whole } = shapeOf(block(), [0.4, 0.8])
  assert.deepEqual(
    boxes.map((b) => [b.min.y, b.max.y, b.min.z, b.max.z].map((v) => +v.toFixed(3))),
    [
      [0, 0.6, -0.8, 0],
      [0, 0.6, 0, 0.8],
      [0.6, 1.2, -0.8, 0.8],
      [1.2, 1.5, -0.8, 0.8],
    ],
  )
  assert.deepEqual(
    [...whole.min.toArray(), ...whole.max.toArray()].map((v) => +v.toFixed(3)),
    [-2, 0, -0.8, 2, 1.5, 0.8],
  )
})

test("a car between a lamp and the road shades the road behind it, whichever way it faces, and not the road before it", () => {
  for (const [x, y, angle] of [
    [5, 0, Math.PI / 2],
    [0, 5, 0],
    [3.5, -3.5, 0.7],
  ] as const) {
    new ActorShadows(registries([car(x, y, angle)])).update(FOCUS, {
      on: 1,
      lamps: [LAMP],
      beams: [],
    })
    assert.deepEqual(
      listed(0).map((l) => l.body),
      [0],
    )
    const lamp = new Vector3(0, LAMP.h - 0.3, 0),
      out = (k: number) => new Vector3(x * k, 0, -y * k)
    assert.ok(blocks(0, out(1.35), lamp), "just past the car")
    assert.ok(!blocks(0, out(0.4), lamp), "between the car and the lamp")
    assert.ok(!blocks(0, out(4), lamp), "past the shadow's end")
  }
})

test("a headlight casts no shadow of its own car, but one of the car ahead; a shadow fades out with the distance to its light", () => {
  const own = car(0, 0),
    ahead = car(12, 0),
    beam = { position: new Vector3(2, 0.8, 0), intensity: 300 }
  new ActorShadows(registries([own, ahead])).update(FOCUS, { on: 1, lamps: [], beams: [beam] })
  const [only, ...none] = listed(MOST_LAMPS)
  assert.equal(none.length, 0)
  assert.equal(only?.body, 1, "the car ahead, the farther of the two from the focus")
  new ActorShadows(registries([car(12.5, 0)])).update(FOCUS, { on: 1, lamps: [LAMP], beams: [] })
  const strength = listed(0)[0]!.strength
  assert.ok(strength > 0 && strength < 1, `half gone 10 m off: ${strength}`)
})

test("nothing is cast by day or with Shadows Off", () => {
  const shadows = new ActorShadows(registries([car(5, 0)])),
    texture = SHADE_UNIFORMS.uCastersNear.value,
    before = texture.version
  shadows.update(FOCUS, { on: 0, lamps: [LAMP], beams: [] })
  SHADE_UNIFORMS.uActorShadows.value = false
  shadows.update(FOCUS, { on: 1, lamps: [LAMP], beams: [] })
  assert.equal(texture.version, before)
})
