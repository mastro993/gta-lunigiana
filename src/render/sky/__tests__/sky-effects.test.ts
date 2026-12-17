import assert from "node:assert/strict"
import { test } from "node:test"

import { makeSkyEffects, SKY_EFFECTS_GLSL } from "../sky-effects.ts"

/** The number the GLSL holds at `pattern`'s group. */
const read = (pattern: RegExp, group = 1): number => {
  const found = pattern.exec(SKY_EFFECTS_GLSL)?.[group]
  assert.ok(found !== undefined, `${pattern} in SKY_EFFECTS_GLSL`)
  return Number(found)
}

/** The haze's share of the sky at `deeper` m deeper than the focus plane, its constants read out of the GLSL. */
const hazeShare = (() => {
  const focus = read(/float beyond = 1\.0 \+ d - ([\d.]+);/),
    most = read(/float share = ([\d.]+) \*/),
    clear = read(/max\(beyond - ([\d.]+), 0\.0\)/),
    scale = read(/0\.0\) \/ ([\d.]+)\)\);/)
  return (deeper: number): number => {
    assert.equal(focus, 500)
    return most * (1 - Math.exp(-Math.max(deeper - clear, 0) / scale))
  }
})()

test("each effect's switch is a uniform bool declared in the shader, off by default, and the function starts on it", () => {
  const cells = makeSkyEffects()
  for (const key of Object.keys(cells) as Array<keyof typeof cells>) {
    assert.equal(cells[key].value, false, `${key} starts off`)
    assert.match(SKY_EFFECTS_GLSL, new RegExp(`uniform bool ${key};`), `${key} declared`)
  }
  assert.match(
    SKY_EFFECTS_GLSL,
    /vec3 distanceHaze\(vec3 c, vec2 t\) \{\s+if \(!uDistanceHaze\) return c;/,
  )
  assert.match(SKY_EFFECTS_GLSL, /vec3 goldenHour\(vec3 c\) \{\s+if \(!uGoldenHour\) return c;/)
})

test("distance haze leaves the ground the flat view reaches alone and lays ridges in layers: more with each layer deeper, never past its cap", () => {
  assert.equal(hazeShare(-60), 0)
  assert.equal(hazeShare(0), 0)
  assert.equal(hazeShare(50), 0, "the widest zoom's flat ground")
  const layers = [100, 200, 350, 600].map(hazeShare)
  for (const [i, share] of layers.entries()) {
    if (i > 0) assert.ok(share > layers[i - 1]! + 0.02, `layer ${i}: ${share}`)
    assert.ok(share < 0.7)
  }
})

test("golden hour mixes nothing at a tint of exactly 1: the grade is 1 + (tint − 1) × share, never a mix", () => {
  assert.match(SKY_EFFECTS_GLSL, /c \* \(1\.0 \+ \(uGolden - 1\.0\) \* \(1\.0 - smoothstep\(/)
  assert.doesNotMatch(SKY_EFFECTS_GLSL, /mix\(uGolden/)
})
