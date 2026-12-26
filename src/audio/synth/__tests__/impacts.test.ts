import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { type TestContext, test } from "node:test"

import { VEHICLE_MODELS, type VehicleModel } from "../../../sim/vehicles.ts"
import type { Kit, ShotIo } from "../../types.ts"
import { CRANK, ignition } from "../impacts.ts"

/** A clip in these tests: what the graph it was rendered from was made of. */
interface Clip {
  readonly length: number
  readonly graph: string
}
/** An offline context's graph as it was built: every node, option, connection and scheduled value in order. */
interface Offline {
  readonly length: number
  readonly log: Array<unknown>
}

/**
 * Web Audio stood in for: an offline "render" gives samples that are a digest of the graph, so two clips are equal
 * exactly when their graphs are. A render ends when `finish` is called on it, or `fail`.
 */
const webAudio = (t: TestContext) => {
  const renders: Array<{ readonly finish: () => void; readonly fail: () => void }> = [],
    played: Array<{ readonly clip: Clip; readonly when: number }> = []
  let nodes = 0
  const logOf = (ctx: unknown): Array<unknown> => (ctx as Partial<Offline>).log ?? []
  class Param {
    readonly #log: Array<unknown>
    readonly #name: string
    constructor(log: Array<unknown>, name: string) {
      this.#log = log
      this.#name = name
      for (const method of [
        "setValueAtTime",
        "setTargetAtTime",
        "linearRampToValueAtTime",
        "exponentialRampToValueAtTime",
      ])
        Object.assign(this, {
          [method]: (...values: ReadonlyArray<number>) =>
            void this.#log.push([this.#name, method, ...values]),
        })
    }
    toJSON() {
      return this.#name
    }
  }
  class Node {
    readonly log: Array<unknown>
    readonly id: number
    readonly options: { readonly buffer?: Clip }
    onended: (() => void) | null = null
    constructor(ctx: unknown, options: { readonly buffer?: Clip } = {}) {
      this.log = logOf(ctx)
      this.options = options
      // Numbered within its own graph, so a graph reads the same whichever was built before it.
      this.id = this.log.length === 0 ? nodes++ : this.log.length
      this.log.push([new.target.name, this.id, options])
      for (const name of ["gain", "frequency", "detune", "offset", "Q", "playbackRate"])
        Object.assign(this, { [name]: new Param(this.log, `${this.id}.${name}`) })
    }
    connect<T>(to: T): T {
      this.log.push(["connect", this.id, to])
      return to
    }
    disconnect() {}
    start(when = 0, offset = 0) {
      this.log.push(["start", this.id, when, offset])
      if (this.options.buffer?.graph !== undefined) played.push({ clip: this.options.buffer, when })
    }
    stop() {}
    toJSON() {
      return this.id
    }
  }
  const named = (name: string) => ({ [name]: class extends Node {} })[name]
  class PeriodicWave {
    readonly wave: ReadonlyArray<number>
    constructor(_ctx: unknown, { real }: { readonly real: Float32Array }) {
      this.wave = [...real]
    }
  }
  class OfflineAudioContext implements Offline {
    readonly log: Array<unknown> = [["graph"]]
    readonly destination = "destination"
    readonly currentTime = 0
    readonly length: number
    constructor({ length }: { readonly length: number }) {
      this.length = length
    }
    startRendering() {
      const digest = createHash("sha256").update(JSON.stringify(this.log)).digest(),
        samples = Float32Array.from(digest, (byte) => byte / 255 - 0.5)
      return new Promise((resolve, reject) => {
        renders.push({
          finish: () => resolve({ getChannelData: () => samples }),
          fail: () => reject(new Error("no render")),
        })
      })
    }
  }
  const stubs = {
    ...Object.fromEntries(
      [
        "GainNode",
        "BiquadFilterNode",
        "WaveShaperNode",
        "AudioBufferSourceNode",
        "ConstantSourceNode",
        "OscillatorNode",
      ].map((name) => [name, named(name)]),
    ),
    PeriodicWave,
    OfflineAudioContext,
  }
  Object.assign(globalThis, stubs)
  // A bake draws where its noise starts: one draw for all, so only the graph tells two clips apart.
  t.mock.method(Math, "random", () => 0.37)
  t.after(() => {
    for (const name of Object.keys(stubs)) Reflect.deleteProperty(globalThis, name)
  })
  const noise = (duration: number) => ({ duration }) as AudioBuffer,
    kit: Kit = {
      white: noise(4),
      pink: noise(4),
      brown: noise(4),
      crackle: noise(3),
      gust: noise(64),
    }
  /** A live context, its clock at `currentTime`. */
  const live = (currentTime = 0) =>
    ({
      sampleRate: 48000,
      currentTime,
      createBuffer: (_channels: number, length: number) => {
        const clip = { length, graph: "", duration: length / 48000 }
        return Object.assign(clip, {
          copyToChannel: (samples: Float32Array) => void (clip.graph = samples.join()),
        })
      },
    }) as unknown as AudioContext
  const io = (ctx: AudioContext): ShotIo => ({ ctx, kit, out: new Node(ctx) as never })
  return { renders, played, kit, live, io }
}

/** Lets every settled promise run on. */
const settle = () =>
  new Promise<void>((resolve) => {
    setImmediate(resolve)
  })
const starting = (model: VehicleModel) => ({ kind: "ignition", model }) as const

/** Every model's clip on a context of its own, the first bakes asked for by plays of `first`, in that order. */
const clipsOf = async (t: TestContext, first: ReadonlyArray<VehicleModel>) => {
  const { renders, played, kit, live, io } = webAudio(t),
    ctx = live()
  for (const model of first) ignition.play(io(ctx), starting(model), 0)
  const ready = ignition.prepare!(ctx, kit)
  let done = 0
  while (done < VEHICLE_MODELS.length) {
    assert.ok(renders.length > done, `stuck after ${done} bakes`)
    renders[done++]!.finish()
    await settle()
  }
  await ready
  played.length = 0
  for (const model of VEHICLE_MODELS) ignition.play(io(ctx), starting(model), 0)
  assert.equal(renders.length, VEHICLE_MODELS.length, "a bake for each model, none twice")
  return new Map(VEHICLE_MODELS.map((model, i) => [model, played[i]!.clip.graph]))
}

// Regression: every model's engine graph was built in one task, a stall on the first key press (470 ms with the CPU slowed 4x).
test("the ignitions bake one model at a time, each only once however often they are asked for", async (t) => {
  const { renders, kit, live } = webAudio(t),
    ctx = live()
  const ready = Promise.all([ignition.prepare!(ctx, kit), ignition.prepare!(ctx, kit)])
  for (let k = 0; k < VEHICLE_MODELS.length; k++) {
    await settle()
    assert.equal(renders.length, k + 1, "the next bake waits for the last")
    renders[k]!.finish()
  }
  await ready
  await ignition.prepare!(ctx, kit)
  assert.equal(renders.length, VEHICLE_MODELS.length)
})

test("a model's ignition is the same clip whatever is baked before it, and no two models share one", async (t) => {
  const inTurn = await clipsOf(t, []),
    backwards = await clipsOf(t, [...VEHICLE_MODELS].reverse())
  assert.deepEqual(backwards, inTurn)
  assert.equal(new Set(inTurn.values()).size, VEHICLE_MODELS.length)
})

// Regression: an engine started before the bakes were done made no sound at all.
test("an ignition asked for before its turn bakes at once and plays whole, once", async (t) => {
  const { renders, played, kit, live, io } = webAudio(t),
    ctx = live(2),
    ready = ignition.prepare!(ctx, kit)
  assert.equal(renders.length, 1)
  const end = ignition.play(io(ctx), starting("bus"), 2)
  assert.equal(renders.length, 2, "its bake does not wait for the ones before it")
  assert.ok(end >= 2 + CRANK.bus.seconds + 0.9, `its emitter is freed at ${end}`)
  renders[1]!.finish()
  await settle()
  assert.deepEqual(
    played.map(({ clip, when }) => [clip.length, when]),
    [[32, 2]],
  )
  for (let k = 0; k < VEHICLE_MODELS.length; k++) {
    renders[k]!.finish()
    await settle()
  }
  await ready
  assert.equal(renders.length, VEHICLE_MODELS.length)
  assert.equal(played.length, 1)
})

test("a bake that fails is reported by prepare alone: the play before it neither throws nor sounds", async (t) => {
  const { renders, played, kit, live, io } = webAudio(t),
    ctx = live()
  ignition.play(io(ctx), starting("panda"), 0)
  const ready = assert.rejects(ignition.prepare!(ctx, kit), /no render/)
  renders[0]!.fail()
  await ready
  assert.equal(played.length, 0)
})
