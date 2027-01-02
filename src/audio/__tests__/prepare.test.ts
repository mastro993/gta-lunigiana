import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { makeSpeaker } from "../speaker.ts"
import type { Shots, Voices } from "../types.ts"

/** A speaker on a stand-in for Web Audio that makes no sound, started by a first key press. */
const started = (t: TestContext, voices: object, shots: object) => {
  class Param {
    setTargetAtTime() {}
  }
  class Node {
    gain = new Param()
    frequency = new Param()
    pan = new Param()
    offset = new Param()
    connect<T>(to: T): T {
      return to
    }
    disconnect() {}
    start() {}
    stop() {}
  }
  class AudioContext {
    sampleRate = 8000
    currentTime = 0
    destination = new Node()
    createBuffer(_: number, length: number) {
      return { getChannelData: () => new Float32Array(length), copyToChannel: () => {} }
    }
    resume() {
      return Promise.resolve()
    }
    suspend() {
      return Promise.resolve()
    }
  }
  const globals = {
    AudioContext,
    GainNode: Node,
    BiquadFilterNode: Node,
    StereoPannerNode: Node,
    ConstantSourceNode: Node,
    DynamicsCompressorNode: Node,
    ConvolverNode: Node,
    AnalyserNode: Node,
    AudioBufferSourceNode: Node,
  }
  Object.assign(globalThis, globals)
  t.after(() => {
    for (const name of Object.keys(globals)) Reflect.deleteProperty(globalThis, name)
  })
  const listeners: Array<(event: Event) => void> = []
  const host = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { hidden: false }),
    navigator: {},
    setTimeout,
    addEventListener: (_: string, listener: (event: Event) => void) => listeners.push(listener),
  })
  const speaker = makeSpeaker(host as unknown as Window, voices as Voices, shots as Shots)
  listeners[0]!({ isTrusted: true } as Event)
  return speaker
}
/** Waits until everything that could run has run. */
const settle = () =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, 20)
  })

test("the voices prepare after every shot has, one after another, and one that fails is not muted", async (t) => {
  const errors = t.mock.method(console, "error", () => {}),
    unhandled = t.mock.fn()
  process.on("unhandledRejection", unhandled)
  t.after(() => process.off("unhandledRejection", unhandled))
  const log: Array<string> = [],
    done = new Map<string, () => void>()
  const slow = (name: string) => ({
    prepare: () => {
      log.push(name)
      return new Promise<void>((resolve) => {
        done.set(name, resolve)
      })
    },
  })
  const voice = (name: string, prepare: object) =>
    Object.assign(() => (log.push(`${name} heard`), { update: () => {}, stop: () => {} }), prepare)
  const speaker = started(
    t,
    {
      scrape: voice("scrape", { prepare: () => Promise.reject(new Error("no memory")) }),
      wind: voice("wind", {}),
      water: voice("water", slow("water")),
      fire: voice("fire", slow("fire")),
    },
    {
      step: slow("step"),
      door: slow("door"),
      thud: { prepare: () => Promise.reject(new Error("no thud")) },
      moo: {},
    },
  )
  let ready = false
  void speaker.ready().then(() => (ready = true))
  await settle()
  assert.deepEqual(log, ["step", "door"])
  done.get("step")!()
  await settle()
  assert.deepEqual(log, ["step", "door"], "a shot is still at it")
  done.get("door")!()
  await settle()
  assert.deepEqual(log, ["step", "door", "water"])
  assert.ok(ready, "the one-shots are ready while the voices' loops are still made")
  done.get("water")!()
  await settle()
  assert.deepEqual(log, ["step", "door", "water", "fire"])
  const at = { gain: 1, pan: 0, cutoff: 20000, cents: 0, wet: 0 }
  speaker.hold("wall", { kind: "scrape", speed: 5, material: "stone" }, at)
  assert.equal(log.at(-1), "scrape heard")
  assert.deepEqual(
    errors.mock.calls.map((call) => String(call.arguments[0])),
    ["audio: the thud synth failed and is muted"],
  )
  assert.equal(unhandled.mock.callCount(), 0)
})
