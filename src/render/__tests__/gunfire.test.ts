import assert from "node:assert/strict"
import { test } from "node:test"

import { type InstancedMesh, Matrix4, Vector3 } from "three"

import { STEP } from "../../sim/index.ts"
import type { Ray } from "../../sim/shots.ts"
import { seasonOn } from "../../sim/sky/leaves.ts"
import { yOf } from "../ground.ts"
import { Gunfire, type GunfireScene } from "../gunfire.ts"
import { FADE } from "../marks.ts"

const SCENE: GunfireScene = {
  struck: () => ({ kind: "bank", cover: "rock" }),
  surface: () => "grass",
  ground: () => 100,
  flooded: (x) => x > 50,
  season: seasonOn(Date.UTC(2026, 6, 15) / 1000),
}
/** A bullet fired at step 600 from (0, 0), 101.5 m up, and what of it is drawn `after` s. */
const shot = (ray: Ray, after: number) => {
  const gunfire = new Gunfire(() => 0.5)
  gunfire.fired({ gun: "basco92", shooter: 1, x: 0, y: 0, z: 101.5, rays: [ray], step: 600 }, SCENE)
  const see = (s: number) => {
    gunfire.update(600 * STEP.dt + s)
    const [holes, dust, sparks, streaks, flashes] = gunfire.meshes.map((mesh) => mesh.count)
    return { holes, dust, sparks, streaks, flashes }
  }
  return { gunfire, see, drawn: see(after) }
}
const placed = (mesh: InstancedMesh) => {
  const matrix = new Matrix4()
  mesh.getMatrixAt(0, matrix)
  return new Vector3().setFromMatrixPosition(matrix)
}

test("a shot flashes and streaks for under a tenth of a second and leaves a hole on the wall it met", () => {
  const { gunfire, see, drawn } = shot({ x: 10, y: 4, z: 101.5, met: "wall", faces: Math.PI }, 0)
  assert.deepEqual({ ...drawn, dust: 0 }, { holes: 1, dust: 0, sparks: 0, streaks: 1, flashes: 1 })
  // The hole stands just off the face, on the shooter's side.
  const hole = placed(gunfire.meshes[0]!)
  assert.ok(hole.x < 10 && hole.x > 9.9, `${hole.x}`)
  assert.ok(Math.abs(hole.y - yOf(101.5)) < 1e-5 && Math.abs(hole.z + 4) < 1e-5)
  assert.equal(gunfire.struck(), false)
  const later = see(0.1)
  assert.deepEqual([later.holes, later.streaks, later.flashes], [1, 0, 0])
  assert.equal(see(FADE - 0.1).holes, 1)
  assert.equal(see(FADE + 0.1).holes, 0)
})

test("the flash is at the gun in the right hand, and the streak ends where the bullet did", () => {
  // Fired east: the shooter's right is south, +z in the scene.
  const { gunfire } = shot({ x: 10, y: 0, z: 101.5 }, 0)
  const flash = placed(gunfire.meshes[4]!)
  assert.ok(
    flash.x > 0.7 && flash.x < 1 && flash.z > 0.2 && flash.z < 0.4,
    `${flash.x}, ${flash.z}`,
  )
  const end = new Matrix4()
  gunfire.meshes[3]!.getMatrixAt(0, end)
  const head = new Vector3(1, 0, 0).applyMatrix4(end)
  assert.ok(head.distanceTo(new Vector3(10, yOf(101.5), 0)) < 1e-4, head.toArray().join())
})

test("a hole in the ground lies on the ground as it is drawn", () => {
  const { gunfire, drawn } = shot({ x: 10, y: 0, z: 99.6, met: "ground" }, 0)
  assert.equal(drawn.holes, 1)
  assert.ok(Math.abs(placed(gunfire.meshes[0]!).y - yOf(100)) < 0.05)
  assert.ok(drawn.dust! > 0)
  assert.equal(shot({ x: 60, y: 0, z: 99.6, met: "ground" }, 0).drawn.dust, 0, "under water")
})

test("a vehicle sparks, and it, a train, a person and an animal mark the crosshair for a moment, and keep no hole", () => {
  for (const met of ["vehicle", "train", "person", "animal"] as const) {
    const { gunfire, see, drawn } = shot({ x: 10, y: 0, z: 101, met, who: 7 }, 0.02)
    assert.equal(drawn.holes, 0)
    assert.equal(drawn.sparks! > 0, met === "vehicle" || met === "train", met)
    assert.equal(gunfire.struck(), true, met)
    see(0.2)
    assert.equal(gunfire.struck(), false, met)
  }
  const { gunfire, drawn } = shot({ x: 25, y: 0, z: 101 }, 0.02)
  assert.deepEqual([drawn.holes, drawn.streaks, gunfire.struck()], [0, 1, false])
})

test("a shotgun's pellets flash once and each streaks, and what a bullet went through is marked too", () => {
  const drawnBy = (gun: "schietti12" | "motosega42", rays: ReadonlyArray<Ray>) => {
    const gunfire = new Gunfire(() => 0.5)
    gunfire.fired({ gun, shooter: 1, x: 0, y: 0, z: 101.5, rays, step: 600 }, SCENE)
    gunfire.update(600 * STEP.dt)
    const [holes, , sparks, streaks, flashes] = gunfire.meshes.map((mesh) => mesh.count)
    return { holes, sparks, streaks, flashes, struck: gunfire.struck() }
  }
  const pellets = Array.from({ length: 8 }, (_, i) => ({ x: 10, y: i / 10, z: 101.5 }))
  assert.deepEqual(drawnBy("schietti12", pellets), {
    holes: 0,
    sparks: 0,
    streaks: 8,
    flashes: 1,
    struck: false,
  })
  const through = drawnBy("motosega42", [
    {
      x: 20,
      y: 0,
      z: 101.5,
      passed: [
        { x: 5, y: 0, z: 101.5, met: "wall", faces: Math.PI },
        { x: 10, y: 0, z: 101, met: "vehicle", who: 3 },
      ],
    },
  ])
  assert.deepEqual(through, { holes: 1, sparks: 5, streaks: 1, flashes: 1, struck: true })
})
