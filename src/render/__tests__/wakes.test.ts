import assert from "node:assert/strict"
import { test } from "node:test"

import { type InstancedMesh, type Material, Matrix4, NormalBlending, Vector3 } from "three"

import type { WaterHere } from "../../sim/water/rivers.ts"
import { waterMaterial } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { DRAW_ORDER } from "../order.ts"
import { Smoke } from "../smoke.ts"
import { type Mover, Wakes } from "../wakes.ts"

const DT = 1 / 60
/** The same draw every time: the middle of every range. */
const steady = () => 0.5
/** Water 2 m deep, its surface at 100 m a.s.l., running at (`vx`, `vy`) m/s. */
const lake = (vx = 0, vy = 0, depth = 2): WaterHere => ({
  depth,
  level: 100,
  vx,
  vy,
  bankX: 0,
  bankY: 1,
})
/** A swimmer heading east through the origin at (`vx`, `vy`) m/s. */
const swimmer = (vx: number, vy = 0): Mover => ({
  id: 1,
  x: 0,
  y: 0,
  vx,
  vy,
  vz: 0,
  angle: 0,
  length: 1.6,
  width: 0.5,
})
/** A Panda's size, heading east at `vx` m/s and dropping at `-vz`. */
const panda = (vx: number, x = 0, vz = 0): Mover => ({
  id: 2,
  x,
  y: 0,
  vx,
  vy: 0,
  vz,
  angle: 0,
  length: 3.7,
  width: 1.65,
})

/** Each live piece's place (three space), its breadth, its instance's scale across, and its yaw. */
const pieces = (mesh: InstancedMesh) =>
  Array.from({ length: mesh.count }, (_, i) => {
    const m = new Matrix4()
    mesh.getMatrixAt(i, m)
    return {
      at: new Vector3().setFromMatrixPosition(m),
      wide: new Vector3().setFromMatrixScale(m).z,
      yaw: Math.atan2(-m.elements[2], m.elements[0]),
    }
  })

/** `body` swims on for `seconds` in `water`; the foam it leaves, and where it ends up. */
const swum = (body: Mover, water: WaterHere, seconds = 2) => {
  const wakes = new Wakes(steady)
  let { x, y } = body,
    now = 0
  for (let n = 0; n < Math.round(seconds / DT); n++) {
    now += DT
    x += body.vx * DT
    y += body.vy * DT
    wakes.swimmer({ ...body, x, y }, water, now, DT)
    wakes.update(now)
  }
  return { wakes, foam: pieces(wakes.meshes[0]), x, y, now }
}

test("a swimmer moving through the water leaves a V on its surface that widens behind and thins to nothing once they stop", () => {
  const { wakes, foam, x, now } = swum(swimmer(0.9), lake())
  const arm = foam.filter(({ at }) => at.z < -0.1).toSorted((a, b) => b.at.x - a.at.x)
  assert.ok(arm.length >= 4, `${arm.length} flecks on the left arm`)
  for (const [k, { at, wide, yaw }] of arm.entries()) {
    assert.ok(Math.abs(Math.tan(yaw) + 0.34) < 0.01, "lying along the arm")
    assert.ok(at.x < x + 0.8 && Math.abs(at.y - yOf(100)) < 0.15, "behind, on the surface")
    if (k === 0) continue
    assert.ok(at.z < arm[k - 1]!.at.z, "farther out the farther behind")
    assert.ok(wide < arm[k - 1]!.wide, "and thinner")
  }
  assert.ok(
    foam.some(({ at }) => at.z > 0.1),
    "the right arm",
  )
  assert.ok(
    foam.some(({ at }) => Math.abs(at.z) < 0.1),
    "the churn between them",
  )
  wakes.update(now + 3.3)
  assert.equal(wakes.meshes[0].count, 0)
})

test("nothing at 0.5 m/s or slower through the water or over the ground leaves a wake: standing, held in a current, or carried by it", () => {
  const counts = [
    swum(swimmer(0), lake()),
    swum(swimmer(0.5), lake()),
    swum(swimmer(0), lake(1)),
    swum(swimmer(1), lake(1)),
  ].map(({ foam }) => foam.length)
  assert.deepEqual(counts, [0, 0, 0, 0])
  assert.ok(swum(swimmer(0.6), lake()).foam.length > 0, "0.6 m/s in still water")
  // Swimming across a river: its current carries the foam off.
  const { foam, x } = swum(swimmer(0, 0.9), lake(1))
  assert.ok(x === 0 && foam.some(({ at }) => at.x > 1), "downstream")
  // North is -z.
  const north = swum(swimmer(0.9), lake(0, 1)).foam.map(({ at }) => at.z)
  assert.ok(Math.min(...north) < -1.5 && Math.max(...north) < 1, "down a river running north")
})

test("a wake does not depend on the frame rate: as many flecks, each where and as thin as it would be", () => {
  const laid = (dt: number) => {
    const wakes = new Wakes(steady)
    for (let n = 1; n <= Math.round(2 / dt); n++) {
      wakes.swimmer({ ...swimmer(3.1), x: 3.1 * n * dt }, lake(), n * dt, dt)
      wakes.update(n * dt)
    }
    return pieces(wakes.meshes[0]).toSorted((a, b) => a.at.x - b.at.x || a.at.z - b.at.z)
  }
  const smooth = laid(1 / 60),
    rough = laid(1 / 4)
  assert.equal(rough.length, smooth.length)
  for (const [k, { at, wide }] of rough.entries()) {
    assert.ok(at.distanceTo(smooth[k]!.at) < 0.05, `fleck ${k}`)
    assert.ok(Math.abs(wide - smooth[k]!.wide) < 0.01, `fleck ${k}'s breadth`)
  }
})

test("a car sliding sideways ploughs a wake as wide as it is long, from as far ahead as it is wide", () => {
  const reach = (angle: number) => {
    const wakes = new Wakes(steady)
    wakes.vehicle({ ...panda(3), angle }, lake(), DT, DT)
    wakes.vehicle({ ...panda(3), angle }, lake(), 0.3, 0.3)
    wakes.update(0.3)
    const foam = pieces(wakes.meshes[0])
    return {
      across: Math.max(...foam.map(({ at }) => Math.abs(at.z))),
      behind: -Math.min(...foam.map(({ at }) => at.x)),
    }
  }
  const straight = reach(0),
    sideways = reach(Math.PI / 2)
  assert.ok(Math.abs(straight.across - 1.65 / 2) < 0.35)
  assert.ok(Math.abs(sideways.across - 3.7 / 2) < 0.35)
  assert.ok(straight.behind - sideways.behind > 0.8, "the churn starts at its trailing side")
})

/** The times (s) a splash rises as a Panda goes `way`: each step its speed (m/s) and its water for so many seconds. */
const splashes = (
  way: ReadonlyArray<{
    readonly speed: number
    readonly water?: WaterHere
    readonly seconds: number
  }>,
) => {
  const wakes = new Wakes(steady),
    times: Array<number> = []
  let now = 0,
    x = 0,
    flying = 0
  for (const { speed, water, seconds } of way)
    for (let n = 0; n < Math.round(seconds / DT); n++) {
      now += DT
      x += speed * DT
      wakes.vehicle(panda(speed, x), water, now, DT)
      const before = wakes.meshes[1].count
      if (before > flying) times.push(now)
      wakes.update(now)
      flying = wakes.meshes[1].count
    }
  return times
}

test("a vehicle going into the water at 8 m/s throws up one splash where it enters: none at walking pace, through a ford or first seen afloat", () => {
  const land = { speed: 8, seconds: 0.5 }
  const once = splashes([land, { speed: 8, water: lake(), seconds: 3 }])
  assert.equal(once.length, 1)
  assert.ok(Math.abs(once[0]! - 0.5) < 0.05, `at ${once[0]!.toFixed(2)} s`)
  assert.deepEqual(
    splashes([
      { speed: 3, seconds: 0.5 },
      { speed: 3, water: lake(), seconds: 1 },
    ]),
    [],
    "slowly",
  )
  assert.deepEqual(
    splashes([land, { speed: 8, water: lake(0, 0, 0.26), seconds: 1 }]),
    [],
    "the deepest water on a paved road",
  )
  assert.equal(
    splashes([
      land,
      { speed: 8, water: lake(0, 0, 0.2), seconds: 0.5 },
      { speed: 8, water: lake(), seconds: 1 },
    ]).length,
    1,
    "down a shelving shore",
  )
  assert.deepEqual(splashes([{ speed: 8, water: lake(), seconds: 1 }]), [], "already in it")
  assert.equal(
    splashes([land, { speed: 8, water: lake(0, 0, 0.5), seconds: 1 }]).length,
    1,
    "half a metre deep",
  )
  const swift = { seconds: 1, speed: 8 }
  assert.deepEqual(splashes([land, { ...swift, water: lake(5) }]), [], "as fast as its current")
  // Dry as it leaves the view and afloat as it comes back: nobody saw it go in.
  const unseen = new Wakes(steady)
  unseen.vehicle(panda(8), undefined, 1, DT)
  unseen.update(2.5)
  unseen.vehicle(panda(8), lake(), 2.5 + DT, DT)
  assert.equal(unseen.meshes[1].count, 0, "gone in out of view")
  const wakes = new Wakes(steady)
  wakes.vehicle(panda(8, 9), undefined, 1, DT)
  wakes.vehicle(panda(8, 10), lake(), 1 + DT, DT)
  wakes.update(1 + DT)
  for (const mesh of wakes.meshes)
    for (const { at } of pieces(mesh))
      assert.ok(
        Math.hypot(at.x - 10, at.z) < 3.5 && at.y >= yOf(100) - 1e-3,
        "round the point of entry",
      )
  const breadth = () => Math.max(...pieces(wakes.meshes[0]).map(({ at }) => Math.abs(at.z)))
  const [foam] = wakes.meshes,
    early = breadth()
  wakes.update(0.6 + 1)
  assert.ok(foam.count > 0 && breadth() > early + 0.5, "the ring runs outward")
})

test("a vehicle rocking on the surface throws no second splash; one that comes out and goes in again does; one dropped into it does", () => {
  const land = (seconds: number) => ({ speed: 8, seconds }),
    wet = { speed: 8, water: lake(), seconds: 1 }
  assert.equal(splashes([land(0.5), wet, land(0.3), wet]).length, 1, "out for 0.3 s")
  assert.equal(splashes([land(0.5), wet, land(1.5), wet]).length, 2, "out for 1.5 s")
  const wakes = new Wakes(steady)
  wakes.vehicle(panda(0, 0, -6), undefined, 1, DT)
  wakes.vehicle(panda(0, 0, -6), lake(), 1 + DT, DT)
  assert.ok(wakes.meshes[1].count > 0, "off a bridge")
})

test("a vehicle afloat leaves a wake as wide as itself and more; the foam and the drops are bounded", () => {
  const wakes = new Wakes(steady)
  for (let n = 1; n <= 90; n++) {
    wakes.vehicle(panda(3, 3 * n * DT), lake(), n * DT, DT)
    wakes.update(n * DT)
  }
  assert.ok(
    Math.max(...pieces(wakes.meshes[0]).map(({ at }) => Math.abs(at.z))) > 1.65,
    "past its sides",
  )
  const crowd = new Wakes(steady)
  for (let n = 1; n <= 120; n++) {
    for (let id = 0; id < 60; id++) {
      crowd.vehicle({ ...panda(8), id, y: 5 * id }, n === 1 ? undefined : lake(), n * DT, DT)
    }
    crowd.update(n * DT)
  }
  assert.equal(crowd.meshes[0].count, crowd.meshes[0].instanceMatrix.count)
  assert.ok(crowd.meshes[1].count <= crowd.meshes[1].instanceMatrix.count)
})

test("the foam draws over the marks and under the smoke, in the smoke's program, and the water under it mirrors less", () => {
  const [foam, drops] = new Wakes(steady).meshes,
    material = foam.material as Material,
    smoke = new Smoke(steady).mesh.material as Material
  assert.equal(foam.renderOrder, DRAW_ORDER.wakes)
  assert.ok(DRAW_ORDER.wakes >= DRAW_ORDER.marks && DRAW_ORDER.wakes < DRAW_ORDER.smoke)
  for (const mesh of [foam, drops]) {
    const drawn = mesh.material as Material
    assert.equal(drawn.customProgramCacheKey(), smoke.customProgramCacheKey())
    assert.ok(drawn.transparent && !drawn.depthWrite)
    // three blends the alpha of NormalBlending as source + target × (1 − source), and the water writes 1 − its mirror share
    // (`render/sky/water-shader`): the share left is the share there × (1 − opacity).
    assert.equal(drawn.blending, NormalBlending)
  }
  // Pulled towards the camera in depth farther than the water is, which hid it.
  assert.ok(material.polygonOffset)
  assert.ok(material.polygonOffsetFactor < waterMaterial.polygonOffsetFactor)
  assert.ok(material.polygonOffsetUnits < waterMaterial.polygonOffsetUnits)
  const left = 1 - (material.opacity + (1 - 0.4) * (1 - material.opacity))
  assert.ok(left < 0.4 / 3, `${left.toFixed(2)} of the water's 0.4 under the foam`)
})
