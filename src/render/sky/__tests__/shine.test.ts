import assert from "node:assert/strict"
import { test } from "node:test"

import {
  advanceSparkle,
  ROAD_SHINE,
  SHINE_DIRECT,
  SHINE_FRAGMENT,
  SHINE_KEY_LIGHT,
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
