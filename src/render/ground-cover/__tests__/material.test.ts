import assert from "node:assert/strict"
import { test } from "node:test"

import { type IUniform, ShaderLib, Vector3 } from "three"

import { FEATHER, ROCK_NORMAL_Y, SNOW_ASPECT, SNOW_SETTLES } from "../../../sim/sky/local.ts"
import { terrainMaterial } from "../../geometry.ts"
import { COVER_ALPHA } from "../../pipeline.ts"
import { SEASON_UNIFORMS } from "../../sky/season.ts"
import { rollGusts } from "../../sky/surface.ts"
import { glslFloat as num, SKY_UNIFORMS } from "../../sky/uniforms.ts"
import { CODE, faceSteps } from "../lay.ts"
import { coverMaterial } from "../material.ts"
import { FLOWER_DAYS } from "./mirror.ts"

/** The cover's program source as three hands it to `onBeforeCompile`, patched. */
const patched = () => {
  const shader = {
    vertexShader: ShaderLib.lambert.vertexShader,
    fragmentShader: ShaderLib.lambert.fragmentShader,
    uniforms: {} as Record<string, IUniform>,
  }
  coverMaterial.onBeforeCompile(shader as never, undefined as never)
  return shader
}
const count = (text: string, part: string): number => text.split(part).length - 1

test("the ground cover's material is the terrain's weather variant without the wood floor's litter, a program of its own on the cells every lit program shares", () => {
  const { vertexShader: v, fragmentShader: f, uniforms } = patched()
  for (const define of ["WEATHER_GROUND", "WEATHER_ASPECT", "CUT_GROUND"]) {
    assert.equal(count(v, `#define ${define}\n`), 1, define)
    assert.equal(count(f, `#define ${define}\n`), 1, define)
  }
  assert.equal(count(v + f, "#define WEATHER_LITTER"), 0)
  // Placed, then the rest pose the snow and the clouds lock to, then the sway.
  assert.ok(v.indexOf("transformed = spot.xyz") < v.indexOf("vec3 weatherRest = transformed;"))
  assert.ok(v.indexOf("vec3 weatherRest = transformed;") < v.indexOf("float flutter"))
  assert.equal(uniforms.uSnowLineY, SKY_UNIFORMS.uSnowLineY as unknown as IUniform)
  assert.equal(uniforms.uDryness, SEASON_UNIFORMS.uDryness as unknown as IUniform)
  assert.ok(uniforms.uFlowers !== undefined)
  assert.notEqual(coverMaterial.customProgramCacheKey(), terrainMaterial.customProgramCacheKey())
  assert.ok(coverMaterial.vertexColors)
})

test("the cover's shader holds the rules the tests' mirrors check: the code's fields and ground face, a flower's days and the snow's sink", () => {
  const { vertexShader: v } = patched()
  for (const { at, bits } of Object.values(CODE))
    assert.equal(count(v, `((coverCode >> ${at}) & ${(1 << bits) - 1})`), 1, `field at ${at}`)
  for (const { at, bits, span } of [CODE.north, CODE.east])
    assert.equal(
      count(
        v,
        `(float(((coverCode >> ${at}) & ${(1 << bits) - 1})) / ${num(faceSteps(bits))} * ${num(2 * span)} - ${num(span)})`,
      ),
      1,
    )
  for (const line of [
    "float coverUp = sqrt(max(0.0, 1.0 - coverNorth * coverNorth - coverEast * coverEast));",
    `float coverSettles = smoothstep(${num(ROCK_NORMAL_Y)}, ${num(SNOW_SETTLES)}, coverUp);`,
    `float since = (uFlowers.x - spot.y) / uFlowers.y - (mod(coverSeed, ${num(FLOWER_DAYS.cycle)}) - ${num(FLOWER_DAYS.draw)});`,
    `if (since < 0.0 || since >= ${num(FLOWER_DAYS.lasts)}) p = vec3(0.0);`,
    `float above = spot.y + weatherSnowEdge(vec2(spot.x, -spot.z)) + ${num(SNOW_ASPECT)} * coverNorth - uSnowLineY;`,
    `float sink = smoothstep(${num(-FEATHER)}, ${num(FEATHER)}, above) * coverSettles;`,
  ])
    assert.equal(count(v, line), 1, line)
})

test("the cover's fragments draw the snow by the ground face the code holds, as the shape sinks, not by their own normal; a blade is lit by that face", () => {
  const { vertexShader: v, fragmentShader: f } = patched()
  assert.equal(count(f, "float north = -weatherNormal.z;"), 0)
  assert.equal(count(f, "float north = vCoverNorth;"), 1)
  assert.equal(count(f, "float rock = vCoverSettles;"), 1)
  assert.equal(count(f, "weatherNormal.y);\n  float wet"), 0)
  assert.equal(count(v, "vCoverNorth = coverNorth;"), 1)
  assert.equal(count(v, "vCoverSettles = coverSettles;"), 1)
  assert.equal(count(v, "else objectNormal = vec3(coverEast, coverUp, -coverNorth);"), 1)
})

test("the cover marks its texels in the scene target's alpha, over the actors' 2, so the post pass outlines none and splashes none", () => {
  const { fragmentShader: f } = patched()
  assert.equal(count(f, `#include <opaque_fragment>\ngl_FragColor.a = ${num(COVER_ALPHA)};`), 1)
  // Rain or smoke blended over a texel (srcAlpha + dstAlpha · (1 − srcAlpha)) leaves the mark over 2.5 under a share of 0.9.
  assert.ok(0.89 + COVER_ALPHA * (1 - 0.89) > 2.5)
})

test("the grass's flutter keeps its phase by the player as the wind turns 10 km from the map's origin, through the gust front's wrap", () => {
  const { vertexShader: v, uniforms } = patched()
  assert.equal(uniforms.uGustShift, SKY_UNIFORMS.uGustShift as unknown as IUniform)
  const lag = /- ([\d.]+) \* dot\(spot\.xyz, uDownwind\) \+ ([\d.]+) \* uGustShift;/.exec(v)
  assert.ok(lag !== null, "the flutter's lag takes the gust front's shift")
  const perMetre = Number(lag[1]),
    perShift = Number(lag[2])
  // A blade by the player, 10 km out (three space: x east, z south).
  const front = { downwind: new Vector3(), shift: 0 },
    focus = new Vector3(8000, 300, -6000)
  const phase = () => perShift * front.shift - perMetre * front.downwind.dot(focus)
  rollGusts(front, { x: 6, y: 0 }, focus)
  let was = phase(),
    wraps = 0,
    last = front.shift
  for (let k = 1; k <= 120; k++) {
    rollGusts(front, { x: 6 * Math.cos(k * 0.05), y: 6 * Math.sin(k * 0.05) }, focus)
    if (front.shift < last - 1) wraps++
    last = front.shift
    const now = phase(),
      turn = 2 * Math.PI,
      moved = ((((now - was) % turn) + turn * 1.5) % turn) - turn / 2
    assert.ok(Math.abs(moved) < 1e-6, `${moved} rad at step ${k}`)
    was = now
  }
  assert.ok(wraps > 0, "the shift wrapped")
})
