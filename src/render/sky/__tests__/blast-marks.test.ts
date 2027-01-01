import assert from "node:assert/strict"
import { test } from "node:test"

import { STEP } from "../../../sim/schema.ts"
import { applyBurns, BURNS_UNIFORMS, burntBy } from "../burns.ts"
import { applyShoves, shove, SHOVE, SHOVE_UNIFORMS } from "../shoves.ts"

test("a burning cell chars as it glows, and is black and dark once it is out", () => {
  const cell = { lit: 100, out: 700 }
  assert.deepEqual(burntBy(cell, 100), [0, 0])
  const [char, glow] = burntBy(cell, 300)
  assert.ok(char > 0.3 && char < 1 && glow === 1)
  assert.deepEqual(burntBy(cell, 700), [1, 0])
})

test("the burns' texture holds the burnt and the burning cells, and none once they mend", () => {
  const texel = (i: number, j: number) => {
    const { data, width } = BURNS_UNIFORMS.uBurns.value.image as {
      data: Uint8Array
      width: number
    }
    const k = 2 * ((j & (width - 1)) * width + (i & (width - 1)))
    return [data[k], data[k + 1]]
  }
  const burning = [{ i: -3, j: 300, lit: 0, out: 600, left: 9 }]
  applyBurns({ burning, burnt: [{ i: 4, j: 5 }] }, 300 * STEP.dt)
  assert.deepEqual(texel(4, 5), [255, 0])
  const [char, glow] = texel(-3, 300)
  assert.ok(char! > 100 && glow! > 100)
  applyBurns({ burning: [], burnt: [] }, 301 * STEP.dt)
  assert.deepEqual([...texel(4, 5), ...texel(-3, 300)], [0, 0, 0, 0])
})

test("the shaders feel the last blasts for as long as they last", () => {
  for (let n = 0; n < 12; n++) shove(n, 0, n / 100)
  applyShoves(1)
  const most = SHOVE_UNIFORMS.uShoves.value.length
  assert.equal(SHOVE_UNIFORMS.uShoveCount.value, most)
  assert.equal(SHOVE_UNIFORMS.uShoves.value[most - 1]!.x, 11)
  applyShoves(1 + SHOVE.lasts)
  assert.equal(SHOVE_UNIFORMS.uShoveCount.value, 0)
})
