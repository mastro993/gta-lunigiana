import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, GreaterDepth, Group, ShaderMaterial } from "three"

import { LOOK } from "../../sim/testing.ts"
import { vehicleNode } from "../actors.ts"
import { solidMaterial } from "../geometry.ts"
import { makeRegistries } from "../index.ts"
import { PALETTE } from "../palette.ts"
import { PersonNode } from "../people.ts"
import { vehicleLampMaterials } from "../sky/glow.ts"
import { SKY_UNIFORMS } from "../sky/uniforms.ts"
import { shownProxy } from "../testing.ts"

test("vehicle lamps: one geometry per model, never freed with a node; off until switched on", () => {
  const { vehicles } = makeRegistries(new Group())
  const a = vehicles.ensure(1, () => vehicleNode("panda", 0xb8312b, solidMaterial)),
    b = vehicleNode("panda", 0xf2efe6, solidMaterial)
  assert.equal(a.lamps.geometry, b.lamps.geometry, "shared across paints")
  a.lamps.geometry.addEventListener("dispose", () => assert.fail("shared lamps disposed"))
  assert.equal(a.lamps.material, vehicleLampMaterials.off)
  a.setLamps({ brake: true, blink: "left" })
  assert.equal(a.lamps.material, vehicleLampMaterials.lit({ brake: true, blink: "left" }))
  a.setLamps(undefined)
  assert.equal(a.lamps.material, vehicleLampMaterials.off)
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
