import assert from "node:assert/strict"
import { test } from "node:test"

import type { Kit } from "../../../types.ts"
import { explosion } from "../../explosion.ts"
import type * as Dsp from "../dsp.ts"
import { BANDS } from "../dsp.ts"
import { crash } from "../index.ts"

/** The module anew, with no loops made yet. */
const fresh = (copy: string): Promise<typeof Dsp> => import(`../dsp.ts?${copy}`)

// Regression: all ten loops were made in one task, a stall on the first key press.
test("the crash and the explosion make their noise loops in turns, never more than two bands in one", async () => {
  let turns = 0,
    done = false
  const count = () => {
    turns++
    if (!done) setTimeout(count, 0)
  }
  setTimeout(count, 0)
  const ctx = { sampleRate: 32000 } as BaseAudioContext
  await Promise.all([crash.prepare!(ctx, {} as Kit), explosion.prepare!(ctx, {} as Kit)])
  done = true
  // Two at once: each makes a pair before the first turn.
  assert.ok(turns >= BANDS.length / 2 - 2, `${turns} turns`)
})

test("loops wanted before they are all made are finished at once, the same as made in one go", async () => {
  const whole = await fresh("whole"),
    split = await fresh("split")
  const ready = split.prepareLoops(48000),
    early = split.bandLoops(48000)
  assert.equal(early.length, BANDS.length)
  assert.deepEqual(early, whole.bandLoops(48000))
  await ready
  assert.equal(split.bandLoops(48000), early)
  assert.equal(early.length, BANDS.length, "none made twice")
})
