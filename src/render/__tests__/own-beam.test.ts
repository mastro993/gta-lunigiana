import assert from "node:assert/strict"
import { test } from "node:test"

import { DoubleSide, MathUtils, Mesh, MeshBasicMaterial, Raycaster, Scene, Vector3 } from "three"

import { VEHICLE_MODELS, VEHICLES } from "../../sim/vehicles.ts"
import { vehicleNode } from "../actors.ts"
import { solidMaterial } from "../geometry.ts"
import { type LitCar, NightLights } from "../sky/night-lights.ts"
import { NOON } from "../sky/testing.ts"
import { beamOf, TrainNode } from "../train.ts"
import { vehicleBeam } from "../vehicle-lamps.ts"

/** The strongest light a body may take from its own beam, lx: the road just ahead takes several times it. */
const FAINT = 10
/** How the vehicles stand, rad nose up: on a 25% road both ways, and level. The beam is fixed to the body, so a steeper one lights it no more. */
const PITCHES = [-0.25, 0, 0.25]

/** The pool's driven light once full on `car`, at night. */
const spotOn = (car: Omit<LitCar, "id" | "driven">) => {
  const lights = new NightLights(new Scene())
  for (const now of [0, 0.25, 0.5])
    lights.update({ ...NOON, now, night: 1, lamps: 1 }, { x: 0, z: 0 }, [
      { id: 1, ...car, driven: true },
    ])
  return lights.spots[0]!
}

/**
 * The strongest light the outer faces of `body` take from the beam of `car`, lx, over rays fanned through its cone. The light
 * casts no shadow, so a ray lights every face turned to it, however much of the body stands in between; a face inside another
 * part of the body does not show. A ray ends outside every part, so the faces it leaves and enters by say how many it starts in.
 */
const ownLight = (body: Mesh, car: Omit<LitCar, "id" | "driven">): number => {
  const spot = spotOn(car)
  body.updateWorldMatrix(true, false)
  const from = body.worldToLocal(spot.position.clone()),
    aim = body.worldToLocal(spot.target.position.clone()).sub(from).normalize(),
    across = new Vector3().crossVectors(aim, new Vector3(0, 1, 0)).normalize(),
    shape = new Mesh(body.geometry, new MeshBasicMaterial({ side: DoubleSide })),
    full = Math.cos(spot.angle * (1 - spot.penumbra)),
    rays = new Raycaster()
  let most = 0
  for (let ring = 1; ring < 12; ring++)
    for (let turn = 0; turn < 24; turn++) {
      const off = (spot.angle * ring) / 12,
        toward = aim
          .clone()
          .applyAxisAngle(across, off)
          .applyAxisAngle(aim, (turn * Math.PI) / 12)
      rays.set(from, toward)
      // Where two parts touch, the ray enters the next before it leaves the last: neither face shows.
      const hits = rays
        .intersectObject(shape)
        .map(({ distance, face }) => ({ distance, facing: -face!.normal.dot(toward) }))
        .toSorted((a, b) =>
          Math.abs(a.distance - b.distance) < 1e-5 ? b.facing - a.facing : a.distance - b.distance,
        )
      let inside = hits.reduce((n, { facing }) => n + (facing > 0 ? -1 : 1), 0)
      for (const { distance, facing } of hits) {
        if (facing > 0 && inside === 0) {
          const cone = MathUtils.smoothstep(Math.cos(off), Math.cos(spot.angle), full)
          most = Math.max(most, (spot.intensity * cone * facing) / distance ** 2)
        }
        inside += facing > 0 ? 1 : -1
      }
    }
  return most
}

// Regression (#477): the light stood 2 m ahead of every vehicle's centre, held level: inside the van, over its bonnet, which took a
// white disc 3 m wide, and out of the Tipo's bonnet on a steep way down.
test("no vehicle's headlight beam lights its own body from close by, on the flat or on a steep road", () => {
  for (const model of VEHICLE_MODELS)
    for (const pitch of PITCHES) {
      const node = vehicleNode(model, 0x3d6155, solidMaterial)
      node.position.set(30, 5, -40)
      node.rotation.set(0, 0.7, pitch)
      const lx = ownLight(node.body, vehicleBeam(node))
      assert.ok(lx < FAINT, `${model} pitched ${pitch}: ${lx.toFixed(0)} lx on its own body`)
    }
})

test("no train's headlight beam lights its own cab", () => {
  const train = new TrainNode("atr220", solidMaterial)
  train.place([{ x: 30, y: 40, z: 205, angle: 0.7, pitch: 0.03, length: 15, width: 2.9 }])
  const lx = ownLight(train.cars[0]!.body, beamOf(train))
  assert.ok(lx < FAINT, `${lx.toFixed(0)} lx on its own cab`)
})

test("a beam starts 2 m ahead of the centre of mass, or just off the nose of a longer vehicle with a bonnet", () => {
  for (const model of VEHICLE_MODELS) {
    const nose = VEHICLES[model].length / 2 + 0.1,
      flat = model === "truck" || model === "bus"
    const { x } = vehicleBeam(vehicleNode(model, 0x3d6155, solidMaterial))
    assert.ok(Math.abs(x - (flat ? 2 : Math.max(2, nose))) < 1e-9, model)
  }
})

test("a beam tilts with its vehicle, so its pool lies on a slope as on the flat", () => {
  const node = vehicleNode("van", 0x3d6155, solidMaterial),
    inBody = (pitch: number) => {
      node.rotation.set(0, 0.7, pitch)
      node.updateWorldMatrix(true, false)
      const { position, target } = spotOn(vehicleBeam(node))
      return [position, target.position].map((p) => node.worldToLocal(p.clone()))
    }
  const flat = inBody(0),
    steep = inBody(0.2)
  for (const [k, p] of steep.entries()) assert.ok(p.distanceTo(flat[k]!) < 1e-9)
})
