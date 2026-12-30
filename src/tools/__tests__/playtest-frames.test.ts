import assert from "node:assert/strict"
import { test } from "node:test"
import { Script } from "node:vm"

import { Texture, Vector3 } from "three"

import { GRAPHICS_PRESETS } from "../../render/graphics.ts"
import {
  CELLS,
  compareScript,
  copyCells,
  type Frames,
  framesReport,
  pngOf,
  type TimedGl,
  type Timer,
  timeFrames,
} from "../playtest-frames.ts"

test("compareScript is one script the page can run, importing the base's pixel view", () => {
  for (const sets of [[], [GRAPHICS_PRESETS.low.switches, GRAPHICS_PRESETS.high.switches]]) {
    const script = compareScript("/.research/base/src", sets)
    // Compiled, not run: a syntax error throws here instead of in the page.
    assert.doesNotThrow(() => new Script(script))
    assert.ok(script.includes(`import("/.research/base/src/render/pipeline.ts")`))
  }
})

// Regression: the base's view took the atmosphere's cells alone, so High against High drew the base with every effect off.
test("compareScript draws the base at the page's effect switches: before the frames compared, and after each set it times", async () => {
  const seen: Array<ReadonlyArray<boolean>> = []
  const makeView = (on: boolean, height: number) => {
    const cells = CELLS.map((group) => ({ group, uOn: { value: on } }))
    return {
      ...Object.fromEntries(cells.map(({ group, uOn }) => [group, { uOn }])),
      view: { y: height },
      texelsPerMetre: 16,
      focus: { copy: () => {} },
      resize: () => {},
      render: () => void seen.push(cells.map(({ uOn }) => uOn.value)),
      turn: (to: boolean) => {
        for (const { uOn } of cells) uOn.value = to
      },
    }
  }
  const view = makeView(true, 540)
  const base = makeView(false, 270)
  const gl = {
    drawingBufferWidth: 1,
    drawingBufferHeight: 1,
    readPixels: () => {},
    getExtension: () => null,
  }
  const page = {
    gta: {
      view,
      scene: {},
      renderer: { getContext: () => gl, domElement: { toDataURL: () => "" } },
      graphics: { change: (_: string, level: boolean) => view.turn(level) },
    },
    base: {
      PixelView: function PixelView() {
        return base
      },
    },
    document: { body: {} },
    devicePixelRatio: 1,
    performance,
  }
  const sets = [{ bloom: true }, { bloom: false }] as unknown as Parameters<typeof compareScript>[1]
  const script = compareScript("/base", sets, 1, 1).replace(/await import\([^)]*\)/, "base")
  await new Script(script).runInNewContext(page)
  // Five frames compared or shot, then per set the base's and the page's timed; the page's frame last, at the first set.
  const expected = [true, true, true, true, true, true, true, false, false, true]
  assert.deepEqual(
    seen,
    expected.map((on) => CELLS.map(() => on)),
  )
  // A base drawing half the page's texels shows the page's metres at half its texels per metre.
  assert.equal(base.texelsPerMetre, 8)
})

/** A WebGL2 context that logs the calls `timeFrames` makes; each query reports `ns` once ended. */
const loggingGl = (ns: number, disjoint = false) => {
  const log: Array<string> = []
  const gl: TimedGl = {
    RGBA: 1,
    UNSIGNED_BYTE: 2,
    QUERY_RESULT: 3,
    QUERY_RESULT_AVAILABLE: 4,
    readPixels: (_x, _y, width, height) => void log.push(`read ${width}×${height}`),
    createQuery: () => ({}),
    beginQuery: () => void log.push("begin"),
    endQuery: () => void log.push("end"),
    deleteQuery: () => {},
    getQueryParameter: (_query, name) => (name === 4 ? true : ns),
    getParameter: () => disjoint,
  }
  return { gl, log }
}
const TIMER: Timer = { TIME_ELAPSED_EXT: 5, GPU_DISJOINT_EXT: 6 }

test("timeFrames draws each frame alone: the GPU drained before the first and after each, its query ended first", async () => {
  const { gl, log } = loggingGl(2e6)
  const ms = await timeFrames(gl, TIMER, () => log.push("draw"), 3)
  const frame = ["begin", "draw", "end", "read 1×1"]
  assert.deepEqual(log, ["read 1×1", ...frame, ...frame, ...frame])
  assert.equal(ms, 2)
})

test("timeFrames without the timer drains after each draw too, and a disjoint clock gives NaN", async () => {
  const sync = loggingGl(0)
  await timeFrames(sync.gl, null, () => sync.log.push("draw"), 2)
  assert.deepEqual(sync.log, ["read 1×1", "draw", "read 1×1", "draw", "read 1×1"])
  const disjoint = loggingGl(2e6, true)
  assert.ok(Number.isNaN(await timeFrames(disjoint.gl, TIMER, () => {}, 2)))
})

test("copyCells, as the page script runs it, copies a vector into the base's own and takes a texture or a null as it is", () => {
  const shadowMap = new Texture()
  const page = {
    tShadow: { value: shadowMap },
    uBack: { value: new Vector3(1, 2, 3) },
    tGone: { value: null },
    uOn: { value: true },
    uNew: { value: 1 },
  }
  const back = new Vector3()
  // The base's fresh view: no shadow map yet, a texture the page has dropped, no cell the page added.
  const base: Record<string, { value: unknown }> = {
    tShadow: { value: null },
    uBack: { value: back },
    tGone: { value: new Texture() },
    uOn: { value: false },
  }
  new Script(`(${copyCells.toString()})(page, base)`).runInNewContext({
    page,
    base,
  })
  assert.equal(base.tShadow?.value, shadowMap)
  assert.equal(base.uBack?.value, back)
  assert.deepEqual(back.toArray(), [1, 2, 3])
  assert.equal(base.tGone?.value, null)
  assert.equal(base.uOn?.value, true)
  assert.equal(base.uNew, undefined)
})

test("framesReport: the share of pixels that differ and per set timed the median ms of each view, a disjoint round dropped", () => {
  const frames: Frames = {
    width: 10,
    height: 10,
    itself: { differ: 0, most: 0 },
    branch: { differ: 5, most: 1 },
    clock: "timer",
    timed: [
      { baseMs: [0.9, 0.8, 1.2], branchMs: [0.5, Number.NaN, 0.4, 0.6] },
      // Every round disjoint: no time, not 0 ms.
      { baseMs: [Number.NaN], branchMs: [2] },
    ],
    basePng: "",
    branchPng: "",
  }
  assert.deepEqual(framesReport("a", frames), {
    name: "a",
    itself: { differ: 0, most: 0 },
    branch: { differ: 5, most: 1, share: 0.05 },
    clock: "timer",
    ms: [
      { baseMs: 0.9, branchMs: 0.5 },
      { baseMs: null, branchMs: 2 },
    ],
  })
})

test("pngOf decodes a PNG data URL and refuses anything else", () => {
  assert.deepEqual([...pngOf("data:image/png;base64,iVBORw==")], [0x89, 0x50, 0x4e, 0x47])
  assert.throws(() => pngOf("data:image/jpeg;base64,AA=="), /not a PNG/)
})
