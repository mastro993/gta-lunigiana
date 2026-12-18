import assert from "node:assert/strict"
import { test } from "node:test"

import { advanceSparkle, SHINE_FRAGMENT, SPARKLE } from "../shine.ts"

/** A water cell's tick at `phase`, as the shader takes it: the phase plus the cell's own offset in [0, 1), floored, modulo the wrap. */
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
