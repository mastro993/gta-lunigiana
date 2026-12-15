import assert from "node:assert/strict"
import { test } from "node:test"
import { Script } from "node:vm"

import { compareScript, type Frames, framesReport, pngOf } from "../playtest-frames.ts"

test("compareScript is one script the page can run, importing the base's pixel view", () => {
  const script = compareScript("/.research/base/src")
  // Compiled, not run: a syntax error throws here instead of in the page.
  assert.doesNotThrow(() => new Script(script))
  assert.ok(script.includes(`import("/.research/base/src/render/pipeline.ts")`))
})

test("framesReport: the share of pixels that differ and the median ms of each view, a disjoint round dropped", () => {
  const frames: Frames = {
    width: 10,
    height: 10,
    itself: { differ: 0, most: 0 },
    branch: { differ: 5, most: 1 },
    clock: "timer",
    baseMs: [0.9, 0.8, 1.2],
    branchMs: [0.5, Number.NaN, 0.4, 0.6],
    basePng: "",
    branchPng: "",
  }
  assert.deepEqual(framesReport("a", frames), {
    name: "a",
    itself: { differ: 0, most: 0 },
    branch: { differ: 5, most: 1, share: 0.05 },
    clock: "timer",
    baseMs: 0.9,
    branchMs: 0.5,
  })
  // Every round disjoint: no time, not 0 ms.
  assert.equal(framesReport("a", { ...frames, baseMs: [Number.NaN] }).baseMs, null)
})

test("pngOf decodes a PNG data URL and refuses anything else", () => {
  assert.deepEqual([...pngOf("data:image/png;base64,iVBORw==")], [0x89, 0x50, 0x4e, 0x47])
  assert.throws(() => pngOf("data:image/jpeg;base64,AA=="), /not a PNG/)
})
