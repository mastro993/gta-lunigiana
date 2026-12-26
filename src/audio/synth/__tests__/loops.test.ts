import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { allOf, type Steps } from "../../buffers.ts"
import { bubbleSteps } from "../bubbles.ts"
import { loopsOf } from "../loops.ts"
import { rain, roof } from "../rain.ts"
import { LAYERS, scrape, surfaceSteps } from "../scrape.ts"
import { water } from "../water.ts"

/** A small deterministic random source, so the checks never flake. */
const seeded = (seed: number) => () => (seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32

const RATE = 8000
/** A context that only makes buffers, and those it made. */
const context = (sampleRate = RATE) => {
  const made: Array<Float32Array<ArrayBuffer>> = [],
    rates: Array<number> = []
  const ctx = {
    sampleRate,
    createBuffer: (_: number, __: number, rate: number) => {
      rates.push(rate)
      const buffer = { samples: new Float32Array() }
      return Object.assign(buffer, {
        copyToChannel: (samples: Float32Array<ArrayBuffer>) => {
          buffer.samples = samples
          made.push(samples)
        },
      })
    },
  } as unknown as BaseAudioContext
  return { ctx, made, rates }
}
const samplesOf = (buffer: AudioBuffer) =>
  (buffer as unknown as { readonly samples: Float32Array }).samples

/** The clock and the pauses in the test's hands: `task` delivers the next message and all that follows from it, `spend` passes time. */
const clock = (t: TestContext) => {
  let now = 0
  t.mock.method(performance, "now", () => now)
  const posted: Array<() => void> = []
  t.mock.property(
    globalThis,
    "MessageChannel",
    class {
      port1 = { onmessage: () => {}, close: () => {} }
      port2 = {
        postMessage: () => void posted.push(() => this.port1.onmessage()),
      }
    } as unknown as typeof MessageChannel,
  )
  return {
    spend: (ms: number) => void (now += ms),
    task: async () => {
      posted.shift()?.()
      await new Promise<void>((resolve) => {
        setImmediate(resolve)
      })
    },
  }
}

test("loops are made ahead one after another, 2 ms a task, each once", async (t) => {
  const { spend, task } = clock(t),
    { ctx, made } = context(),
    log: Array<string> = []
  const loops = loopsOf(["a", "b"], function* (key): Steps {
    for (let i = 0; i < 5; i++) {
      log.push(key)
      spend(1)
      yield
    }
    return new Float32Array(1)
  })
  const ready = loops.prepare(ctx),
    tasks: Array<string> = []
  assert.equal(log.length, 0, "nothing in the caller's own task")
  while (made.length < 2) {
    await task()
    tasks.push(log.splice(0).join(""))
  }
  await ready
  assert.deepEqual(tasks, ["aa", "aa", "a", "bb", "bb", "b"])
  const again = loops.prepare(ctx)
  await task()
  await task()
  await again
  loops.get(ctx, "a")
  assert.equal(log.length, 0)
  loops.get(context().ctx, "a")
  assert.equal(log.length, 5, "another context has its own")
})

// Regression: a wall's first scrape and a river first heard made their loops in the frame that plays them, 29 ms and more.
// Rain's first sound took 22 ms of its frame, its drumming on a car 25.
test("the grinds, the waters, the rain and its drumming are made ahead: nine loops, three, two and one, no more once they are there", async (t) => {
  const { task } = clock(t),
    // Not `RATE`: nearly every bubble of the rain rings above what 8 kHz holds.
    sampleRate = 44100
  for (const [voice, loops] of [
    [scrape, 9],
    [water, 3],
    [rain, 2],
    [roof, 1],
  ] as const) {
    const { ctx, made, rates } = context(sampleRate),
      ready = voice.prepare!(ctx)
    let tasks = 0
    for (; made.length < loops; tasks++) await task()
    await ready
    assert.equal(tasks, loops, "never two in a task, however fast")
    // The drumming holds nothing above 3.5 kHz: at its own 16 kHz.
    assert.deepEqual(new Set(rates), new Set([voice === roof ? 16000 : sampleRate]))
    assert.ok(
      made.every((samples, i) => samples.length >= 3 * rates[i]! && samples.some((v) => v !== 0)),
    )
  }
})

test("a loop wanted before it is done is finished at once, the same as made in one go whatever is drawn in between", async (t) => {
  const { spend, task } = clock(t),
    { ctx, made } = context()
  const renders = {
    stone: (random: () => number) => surfaceSteps(LAYERS.stone.texture, RATE, random),
    stream: (random: () => number) =>
      bubbleSteps(RATE, 3, { rate: 800, rMin: 0.0003, rMax: 0.008, gamma: 1.5, xi: 0.1 }, random),
  }
  let begun = 0
  const loops = loopsOf(["stone", "stream"], function* (key): Steps {
    begun++
    const steps = renders[key](seeded(3))
    for (let step = steps.next(); ; step = steps.next()) {
      if (step.done === true) return step.value
      spend(1)
      yield
    }
  })
  const ready = loops.prepare(ctx)
  await task()
  await task()
  assert.equal(made.length, 0, "under way")
  for (const key of ["stone", "stream"] as const) {
    const loop = loops.get(ctx, key)
    assert.deepEqual(samplesOf(loop), allOf(renders[key](seeded(3))))
    assert.equal(loops.get(ctx, key), loop)
  }
  await task()
  await task()
  await ready
  assert.deepEqual([begun, made.length], [2, 2], "none made twice")
})

test("a render that throws is begun anew by whoever asks next", async (t) => {
  const { task } = clock(t),
    { ctx } = context()
  let fails = true
  const loops = loopsOf(["a"], function* (): Steps {
    yield
    if (fails) throw new Error("no memory")
    return new Float32Array([1])
  })
  const ready = assert.rejects(loops.prepare(ctx), /no memory/)
  await task()
  await ready
  assert.throws(() => loops.get(ctx, "a"), /no memory/)
  fails = false
  assert.deepEqual(samplesOf(loops.get(ctx, "a")), new Float32Array([1]))
})
