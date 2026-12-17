import assert from "node:assert/strict"
import { test } from "node:test"

import { DITHER_GLSL, ditherOrigin, makeDither } from "../dither.ts"
import { SKY_EFFECTS_GLSL } from "../sky/sky-effects.ts"

/** The matrix and the peak (twice the share of a step either side) the shader holds. */
const matrix = /float\[16\]\(([^)]*)\)/.exec(DITHER_GLSL)?.[1]?.split(",").map(Number) ?? []
const peak = Number(/\* ([\d.]+) \/ 255\.0/.exec(DITHER_GLSL)?.[1])

/** The offset, in 8-bit steps, the shader adds at the world's texel (`x`, `y`), read out of its matrix. */
const ditherAt = (x: number, y: number): number =>
  (((matrix[(y & 3) * 4 + (x & 3)] ?? NaN) + 0.5) / 16 - 0.5) * peak

test("the dither's cells are declared in the shader, the switch off by default", () => {
  const cells = makeDither()
  assert.equal(cells.uSmoothGradients.value, false)
  assert.match(DITHER_GLSL, /uniform bool uSmoothGradients;/)
  assert.match(DITHER_GLSL, /uniform vec2 uDitherOrigin;/)
  assert.match(
    DITHER_GLSL,
    /vec3 dither\(vec3 srgb, vec2 t\) \{\s+if \(!uSmoothGradients\) return srgb;/,
  )
})

test("the dither has sixteen levels, evenly spread and under half a step either side, so a colour on a level rounds to itself", () => {
  const levels = new Set<number>()
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) levels.add(ditherAt(x, y))
  assert.equal(levels.size, 16)
  const sorted = [...levels].sort((a, b) => a - b)
  assert.ok(sorted[0]! > -0.5 && sorted.at(-1)! < 0.5, `${sorted[0]} … ${sorted.at(-1)}`)
  assert.ok(Math.abs(sorted.reduce((a, b) => a + b, 0)) < 1e-9, "no net brightening")
  for (let i = 1; i < sorted.length; i++)
    assert.ok(Math.abs(sorted[i]! - sorted[i - 1]! - peak / 16) < 1e-9, "evenly spread")
})

test("the shader's matrix holds each threshold 0 … 15 once, and its peak is under half a step", () => {
  assert.deepEqual(
    [...matrix].sort((a, b) => a - b),
    Array.from({ length: 16 }, (_, i) => i),
  )
  assert.ok(peak > 0 && peak < 1, `peak ${peak}`)
})

test("neither shader switch is a #define: the switches are uniforms, so turning one on or off compiles nothing", () => {
  for (const glsl of [DITHER_GLSL, SKY_EFFECTS_GLSL])
    assert.doesNotMatch(glsl, /#\s*(define|if|ifdef|ifndef)\b/)
})

test("the pattern is locked to the world's texels: moving the camera k texels moves each target texel's pattern k texels with it", () => {
  const margin = 1,
    at = (sx: number, sy: number, tx: number, ty: number): number => {
      const [ox, oy] = ditherOrigin(sx, sy, margin)
      return ditherAt(tx + ox, ty + oy)
    }
  for (const [sx, sy] of [
    [0, 0],
    [3, 5],
    [-7, -2],
    [1000, -1001],
  ] as const)
    for (const k of [-5, -1, 1, 4, 9])
      for (const [tx, ty] of [
        [10, 20],
        [31, 7],
      ] as const) {
        assert.equal(at(sx + k, sy, tx - k, ty), at(sx, sy, tx, ty), `x ${sx} ${k}`)
        assert.equal(at(sx, sy + k, tx, ty - k), at(sx, sy, tx, ty), `y ${sy} ${k}`)
      }
})

test("the origin is a texel index mod 4, never negative", () => {
  for (const sx of [-9, -4, -1, 0, 3, 4, 2049]) {
    const [ox] = ditherOrigin(sx, 0, 1)
    assert.ok(Number.isInteger(ox) && ox >= 0 && ox < 4, `${sx}: ${ox}`)
  }
})
