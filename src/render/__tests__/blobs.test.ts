import assert from "node:assert/strict"
import { test } from "node:test"

import { Group, Vector2, Vector3 } from "three"

import { heightAt } from "../../sim/map/index.ts"
import { LOOK } from "../../sim/testing.ts"
import { VEHICLES } from "../../sim/vehicles.ts"
import { vehicleNode } from "../actors.ts"
import { AnimalNode } from "../animals.ts"
import { Blobs } from "../blobs.ts"
import { solidMaterial } from "../geometry.ts"
import { drawnY, yOf } from "../ground.ts"
import { Marks } from "../marks.ts"
import { DRAW_ORDER } from "../order.ts"
import { PersonNode } from "../people.ts"

/** Monzone, the spawn, and a 1280 × 720 screen's texels at the nearest zoom. */
const X = -412.9,
  Y = 438.1
const view = {
  focus: new Vector3(X, yOf(heightAt(X, Y)), -Y),
  view: new Vector2(427, 240),
  texelsPerMetre: 8,
}

/** A walker standing at map (x, y) facing `angle`. */
const walker = (x: number, y: number, angle = 0) => {
  const node = new PersonNode(LOOK, solidMaterial)
  node.position.set(x, drawnY(x, y, yOf(heightAt(x, y))), -y)
  node.rotation.y = angle
  return node
}

/** Blobs over the listed nodes, under a fresh group. */
const blobsOver = (nodes: {
  people?: Array<PersonNode>
  animals?: Array<AnimalNode>
  vehicles?: Array<ReturnType<typeof vehicleNode>>
}) => {
  const entries = <T>(list: Array<T> = []) => ({
    entries: () => list.map((node, i) => [i, node] as const)[Symbol.iterator](),
  })
  const parent = new Group()
  const blobs = new Blobs(parent, {
    people: entries(nodes.people),
    animals: entries(nodes.animals),
    vehicles: entries(nodes.vehicles),
  })
  return { blobs, parent }
}

/** Blobs drawn: the draw range's indices over one blob's. */
const drawn = (blobs: Blobs) => {
  const geometry = blobs.mesh!.geometry,
    perBlob = geometry.index!.count / 256
  return geometry.drawRange.count / perBlob
}

test("with Shadows on, the blob shadows make no mesh and add nothing to the scene", () => {
  const { blobs, parent } = blobsOver({ people: [walker(X, Y)] })
  blobs.update(view)
  assert.deepEqual([blobs.mesh, parent.children.length], [undefined, 0])
})

test("with Shadows Off, a blob lies under each standing person, animal and vehicle in view; none under the lying, the driving or the far", () => {
  const down = walker(X + 2, Y),
    driver = walker(X + 3, Y),
    far = walker(X + 400, Y)
  down.lie(true, false)
  driver.visible = false
  const cow = new AnimalNode(
    { species: "cow", coat: 0xf2f0ea, patch: 0x1c1c1c, size: 1 },
    solidMaterial,
  )
  cow.position.copy(walker(X - 3, Y).position)
  const car = vehicleNode("panda", 0xb8312b, solidMaterial)
  car.position.copy(walker(X, Y + 4).position).setY(car.position.y + VEHICLES.panda.cg)
  const { blobs, parent } = blobsOver({
    people: [walker(X, Y), down, driver, far],
    animals: [cow],
    vehicles: [car],
  })
  blobs.visible = true
  blobs.update(view)
  assert.equal(drawn(blobs), 3)
  assert.deepEqual([parent.children[0], blobs.mesh!.visible], [blobs.mesh, true])
  blobs.visible = false
  blobs.update(view)
  assert.equal(blobs.mesh!.visible, false, "Shadows back on: hidden, kept for the next Off")
})

test("a blob is a disc laid on the ground just over it, its centre dark and its rim faded to nothing, facing up", () => {
  const { blobs } = blobsOver({ people: [walker(X, Y, 0.7)] })
  blobs.visible = true
  blobs.update(view)
  const geometry = blobs.mesh!.geometry,
    p = geometry.getAttribute("position"),
    alpha = geometry.getAttribute("color"),
    index = geometry.index!
  const ground = drawnY(X, Y, view.focus.y)
  assert.ok(
    Math.abs(p.getY(0) - ground - 0.03) < 1e-6,
    `centre ${p.getY(0) - ground} m over the ground`,
  )
  assert.deepEqual([alpha.getW(0) > 0.3, alpha.getW(24)], [true, 0])
  for (let v = 1; v <= 24; v++)
    assert.ok(
      Math.abs(p.getY(v) - drawnY(p.getX(v), -p.getZ(v), ground)) < 0.06,
      `vertex ${v} on the ground`,
    )
  // Every triangle faces up (the marks' material draws front faces only).
  for (let t = 0; t < 36; t++) {
    const [a, b, c] = [0, 1, 2].map((k) => index.getX(t * 3 + k)),
      e1 = [p.getX(b!) - p.getX(a!), p.getZ(b!) - p.getZ(a!)],
      e2 = [p.getX(c!) - p.getX(a!), p.getZ(c!) - p.getZ(a!)]
    // y of e1 × e2 in three's right-handed axes (x east, z south): z1·x2 − x1·z2.
    assert.ok(e1[1]! * e2[0]! - e1[0]! * e2[1]! > 0, `triangle ${t} faces up`)
  }
})

// No compile on a change of Shadows (Acceptance 2): the blobs draw in the tyre marks' program, which the scene's own marks compile at warm-up.
test("the blob shadows draw in the tyre marks' material and vertex layout, so they share its program, before the marks", () => {
  const { blobs } = blobsOver({})
  blobs.visible = true
  blobs.update(view)
  const marks = new Marks(4)
  const layout = (mesh: typeof marks.mesh) =>
    Object.entries(mesh.geometry.attributes)
      .map(([name, a]) => `${name}:${a.itemSize}`)
      .sort((a, b) => a.localeCompare(b))
  assert.equal(blobs.mesh!.material, marks.mesh.material)
  assert.deepEqual(layout(blobs.mesh!), layout(marks.mesh))
  assert.ok(blobs.mesh!.renderOrder < marks.mesh.renderOrder)
  assert.equal(blobs.mesh!.renderOrder, DRAW_ORDER.blobs)
})
