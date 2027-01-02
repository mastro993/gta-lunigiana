import assert from "node:assert/strict"
import { test } from "node:test"

import type { Vector4 } from "three"

import { CUT_UNIFORMS } from "../../see-through.ts"
import {
  cabinLightMaterial,
  glowMaterial,
  signalLampMaterials,
  vehicleLampMaterials,
} from "../glow.ts"
import { Precipitation } from "../precipitation.ts"
import { NOON } from "../testing.ts"
import { applyFrame, phaseLocked, SKY_UNIFORMS, TIME_WRAP } from "../uniforms.ts"

test("the glow and lamp materials hold the shared uniform cells themselves, so one write per frame reaches every program", () => {
  const vehicle = [false, true].flatMap((brake) =>
    ([undefined, "left", "right"] as const).map((blink) =>
      vehicleLampMaterials.lit({ brake, blink }),
    ),
  )
  const lamps = [
    vehicleLampMaterials.off,
    ...vehicle,
    signalLampMaterials.on,
    signalLampMaterials.off,
  ]
  for (const material of [glowMaterial, cabinLightMaterial, ...lamps]) {
    assert.equal(material.uniforms["uLamps"], SKY_UNIFORMS.uLamps)
    assert.equal(material.uniforms["uAmbient"], SKY_UNIFORMS.uAmbient)
    assert.equal(
      material.uniforms["uExposure"],
      SKY_UNIFORMS.uExposure,
      "lamps shine as bright on screen whatever the exposure",
    )
  }
  assert.match(
    glowMaterial.fragmentShader,
    /if \(uLamps < [0-9.]+\) discard;/,
    "panes are not drawn by day (the settled daytime look keeps its shutters)",
  )
  assert.match(
    glowMaterial.fragmentShader,
    /if \(cutSkips\(taken\)\) discard;/,
    "a ghost's wall takes its panes along",
  )
  assert.equal(glowMaterial.uniforms["uCutRadius"], CUT_UNIFORMS.uCutRadius, "the cut's very cell")
  assert.ok("CUT_ABOVE" in glowMaterial.defines, "cut with the walls they lie on")
  assert.equal(new Set(vehicle).size, 6, "a material for each brake and blink, made once")
  // A lamp lit for the first time compiles nothing: every lamp material is the one program, told apart by its uniforms.
  for (const material of [...lamps, cabinLightMaterial]) {
    assert.equal(material.vertexShader, signalLampMaterials.on.vertexShader)
    assert.equal(
      material.fragmentShader,
      signalLampMaterials.on.fragmentShader,
      "one program for every lamp, a vehicle's, a signal's or a train's windows",
    )
    assert.deepEqual(material.defines, signalLampMaterials.on.defines)
    assert.deepEqual(
      material.defaultAttributeValues,
      { color: [1, 1, 1], uv: [0, 0], uv1: [0, 0], lamp: [0] },
      "a mesh with no lamp attribute is all head lamp",
    )
  }
  assert.match(
    signalLampMaterials.on.vertexShader,
    /vShine = max\(uLamps \* dot\(uNight, role\), dot\(uDay, role\)\);/,
    "each lamp shines with the night's lamps or its own day term",
  )
  // What each role (head, tail, left, right) shines at noon (uLamps 0) and at night (uLamps 1).
  const shine = (m: (typeof lamps)[number], level: number) => {
    const night = (m.uniforms["uNight"]!.value as Vector4).toArray(),
      day = (m.uniforms["uDay"]!.value as Vector4).toArray()
    return night.map((n, i) => Math.max(level * n, day[i]!))
  }
  const lit = vehicleLampMaterials.lit
  assert.deepEqual(shine(lit({ brake: false }), 0), [0, 0, 0, 0], "a car's lamps are dark at noon")
  assert.deepEqual(
    shine(lit({ brake: true }), 0),
    [0, 1, 0, 0],
    "braking, its tail lamps shine at noon",
  )
  assert.deepEqual(
    shine(lit({ brake: false, blink: "left" }), 0),
    [0, 0, 1, 0],
    "its left indicators blink by day",
  )
  assert.deepEqual(shine(lit({ brake: true, blink: "right" }), 1)[3], 1, "and at night")
  const [head, cruise] = shine(lit({ brake: false }), 1),
    [, braking] = shine(lit({ brake: true }), 1)
  assert.equal(head, 1, "head lamps full at night")
  assert.ok(
    cruise! > 0 && braking! >= 2.5 * cruise!,
    `tail lamps ${cruise} cruising, ${braking} braking at night`,
  )
  assert.deepEqual(
    shine(vehicleLampMaterials.off, 1),
    [0, 0, 0, 0],
    "a parked car's are dark at night",
  )
  assert.deepEqual(
    shine(signalLampMaterials.on, 0),
    [1, 1, 1, 1],
    "a train's and a crossing's by day too",
  )
  assert.deepEqual(shine(signalLampMaterials.off, 1), [0, 0, 0, 0])
  // Regression: an unlit signal lamp kept the lit one's painted day look, so by day a train showed white
  // and red dots at both ends and only their brightness told its direction.
  // A car's unlit indicators are dark glass too: at a painted 0.7 their blink barely showed at noon.
  const paint = (m: (typeof lamps)[number]) => (m.uniforms["uPaint"]!.value as Vector4).toArray()
  assert.match(signalLampMaterials.on.fragmentShader, /uAmbient \* vPaint \+/)
  assert.match(signalLampMaterials.on.vertexShader, /vPaint = dot\(uPaint, role\);/)
  for (const material of vehicle)
    assert.deepEqual(paint(material), paint(vehicleLampMaterials.off), "a car's keeps its paint")
  const [headPaint, tailPaint, leftPaint, rightPaint] = paint(vehicleLampMaterials.off)
  assert.deepEqual(
    [headPaint, tailPaint],
    paint(signalLampMaterials.on).slice(0, 2),
    "its head and tail lamps painted",
  )
  assert.deepEqual(
    [leftPaint, rightPaint],
    paint(signalLampMaterials.off).slice(2),
    "its indicators dark glass",
  )
  assert.ok(
    paint(signalLampMaterials.off)[0] <= paint(signalLampMaterials.on)[0] / 2,
    "an unlit signal lamp is dark glass by day",
  )
  assert.match(
    signalLampMaterials.on.fragmentShader,
    /if \(uPane > 0\.5 && uLamps < [0-9.]+\) discard;/,
    "a lamp marked for the night only is not drawn by day",
  )
  assert.deepEqual(
    [...lamps, cabinLightMaterial].map((m) => Number(m.uniforms["uPane"]!.value)),
    [...lamps.map(() => 0), 1],
    "only a train's windows are hidden by day, as a house's panes are: every lamp still shows its day look",
  )
})

test("applyFrame copies the frame into the shared cells, sim time wrapped for float32 shaders", () => {
  const cells = { ...SKY_UNIFORMS }
  applyFrame({ ...NOON, now: 3 * TIME_WRAP + 12.5, night: 0.8, lamps: 0.6, ambient: 0.2 }, 3.5)
  assert.deepEqual(
    [
      SKY_UNIFORMS.uNight.value,
      SKY_UNIFORMS.uLamps.value,
      SKY_UNIFORMS.uAmbient.value,
      SKY_UNIFORMS.uTime.value,
      SKY_UNIFORMS.uExposure.value,
    ],
    [0.8, 0.6, 0.2, 12.5, 3.5],
  )
  for (const key of Object.keys(cells) as Array<keyof typeof cells>)
    assert.equal(SKY_UNIFORMS[key], cells[key], `${key}: the same cell`)
  applyFrame(NOON)
})

/** Every `uTime * k` in a shader: its angular frequency k, rad/s. */
const frequencies = (source: string): Array<number> =>
  [...source.matchAll(/uTime\s*\*\s*([0-9.]+)/g)].map((m) => Number(m[1]))

// Regression: the snowflakes' wobble ran at 1.3 rad/s, 124.1 turns in TIME_WRAP, so every flake jumped sideways when uTime wrapped.
test("every sine on uTime turns a whole number of times in TIME_WRAP, so nothing jumps when uTime wraps", () => {
  const turns = (omega: number) => (omega * TIME_WRAP) / (2 * Math.PI)
  for (const omega of [0.01, 1.3, 1.7, 3.1, 40]) {
    const locked = phaseLocked(omega)
    assert.ok(
      Math.abs(turns(locked) - Math.round(turns(locked))) < 1e-9 &&
        Math.abs(locked - omega) <= Math.PI / TIME_WRAP + 1e-12,
      `${omega} → ${locked}`,
    )
  }
  const drops = new Precipitation()
  const sources = [
    drops.rain.material,
    drops.snow.material,
    glowMaterial,
    vehicleLampMaterials.off,
  ].flatMap((m) => [m.vertexShader, m.fragmentShader])
  const found = sources.flatMap(frequencies)
  assert.ok(found.length > 0, "the snow's wobble reads uTime")
  for (const omega of found)
    assert.ok(
      Math.abs(turns(omega) - Math.round(turns(omega))) < 1e-5,
      `uTime × ${omega}: ${turns(omega)} turns`,
    )
})
