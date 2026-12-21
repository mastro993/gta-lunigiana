import assert from "node:assert/strict"
import { test } from "node:test"

import {
  AddEquation,
  Color,
  CustomBlending,
  DoubleSide,
  Matrix4,
  OneFactor,
  PointLight,
  SpotLight,
  SrcAlphaFactor,
  Vector3,
  ZeroFactor,
} from "three"

import { linear } from "../../geometry.ts"
import { DRAW_ORDER } from "../../order.ts"
import { PALETTE } from "../../palette.ts"
import { airFor, LampBeams } from "../beams.ts"
import { FULL_CANDELA, K_POINT, K_SPOT } from "../night-lights.ts"
import { SKY_UNIFORMS } from "../uniforms.ts"

/** A pool of lights as the night-light pool holds them, in its colours, all dark. */
const pool = () => ({
  spots: Array.from({ length: K_SPOT }, () => new SpotLight(PALETTE.headlight, 0)),
  points: Array.from({ length: K_POINT }, () => new PointLight(PALETTE.lampLight, 0)),
})

/** Instance `i`'s apex, the way its axis points, its length and its radius at its open end, read off its matrix's columns (a unit cone's axis is +y). */
const cone = (beams: LampBeams, i: number) => {
  const m = new Matrix4()
  beams.mesh.getMatrixAt(i, m)
  const along = new Vector3().setFromMatrixColumn(m, 1),
    across = new Vector3().setFromMatrixColumn(m, 0)
  return {
    at: new Vector3().setFromMatrixPosition(m),
    axis: along.clone().normalize(),
    length: along.length(),
    radius: across.length(),
  }
}

const colourOf = (beams: LampBeams, i: number) => {
  const c = new Color()
  beams.mesh.getColorAt(i, c)
  return c.toArray()
}

/** Within 0.1 mm: the instance matrices hold 32-bit floats. */
const near = (a: Vector3, b: Vector3, what: string) =>
  assert.ok(a.distanceTo(b) < 1e-4, `${what}: ${a.toArray()} vs ${b.toArray()}`)

const NIGHT = { on: true, lamps: 1, air: 1 }

test("a cone per light of the pool: a headlight's opens from the lamp toward its beam's aim, a street lamp's straight down to the ground; a dark light draws none", () => {
  const lights = pool(),
    beams = new LampBeams()
  const head = lights.spots[1]!
  head.position.set(10, 101, -20)
  head.target.position.set(24, 99.4, -20)
  head.intensity = FULL_CANDELA.head
  const lamp = lights.points[3]!
  lamp.position.set(-5, 104.2, 7)
  lamp.intensity = FULL_CANDELA.street
  beams.update(lights, NIGHT)
  assert.equal(beams.mesh.count, K_SPOT + K_POINT)
  const h = cone(beams, 1)
  near(h.at, head.position, "the headlight's apex")
  near(h.axis, head.target.position.clone().sub(head.position).normalize(), "along the beam's aim")
  assert.ok(h.length > 10 && h.radius > 0 && h.radius < h.length, `${h.length} ${h.radius}`)
  const l = cone(beams, K_SPOT + 3)
  near(l.at, lamp.position, "the street lamp's apex")
  near(l.axis, new Vector3(0, -1, 0), "straight down")
  assert.ok(l.length > 4.2, `down past the ground under a 4.5 m lantern: ${l.length}`)
  for (let i = 0; i < K_SPOT + K_POINT; i++)
    if (i !== 1 && i !== K_SPOT + 3) assert.equal(cone(beams, i).length, 0, `dark light ${i}`)
})

test("a beam is as bright as its light and the air, in its light's colour: half the intensity or half as thick an air gives half the colour", () => {
  const lights = pool(),
    beams = new LampBeams()
  const head = lights.spots[0]!,
    lamp = lights.points[0]!
  head.target.position.set(10, 0, 0)
  lamp.position.set(0, 4, 0)
  const at = (share: number, air: number) => {
    head.intensity = FULL_CANDELA.head * share
    lamp.intensity = FULL_CANDELA.street * share
    beams.update(lights, { on: true, lamps: share, air })
    return [colourOf(beams, 0), colourOf(beams, K_SPOT)] as const
  }
  const full = at(1, 1),
    dim = at(0.5, 1),
    thin = at(1, 0.5)
  for (const [i, light] of [PALETTE.headlight, PALETTE.lampLight].entries()) {
    const hue = linear(light)
    for (const k of [0, 1, 2]) {
      assert.ok(Math.abs(dim[i]![k]! - 0.5 * full[i]![k]!) < 1e-9, `light ${i} channel ${k}`)
      assert.ok(Math.abs(thin[i]![k]! - 0.5 * full[i]![k]!) < 1e-9, `air ${i} channel ${k}`)
      assert.ok(
        Math.abs(full[i]![k]! / full[i]![0]! - hue[k]! / hue[0]) < 1e-6,
        `the light's own hue ${i}`,
      )
    }
    assert.ok(full[i]![0]! > 0)
  }
})

test("the beams are drawn only when the switch is on, the lamps are on and the air holds rain, snow or fog", () => {
  const lights = pool(),
    beams = new LampBeams()
  lights.spots[0]!.intensity = FULL_CANDELA.head
  const shows = (draw: { on: boolean; lamps: number; air: number }) => {
    beams.update(lights, draw)
    return beams.mesh.visible
  }
  assert.equal(shows(NIGHT), true)
  assert.equal(shows({ ...NIGHT, on: false }), false, "the switch off")
  assert.equal(shows({ ...NIGHT, lamps: 0 }), false, "by day")
  assert.equal(shows({ ...NIGHT, air: 0 }), false, "clear dry air")
  assert.equal(shows({ ...NIGHT, lamps: 0.2, air: 0.1 }), true, "dusk in a drizzle")
})

test("how thick the air is for the beams: none in clear dry air; more in heavier rain, more for snow than for rain of the same water, some in mist; at most 1", () => {
  const air = (fog: number, rain: number, snow: number) => airFor({ fog, rain, snow })
  assert.equal(air(0, 0, 0), 0)
  assert.ok(air(0, 0.5, 0) > 0.1, "a drizzle shows the beams")
  assert.ok(air(0, 2, 0) > air(0, 0.5, 0), "heavier rain more")
  assert.ok(air(0, 0, 0.5) > air(0, 0.5, 0), "snow more than rain of the same water")
  assert.ok(air(0.3, 0, 0) > 0.2, "a regime's mist")
  assert.equal(air(0.9, 20, 5), 1, "at most 1")
})

test("the beams draw last, after the rain and snow, added to what is behind them, the target's alpha (the water's mirror share) left as it was, hidden by what stands in front, writing no depth; never culled, casting no shadow; dimmed by the shared exposure cell", () => {
  const { mesh } = new LampBeams()
  assert.equal(mesh.renderOrder, DRAW_ORDER.beams)
  assert.ok(
    Object.entries(DRAW_ORDER).every(
      ([key, order]) => key === "beams" || key === "fireflies" || order < DRAW_ORDER.beams,
    ),
    "the last slot, which only the fireflies' light shares",
  )
  const material = mesh.material
  assert.equal(material.blending, CustomBlending)
  const factor = (f: number, src: number) => {
    const factors: Record<number, number> = {
      [ZeroFactor]: 0,
      [OneFactor]: 1,
      [SrcAlphaFactor]: src,
    }
    assert.ok(f in factors, `factor ${f}`)
    return factors[f]!
  }
  assert.equal(material.blendEquation, AddEquation)
  assert.equal(material.blendEquationAlpha ?? material.blendEquation, AddEquation)
  const beam = [0.5, 0.5, 0.25, 1],
    water = [0.2, 0.3, 0.4, 0.6]
  const out = [0, 1, 2].map(
    (i) =>
      beam[i]! * factor(material.blendSrc, beam[3]!) +
      water[i]! * factor(material.blendDst, beam[3]!),
  )
  const alpha =
    beam[3]! * factor(material.blendSrcAlpha ?? material.blendSrc, beam[3]!) +
    water[3]! * factor(material.blendDstAlpha ?? material.blendDst, beam[3]!)
  assert.deepEqual(
    out.map((v) => Number(v.toFixed(6))),
    [0.7, 0.8, 0.65],
  )
  assert.equal(alpha, 0.6)
  assert.equal(material.transparent, true)
  assert.equal(material.depthTest, true)
  assert.equal(material.depthWrite, false)
  assert.equal(material.side, DoubleSide)
  assert.equal(mesh.frustumCulled, false, "its instances move every frame")
  assert.equal(mesh.castShadow, false)
  assert.equal(material.uniforms.uExposure, SKY_UNIFORMS.uExposure)
  assert.ok(
    mesh.instanceColor !== null,
    "made with its colours, so warm-up compiles the program it draws with",
  )
  assert.equal(mesh.visible, false, "hidden until a draw shows it")
})
