import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { SILENCE_DB } from "../mixer.ts"
import type { SoundWorker } from "../sound-renderer.ts"
import type { SoundAnswer, SoundRequest } from "../sound-worker.ts"
import { crowded, makeSpeaker } from "../speaker.ts"
import { moo } from "../synth/animals.ts"
import { thunder } from "../synth/thunder.ts"
import type { OneShot, Shots, Voices } from "../types.ts"

test("one-shots past the cap replace the quietest, or are dropped if no louder", () => {
  const playing = [{ gain: 0.3 }, { gain: 0.1 }, { gain: 0.5 }]
  assert.equal(crowded(playing, 0.01, 4), undefined)
  assert.equal(crowded(playing, 0.1, 3), "drop")
  assert.equal(crowded(playing, 0.2, 3), playing[1])
})

test("the speaker stays silent and inert until a trusted gesture", (t) => {
  const errors = t.mock.method(console, "error", () => {})
  const host = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { hidden: false }),
    navigator: {},
  })
  const speaker = makeSpeaker(host as unknown as Window, {} as Voices, {} as Shots)
  // Scripted events are untrusted: they must not try to build an AudioContext (Node has none).
  host.dispatchEvent(new Event("keydown"))
  const at = { gain: 1, pan: 0, cutoff: 20000, cents: 0, wet: 0 }
  speaker.hold("car:1", { kind: "siren" }, at)
  speaker.play({ kind: "bark", big: true }, at, 0)
  speaker.flush()
  speaker.pause(true)
  assert.equal(speaker.context(), undefined)
  assert.equal(speaker.now(), 0)
  assert.equal(speaker.level(), SILENCE_DB)
  assert.equal(errors.mock.callCount(), 0)
})

// Regression: a browser without navigator.userActivation still starts the sound on a trusted gesture.
test("a trusted gesture starts the speaker unless the browser reports no user activation", (t) => {
  const errors = t.mock.method(console, "error", () => {})
  const attempts = (navigator: object): number => {
    const listeners: Array<(event: Event) => void> = []
    const host = Object.assign(new EventTarget(), {
      document: Object.assign(new EventTarget(), { hidden: false }),
      navigator,
      addEventListener: (_: string, listener: (event: Event) => void) => listeners.push(listener),
      removeEventListener: () => {},
    })
    makeSpeaker(host as unknown as Window, {} as Voices, {} as Shots)
    const before = errors.mock.callCount()
    // Node has no AudioContext: an attempt to start fails and logs "audio: cannot start".
    listeners[0]?.({ isTrusted: true } as Event)
    return errors.mock.callCount() - before
  }
  assert.equal(attempts({}), 1, "no userActivation flag: starts")
  assert.equal(attempts({ userActivation: { isActive: true } }), 1, "active: starts")
  assert.equal(attempts({ userActivation: { isActive: false } }), 0, "inactive: waits")
})

/** A speaker started on a stand-in for Web Audio, its clock and its sound worker in the test's hands: what played, from which buffer and when. */
const started = (t: TestContext) => {
  class Param {
    value = 0
    setTargetAtTime() {}
    cancelScheduledValues() {}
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
  const played: Array<{ readonly buffer: AudioBuffer; readonly when: number }> = []
  class Source extends Node {
    readonly buffer: AudioBuffer
    constructor(_: unknown, { buffer }: { readonly buffer: AudioBuffer }) {
      super()
      this.buffer = buffer
    }
    override start(when = 0) {
      played.push({ buffer: this.buffer, when })
    }
  }
  class Context {
    static clock = 0
    sampleRate = 8000
    destination = new Node()
    get currentTime() {
      return Context.clock
    }
    createBuffer(numberOfChannels: number, length: number, rate: number) {
      const data = Array.from({ length: numberOfChannels }, () => new Float32Array(length))
      return {
        numberOfChannels,
        length,
        duration: length / rate,
        getChannelData: (c: number) => data[c]!,
        copyToChannel: (samples: Float32Array, c: number) => data[c]!.set(samples),
      }
    }
    resume() {
      return Promise.resolve()
    }
    suspend() {
      return Promise.resolve()
    }
  }
  const globals = {
    AudioContext: Context,
    GainNode: Node,
    BiquadFilterNode: Node,
    StereoPannerNode: Node,
    ConstantSourceNode: Node,
    DynamicsCompressorNode: Node,
    ConvolverNode: Node,
    AnalyserNode: Node,
    AudioBufferSourceNode: Source,
  }
  Object.assign(globalThis, globals)
  t.after(() => {
    for (const name of Object.keys(globals)) Reflect.deleteProperty(globalThis, name)
  })
  const listeners: Array<(event: Event) => void> = []
  const host = Object.assign(new EventTarget(), {
    document: Object.assign(new EventTarget(), { hidden: false }),
    navigator: {},
    setTimeout: () => 0,
    addEventListener: (_: string, listener: (event: Event) => void) => listeners.push(listener),
  })
  const asked: Array<SoundRequest> = []
  const worker: SoundWorker = {
    onmessage: null,
    onmessageerror: null,
    onerror: null,
    postMessage: (request: SoundRequest) => void asked.push(request),
    terminate: () => {},
  }
  t.mock.timers.enable({ apis: ["setTimeout"] })
  t.mock.method(console, "warn", () => {})
  const errors = t.mock.method(console, "error", () => {})
  const shots = {
    moo,
    thunder,
    explosion: {
      play: () => {
        throw new Error("no blast today")
      },
    },
  } as unknown as Shots
  const speaker = makeSpeaker(host as unknown as Window, {} as Voices, shots, () => worker)
  listeners[0]!({ isTrusted: true } as Event)
  const answer = async (data: SoundAnswer) => {
    worker.onmessage?.({ data } as MessageEvent<SoundAnswer>)
    await Promise.resolve()
  }
  const at = (gain = 1) => ({ gain, pan: 0, cutoff: 20000, cents: 0, wet: 0 })
  return {
    speaker,
    played,
    asked,
    answer,
    worker,
    at,
    errors: () => errors.mock.calls.map((call) => String(call.arguments[0])),
    clock: (seconds: number) => void (Context.clock = seconds),
    /** Plays one sound the page renders, while the worker starts, and has the worker ready. */
    ready: async () => {
      speaker.play({ kind: "moo", size: 1 }, at(), 0)
      assert.equal(played.length, 1, "rendered here, at once")
      await answer({ id: 0 })
      played.length = 0
    },
  }
}
const cow = (): OneShot => ({ kind: "moo", size: 1 })
/** The first sample of what `play` played, to tell the renders apart. */
const first = ({ buffer }: { readonly buffer: AudioBuffer }) => buffer.getChannelData(0)[0]

test("a sound the worker renders plays once its samples come, on time when it had a way to travel, its echo from the same buffer", async (t) => {
  const { speaker, played, asked, answer, at, clock, ready } = started(t)
  await ready()
  clock(10)
  const sound = cow()
  speaker.play(sound, at(), 0)
  speaker.play(sound, at(0.1), 0.5)
  assert.equal(played.length, 0)
  assert.equal(asked.length, 2, "rendered once")
  clock(10.02)
  await answer({ id: 1, samples: new Float32Array([0.25, 0]) })
  assert.deepEqual(
    played.map(({ when }) => when),
    [10.02, 10.5],
    "at once for the sound that waited, the echo when it is due",
  )
  assert.equal(played[0]!.buffer, played[1]!.buffer)
  assert.equal(first(played[0]!), 0.25, "the worker's samples")
})

test("a sound stopped, or replaced by a louder one, while its samples are to come never plays", async (t) => {
  const { speaker, played, answer, at, ready } = started(t)
  await ready()
  const stopped = cow()
  speaker.play(stopped, at(), 0)
  speaker.play(stopped, at(0.1), 0.5)
  speaker.stop(stopped)
  await answer({ id: 1, samples: new Float32Array(2) })
  assert.equal(played.length, 0)
  // One moo sounds still (`ready`'s): two in the worker, the first the quietest, and 29 the page renders fill the 32 places.
  speaker.play(cow(), at(0.5), 0)
  speaker.play(cow(), at(0.6), 0)
  for (let i = 0; i < 29; i++) speaker.play(cow(), at(0.7), 0)
  assert.equal(played.length, 29)
  speaker.play(cow(), at(0.4), 0)
  assert.equal(played.length, 29, "no louder than the quietest: dropped")
  speaker.play(cow(), at(0.9), 0)
  assert.equal(played.length, 30, "louder: in the place of the one waiting")
  await answer({ id: 2, samples: new Float32Array([2, 0]) })
  await answer({ id: 3, samples: new Float32Array([3, 0]) })
  assert.deepEqual(played.slice(30).map(first), [3])
})

test("the sounds a failing worker held play once each, rendered by the page, and so do the later ones", async (t) => {
  const { speaker, played, worker, asked, at, errors, ready, answer } = started(t)
  await ready()
  const sound = cow()
  speaker.play(sound, at(), 0)
  speaker.play(sound, at(0.1), 0.5)
  speaker.play(cow(), at(), 0)
  worker.onerror?.(new Event("error") as ErrorEvent)
  await answer({ id: 1, samples: new Float32Array(2) })
  assert.equal(played.length, 3)
  assert.equal(played[0]!.buffer, played[1]!.buffer, "the echo replays its sound")
  assert.ok(
    played.every(({ buffer }) => buffer.length > 8000),
    "a whole moo each",
  )
  speaker.play(cow(), at(), 0)
  assert.equal(played.length, 4)
  assert.equal(asked.length, 3)
  assert.deepEqual(errors(), [])
})

test("a synth that throws once its samples came is muted, as one that throws at once", async (t) => {
  const { speaker, played, answer, at, errors, ready } = started(t)
  await ready()
  const blast: OneShot = { kind: "explosion", surface: "asphalt" }
  speaker.play(blast, at(), 0)
  await answer({ id: 1, samples: new Float32Array(2) })
  speaker.play(blast, at(), 0)
  assert.equal(played.length, 0)
  assert.deepEqual(errors(), ["audio: the explosion synth failed and is muted"])
})

const flash = (seed: number): OneShot => ({
  kind: "thunder",
  distance: 6000,
  ears: 1.6,
  bolt: false,
  seed,
  celsius: 15,
})
/** Whether a thunder played from its whole render, not from the few samples the tests answer with. */
const whole = ({ buffer }: { readonly buffer: AudioBuffer }) => buffer.length > 8000

test("a thunder rendered ahead in the worker plays when it is due, from the worker's samples, its echo too", async (t) => {
  const { speaker, played, asked, answer, at, clock, ready } = started(t)
  await ready()
  clock(10)
  const sound = flash(1)
  speaker.render(sound, false)
  assert.deepEqual(asked.slice(1), [{ id: 1, rate: 8000, sound }])
  await answer({ id: 1, samples: new Float32Array([0.25, 0]) })
  assert.equal(played.length, 0)
  clock(20)
  speaker.play(sound, at(), 0.1)
  speaker.play(sound, at(0.1), 1)
  await Promise.resolve()
  assert.deepEqual(
    played.map((play) => [first(play), play.when]),
    [
      [0.25, 20.1],
      [0.25, 21],
    ],
  )
  assert.equal(asked.length, 2)
})

test("a thunder due before the worker answered plays once, when its samples come or the worker fails", async (t) => {
  const { speaker, played, answer, worker, at, clock, ready } = started(t)
  await ready()
  clock(10)
  const slow = flash(2)
  speaker.render(slow, false)
  speaker.play(slow, at(), 0.1)
  speaker.play(slow, at(0.1), 1)
  assert.equal(played.length, 0)
  clock(10.3)
  await answer({ id: 1, samples: new Float32Array([0.5, 0]) })
  await Promise.resolve()
  assert.deepEqual(
    played.map((play) => [first(play), play.when]),
    [
      [0.5, 10.3],
      [0.5, 11],
    ],
  )
  const lost = flash(6)
  speaker.render(lost, false)
  speaker.play(lost, at(), 0.1)
  worker.onerror?.(new Event("error") as ErrorEvent)
  await answer({ id: 2, samples: new Float32Array(2) })
  await Promise.resolve()
  assert.deepEqual(played.slice(2).map(whole), [true])
})

test("the page renders a thunder due soon, one the worker does not take and one it fails at, each before its play", async (t) => {
  const { speaker, played, asked, answer, worker, at, errors, ready } = started(t)
  const rendered = t.mock.method(thunder as Required<typeof thunder>, "render")
  const early = flash(3)
  speaker.render(early, false)
  assert.equal(rendered.mock.callCount(), 1, "the worker is not started yet")
  await ready()
  const near = flash(4),
    held = flash(5)
  speaker.render(near, true)
  assert.equal(rendered.mock.callCount(), 2, "due soon")
  speaker.play(near, at(), 0)
  assert.deepEqual(played.map(whole), [true], "at once")
  assert.equal(asked.length, 1, "never the worker's")
  speaker.render(held, false)
  assert.equal(rendered.mock.callCount(), 2, "in the worker")
  assert.equal(asked.length, 2)
  worker.onerror?.(new Event("error") as ErrorEvent)
  await answer({ id: 1, samples: new Float32Array(2) })
  assert.deepEqual(rendered.mock.calls[2]?.arguments, [held, undefined], "at once, on the page")
  for (const sound of [early, held]) speaker.play(sound, at(), 0)
  await Promise.resolve()
  assert.deepEqual(played.map(whole), [true, true, true])
  assert.deepEqual(errors(), [])
})
