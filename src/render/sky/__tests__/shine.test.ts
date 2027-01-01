import assert from "node:assert/strict"
import { test } from "node:test"

import {
  advanceSparkle,
  ROAD_SHINE,
  SHINE_DIRECT,
  SHINE_FRAGMENT,
  SHINE_KEY_LIGHT,
  shineDefines,
  SPARKLE,
} from "../shine.ts"

/** `glsl` with each block the switch gates, `if (uShine …) { … }`, cut out. */
const ungated = (glsl: string): string => {
  const gate = /if \( ?uShine\b/
  let out = glsl
  for (let at = out.search(gate); at >= 0; at = out.search(gate)) {
    let depth = 0,
      end = out.length
    for (let i = out.indexOf("{", at); i < out.length; i++)
      if (out[i] === "{") depth++
      else if (out[i] === "}" && --depth === 0) {
        end = i + 1
        break
      }
    out = out.slice(0, at) + out.slice(end)
  }
  return out
}

/** The variables `glsl` assigns to, but those it declares. */
const written = (glsl: string): Array<string> =>
  [...glsl.matchAll(/^\s*([A-Za-z_][\w.]*)\s*[-+*/]?=(?!=)/gm)].map((m) => m[1]!)

test("with Shine off the patch adds no light and changes nothing three's Lambert step reads: outside the switch's gate it writes only its own variables", () => {
  assert.match(
    SHINE_DIRECT,
    /\{\n\s*RE_Direct_Lambert\( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight \);\n/,
    "the face lit as three's Lambert step lights it, first",
  )
  assert.ok(
    written(SHINE_DIRECT).includes("reflectedLight.directDiffuse"),
    "the glint adds to the light",
  )
  for (const glsl of [SHINE_KEY_LIGHT, SHINE_DIRECT, ROAD_SHINE, SHINE_FRAGMENT])
    for (const name of written(ungated(glsl)))
      assert.ok(name.startsWith("shine"), `${name} is written whether Shine is on or off`)
})

/** The glint's GLSL in `SHINE_DIRECT`, verbatim: `glint` copies it line for line. */
const GLINT_GLSL = [
  "if ( uShine && gloss > 0.0 && dot( geometryNormal, directLight.direction ) > 0.0 ) {",
  "vec3 h = normalize( directLight.direction + geometryViewDir );",
  "float up = dot( h, shineNormal );",
  "vec3 toward = geometryViewDir - shineNormal * dot( geometryViewDir, shineNormal );",
  "float towardSquared = dot( toward, toward );",
  "float along = towardSquared > 1e-6 ? dot( h, toward ) * inversesqrt( towardSquared ) : 0.0;",
  "float sideways = max( 1.0 - up * up - along * along, 0.0 );",
  "float slope = ( along * along / ( SHINE_STRETCH * SHINE_STRETCH ) + sideways ) / max( up * up, 1e-6 );",
  "float steps = up > 0.0 ? SHINE_HALF * step( slope, SHINE_OUTER ) + ( 1.0 - SHINE_HALF ) * step( slope, SHINE_INNER ) : 0.0;",
  "reflectedLight.directDiffuse += directLight.color * ( SHINE_GAIN * gloss * steps );",
] as const

type Vec = readonly [number, number, number]
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]
const plus = (a: Vec, b: Vec, k: number): Vec => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]]
const unit = (a: Vec): Vec => plus([0, 0, 0], a, 1 / Math.sqrt(dot(a, a)))

/** The share of a light's colour `GLINT_GLSL` adds, on a face whose normal and shine normal are `n`, for the variant's defines. */
const glint = (
  variant: "water" | "road" | "actor" | "solid",
  light: Vec,
  view: Vec,
  n: Vec,
): number => {
  const defines = shineDefines(variant),
    define = (name: string) => Number(new RegExp(`#define ${name} ([\\d.]+)`).exec(defines)?.[1])
  const step = (edge: number, x: number) => (x < edge ? 0 : 1)
  if (!(dot(n, light) > 0)) return 0
  const half = unit(plus(light, view, 1)),
    h = defines.includes("#define SHINE_PLAN\n") ? unit([half[0], 0, half[2]]) : half,
    up = dot(h, n),
    toward = plus(view, n, -dot(view, n)),
    towardSquared = dot(toward, toward),
    ahead = towardSquared > 1e-6 ? dot(h, toward) / Math.sqrt(towardSquared) : 0,
    sideways = Math.max(1 - up * up - ahead * ahead, 0),
    slope = ((ahead * ahead) / define("SHINE_STRETCH") ** 2 + sideways) / Math.max(up * up, 1e-6),
    steps =
      up > 0
        ? define("SHINE_HALF") * step(slope, define("SHINE_OUTER")) +
          (1 - define("SHINE_HALF")) * step(slope, define("SHINE_INNER"))
        : 0
  return define("SHINE_GAIN") * steps
}

test("a light glints in two steps by how far the half vector leans off the shine normal, 8 times farther toward the camera than across on a wet road, never from behind the face", () => {
  for (const line of GLINT_GLSL) assert.ok(SHINE_DIRECT.includes(line), line)
  // Up is y; the camera 30° above the face's plane toward +x. `lit(a, side)` is the light whose half
  // vector with the view leans `a` rad off the normal, toward the camera or across.
  const n: Vec = [0, 1, 0],
    view: Vec = [Math.cos(Math.PI / 6), Math.sin(Math.PI / 6), 0]
  const lit = (a: number, across = false): Vec => {
    const h: Vec = across ? [0, Math.cos(a), Math.sin(a)] : [Math.sin(a), Math.cos(a), 0]
    return plus(plus([0, 0, 0], h, 2 * dot(h, view)), view, -1)
  }
  const at = (variant: "water" | "road" | "actor", a: number, across = false) =>
    glint(variant, lit(a, across), view, n)
  assert.deepEqual(
    [at("water", 0.03), at("water", 0.07), at("water", 0.12)],
    [0.5, 0.5 * 0.35, 0],
    "the water: full within 0.05 rad, half within 0.1",
  )
  assert.deepEqual(
    [at("actor", 0.05), at("actor", 0.2), at("actor", 0.3)],
    [0.4, 0.4 * 0.15, 0],
    "a car: full within 0.1 rad, half within 0.25",
  )
  const streak = (k: number) => Math.atan(k * Math.tan(0.05))
  assert.deepEqual(
    [at("road", 0.06), at("road", 0.06, true)],
    [0.5, 0],
    "the road: the same lean glints toward the camera and not across",
  )
  assert.deepEqual(
    [at("road", streak(7.9)), at("road", streak(8.1)), at("road", 0.049, true)],
    [0.5 * 0.35, 0, 0.5 * 0.35],
    "its cone 8 times 0.05 rad toward the camera, 0.05 across",
  )
  assert.equal(glint("water", [0, -1, 0], view, n), 0, "no glint from a light behind the face")
})

test("a window glints by the sun's heading alone: an upright pane seen from above never mirrors a sun over the horizon", () => {
  assert.match(
    SHINE_DIRECT,
    /#ifdef SHINE_PLAN\n\s*vec3 zenith = viewMatrix\[1\]\.xyz;\n\s*h = normalize\( h - zenith \* dot\( h, zenith \) \);\n\s*#endif/,
  )
  for (const variant of ["water", "road", "terrain", "actor"] as const)
    assert.ok(!shineDefines(variant).includes("SHINE_PLAN"), variant)
  // A pane facing +x, the camera 30° up before it and 0.6 rad to one side.
  const n: Vec = [1, 0, 0],
    toward = (heading: number, up: number): Vec => [
      Math.cos(up) * Math.cos(heading),
      Math.sin(up),
      Math.cos(up) * Math.sin(heading),
    ],
    view = toward(0.6, Math.PI / 6)
  /** The glint where the two headings' middle stands `off` rad from the pane's own, as the lights' and the view's tilt have it. */
  const at = (off: number, sunUp: number) => {
    // The half vector's heading weighs each by its level part: turn the sun until it stands `off` from the pane's.
    const share = Math.cos(Math.PI / 6) / Math.cos(sunUp),
      heading = off - Math.asin(share * Math.sin(0.6 - off))
    return glint("solid", toward(heading, sunUp), view, n)
  }
  for (const sunUp of [0.1, 0.4, 0.6])
    assert.deepEqual(
      [at(0, sunUp), at(0.03, sunUp), at(-0.06, sunUp), at(0.09, sunUp)],
      [0.8, 0.8, 0.8 * 0.35, 0],
      `the sun ${sunUp} rad up`,
    )
})

const tick = (phase: number, offset: number): number => Math.floor(phase + offset) % SPARKLE.wrap

test("the shader re-rolls a water cell's normal on its tick: the sparkle's phase plus the cell's offset, floored, modulo the wrap", () => {
  assert.ok(
    SHINE_FRAGMENT.includes(
      "float shineTick = mod(floor(uSparkle + 0.5 + 0.5 * weatherLattice(shineCell + vec2(3301.0, 1601.0))), SPARKLE_WRAP);",
    ),
  )
  assert.ok(
    Number.isInteger(SPARKLE.wrap),
    "a whole number of ticks, so a cell's tick runs on across the wrap",
  )
})

test("a water cell re-rolls its normal at most 3 times a second of sim time (WCAG 2.3.1), at any frame rate and across the phase's wrap", () => {
  let most = 0
  for (const fps of [144, 60, 24, 4])
    for (const start of [0, SPARKLE.wrap - 1.5])
      for (let k = 0; k < 16; k++) {
        const offset = k / 16
        let phase = start,
          last = tick(phase, offset),
          turns = 0
        for (let frame = 0; frame < fps; frame++) {
          phase = advanceSparkle(phase, 1 / fps, false)
          const now = tick(phase, offset)
          if (now !== last) turns++
          last = now
        }
        assert.ok(turns <= 3, `${fps} fps from ${start}, offset ${offset}: ${turns} re-rolls`)
        most = Math.max(most, turns)
      }
  assert.equal(most, 3, "it twinkles")
})

test("under reduced motion the sparkle's phase holds still", () => {
  assert.equal(advanceSparkle(5.25, 1 / 60, true), 5.25)
  assert.equal(advanceSparkle(5.25, 0.25, true), 5.25)
  assert.ok(advanceSparkle(5.25, 1 / 60, false) > 5.25, "and runs otherwise")
})
