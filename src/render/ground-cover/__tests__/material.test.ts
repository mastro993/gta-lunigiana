import assert from "node:assert/strict"
import { test } from "node:test"

import { type IUniform, ShaderLib } from "three"

import { terrainMaterial } from "../../geometry.ts"
import { SEASON_UNIFORMS } from "../../sky/season.ts"
import { SKY_UNIFORMS } from "../../sky/uniforms.ts"
import { coverMaterial } from "../material.ts"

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
