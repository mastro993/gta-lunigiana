import assert from "node:assert/strict"
import { test } from "node:test"

import { Vector2 } from "three"

import {
  bloomReach,
  bloomSizes,
  BLOOM_GLSL,
  BLUR_FRAGMENT,
  BRIGHT_FRAGMENT,
  makeBloom,
} from "../bloom.ts"

/** The blur's weights, read out of the GLSL. */
const weights = (() => {
  const found = /float\[\d+\]\(([^)]*)\)/.exec(BLUR_FRAGMENT)?.[1]
  assert.ok(found !== undefined, "the blur's weights in BLUR_FRAGMENT")
  return found.split(",").map(Number)
})()

/**
 * The bloom's chain along one axis on the CPU, as its shaders index it: `bright` (each texel's light past full brightness,
 * 0 off the target) into ½ cells from the texel `phase % 2` before the target, into ¼ cells blurred along the axis,
 * then each texel's light bilinear at its centre (the ¼ cells start `phase` texels before the target).
 */
const chain = (bright: ReadonlyArray<number>, phase: number): Array<number> => {
  assert.ok(BRIGHT_FRAGMENT.includes("2 * ivec2(gl_FragCoord.xy) - ivec2(mod(uBloomPhase, 2.0))"))
  assert.ok(BLUR_FRAGMENT.includes("int(dot(floor(uBloomPhase / 2.0), uAxis))"))
  assert.ok(BLOOM_GLSL.includes("(t + 0.5 + uBloomPhase) / (4.0 * uBloomSize)"))
  const size = new Vector2(bright.length, bright.length)
  const { half, quarter } = bloomSizes(size)
  const at = (cells: ReadonlyArray<number>, i: number) => cells[i] ?? 0
  const halves = Array.from(
    { length: half.x },
    (_, j) => 0.5 * (at(bright, 2 * j - (phase % 2)) + at(bright, 2 * j - (phase % 2) + 1)),
  )
  const shift = Math.floor(phase / 2)
  const quarters = Array.from({ length: quarter.x }, (_, m) => {
    let sum = 0
    for (let d = -(weights.length - 1); d < weights.length; d++) {
      const first = 2 * (m + d) - shift
      sum += weights[Math.abs(d)]! * (at(halves, first) + at(halves, first + 1))
    }
    return 0.5 * sum
  })
  return bright.map((_, t) => {
    const u = (t + 0.5 + phase) / 4 - 0.5,
      m = Math.floor(u),
      f = u - m
    return (1 - f) * at(quarters, m) + f * at(quarters, m + 1)
  })
}

test("the blur's weights sum to 1 over both sides, so the blur moves light and adds none", () => {
  assert.ok(Math.abs(weights[0]! + 2 * weights.slice(1).reduce((a, b) => a + b, 0) - 1) < 1e-3)
})

test("with the bloom off it reads no texel past the screen; on, a lit texel lights the texels up to its reach and none past it, at every phase", () => {
  const bloom = makeBloom()
  assert.equal(bloomReach(bloom), 0)
  bloom.uBloom.value = true
  const reach = bloomReach(bloom)
  const width = 120,
    lit = 60
  let farthest = 0
  for (let phase = 0; phase < 4; phase++) {
    const bright = Array.from({ length: width }, (_, t) => (t === lit ? 1 : 0))
    const light = chain(bright, phase)
    for (const [t, l] of light.entries())
      if (l > 0) farthest = Math.max(farthest, Math.abs(t - lit))
  }
  assert.equal(farthest, reach)
})

test("a lit texel's light reaches the texels round it in the same shape wherever the view puts it: the cells follow the world's texels", () => {
  const width = 120
  const around = (lit: number, phase: number) => {
    const light = chain(
      Array.from({ length: width }, (_, t) => (t === lit ? 1 : 0)),
      phase,
    )
    return light.slice(lit - 16, lit + 17).map((l) => l.toFixed(9))
  }
  // Scrolled one texel, the lit texel lies one target texel over and the phase moves one with it.
  for (let n = 0; n < 8; n++) assert.deepEqual(around(50 - n, (1 + n) % 4), around(50, 1))
  // A different phase for the same target texel is a different world texel: a different shape.
  assert.notDeepEqual(around(50, 2), around(50, 1))
})
