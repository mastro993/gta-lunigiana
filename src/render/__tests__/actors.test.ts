import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, GreaterDepth, Group, ShaderMaterial } from "three"

import { LOOK } from "../../sim/testing.ts"
import { VEHICLE_MODELS, type VehicleModel, VEHICLES } from "../../sim/vehicles.ts"
import { vehicleNode } from "../actors.ts"
import { solidMaterial } from "../geometry.ts"
import { makeRegistries } from "../index.ts"
import { PALETTE } from "../palette.ts"
import { PersonNode } from "../people.ts"
import { vehicleLampMaterials } from "../sky/glow.ts"
import { SKY_UNIFORMS } from "../sky/uniforms.ts"
import { shownProxy } from "../testing.ts"

/**
 * How far a model's lowest gear stands proud of the faces its lamps sit on (m): the tractor's front weight 0.16 m ahead of its
 * bonnet's nose, its three-point hitch 0.4 m behind its cab and rear wings. Every other model's lamps sit on its ends.
 */
const PROUD: Partial<Record<VehicleModel, { readonly front: number; readonly back: number }>> = {
  tractor: { front: 0.16, back: 0.4 },
}

test("every vehicle model has white head lamps on its front face and red tail lamps on its back, inside its x-ray box", () => {
  const white = new Color(PALETTE.marbleWhite),
    red = new Color(PALETTE.signalRed)
  for (const model of VEHICLE_MODELS) {
    const node = vehicleNode(model, 0x3d6155, solidMaterial),
      lamps = node.lamps.geometry,
      half = VEHICLES[model].length / 2,
      { front, back } = PROUD[model] ?? { front: 0, back: 0 }
    const position = lamps.getAttribute("position"),
      color = lamps.getAttribute("color")
    let heads = 0,
      tails = 0
    for (let i = 0; i < position.count; i++) {
      const is = (c: Color) =>
        Math.abs(color.getX(i) - c.r) +
          Math.abs(color.getY(i) - c.g) +
          Math.abs(color.getZ(i) - c.b) <
        1e-6
      const isWhite = is(white),
        isRed = is(red)
      assert.ok(isWhite || isRed, `${model}: lamp colours only`)
      if (isWhite) {
        heads++
        assert.ok(position.getX(i) > half - front - 0.1, `${model}: a head lamp at the front`)
      } else {
        tails++
        assert.ok(position.getX(i) < -half + back + 0.1, `${model}: a tail lamp at the back`)
      }
    }
    assert.ok(heads > 0 && tails > 0, `${model}: ${heads / 36} head and ${tails / 36} tail lamps`)
    assert.equal(node.lamps.parent, node.body, "they ride on the body (its cg offset)")
    node.showXray(true)
    const box = shownProxy(node)!.geometry
    box.computeBoundingBox()
    lamps.computeBoundingBox()
    assert.ok(box.boundingBox!.containsBox(lamps.boundingBox!), `${model}: inside the x-ray box`)
  }
})

test("vehicle lamps: one geometry per model, never freed with a node; off until switched on", () => {
  const { vehicles } = makeRegistries(new Group())
  const a = vehicles.ensure(1, () => vehicleNode("panda", 0xb8312b, solidMaterial)),
    b = vehicleNode("panda", 0xf2efe6, solidMaterial)
  assert.equal(a.lamps.geometry, b.lamps.geometry, "shared across paints")
  a.lamps.geometry.addEventListener("dispose", () => assert.fail("shared lamps disposed"))
  assert.equal(a.lamps.material, vehicleLampMaterials.off)
  a.setLamps(true)
  assert.equal(a.lamps.material, vehicleLampMaterials.on)
  assert.ok(vehicles.remove(1))
})

// Regression: the x-ray was an unlit MeshBasicMaterial, so the post pass's night exposure (× 4) clipped its yellow to lemon (255, 255, 118).
test("the x-ray silhouette keeps its yellow on screen at any exposure: it divides by the post pass's, and shows only where the world hides the actor", () => {
  const car = vehicleNode("panda", 0xb8312b, solidMaterial),
    walker = new PersonNode(LOOK, solidMaterial)
  for (const node of [car, walker]) {
    node.showXray(true)
    const material = shownProxy(node)!.material
    assert.ok(material instanceof ShaderMaterial, "a shader that reads the exposure")
    assert.equal(
      material.uniforms["uExposure"],
      SKY_UNIFORMS.uExposure,
      "the post pass's exposure cell itself",
    )
    assert.match(material.fragmentShader, /gl_FragColor = vec4\(uColor \/ uExposure, 1\.0\);/)
    assert.deepEqual(
      (material.uniforms["uColor"]!.value as Color).toArray(),
      new Color(PALETTE.signYellow).toArray(),
    )
    assert.equal(material.depthFunc, GreaterDepth)
    assert.equal(material.depthWrite, false)
  }
})
