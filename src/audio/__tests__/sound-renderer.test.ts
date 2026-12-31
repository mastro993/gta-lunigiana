import assert from "node:assert/strict"
import { type TestContext, test } from "node:test"

import { makeSoundRenderer, type SoundWorker } from "../sound-renderer.ts"
import type { SoundAnswer, SoundRequest } from "../sound-worker.ts"
import type { OneShot } from "../types.ts"

const RATE = 48000
const moo = (): OneShot => ({ kind: "moo", size: 1 })
const thunder = (seed: number): OneShot => ({
  kind: "thunder",
  distance: 3000,
  ears: 1.6,
  bolt: true,
  seed,
  celsius: 15,
})

/** A renderer on a worker that does nothing on its own: what the page asked of it, and how to answer or fail it. */
const rig = (t: TestContext, make?: () => SoundWorker) => {
  t.mock.timers.enable({ apis: ["setTimeout"] })
  const warned = t.mock.method(console, "warn", () => {})
  const asked: Array<SoundRequest> = []
  let made = 0,
    ended = 0
  const worker: SoundWorker = {
    onmessage: null,
    onmessageerror: null,
    onerror: null,
    postMessage: (request: SoundRequest) => void asked.push(request),
    terminate: () => void ended++,
  }
  const samplesOf = makeSoundRenderer(() => {
    made++
    return make?.() ?? worker
  })
  const answer = (data: SoundAnswer) => worker.onmessage?.({ data } as MessageEvent<SoundAnswer>)
  const ready = () => {
    assert.equal(samplesOf(moo(), RATE), undefined)
    answer({ id: asked[0]!.id })
  }
  return {
    samplesOf,
    /** The samples to come of `sound`, handed to the worker. */
    coming: (sound = moo()) => {
      const samples = samplesOf(sound, RATE)
      assert.ok(samples !== undefined, "handed to the worker")
      return samples
    },
    asked,
    answer,
    ready,
    worker,
    counts: () => ({ made, ended, warned: warned.mock.callCount() }),
  }
}

test("the sound worker starts with the first one-shot, whatever its kind, and the page renders until it is ready", async (t) => {
  const { samplesOf, asked, answer, counts } = rig(t)
  assert.equal(counts().made, 0)
  assert.equal(samplesOf({ kind: "bark", big: true }, RATE), undefined)
  assert.equal(samplesOf(moo(), RATE), undefined)
  assert.equal(counts().made, 1)
  assert.deepEqual(asked, [{ id: 0, rate: RATE }], "asked to get ready, once")
  answer({ id: 0 })
  assert.equal(samplesOf({ kind: "bark", big: true }, RATE), undefined, "still the page's")
  const sound = moo(),
    coming = samplesOf(sound, RATE)
  assert.deepEqual(asked.slice(1), [{ id: 1, rate: RATE, sound }])
  assert.equal(samplesOf(sound, RATE), coming, "an echo waits for the same samples")
  assert.equal(asked.length, 2)
  const samples = new Float32Array(4)
  answer({ id: 1, samples })
  assert.equal(await coming, samples)
})

test("a sound whose render throws in the worker is the page's, and the worker goes on", async (t) => {
  const { coming, answer, ready, counts } = rig(t)
  ready()
  const first = coming(),
    second = coming()
  answer({ id: 1 })
  assert.equal(await first, undefined)
  const samples = new Float32Array(4)
  answer({ id: 2, samples })
  assert.equal(await second, samples)
  assert.equal(counts().ended, 0)
})

test("the worker holds two sounds at most: the page renders a third at once", async (t) => {
  const { samplesOf, coming, asked, answer, ready } = rig(t)
  ready()
  const first = coming()
  void coming()
  const third = moo()
  assert.equal(samplesOf(third, RATE), undefined)
  assert.equal(asked.length, 3)
  answer({ id: 1, samples: new Float32Array(4) })
  await first
  assert.equal(samplesOf(third, RATE), undefined, "its echo replays the page's render")
  void coming()
  assert.equal(asked.length, 4)
})

test("a thunder has the worker alone: the page renders it while the worker holds anything, and whatever comes while it renders", async (t) => {
  const { samplesOf, coming, asked, answer, ready } = rig(t)
  ready()
  const call = coming()
  assert.equal(samplesOf(thunder(1), RATE), undefined, "behind a call")
  answer({ id: 1, samples: new Float32Array(4) })
  await call
  const rolling = coming(thunder(2))
  assert.equal(samplesOf(moo(), RATE), undefined, "a call never waits behind a thunder")
  assert.equal(samplesOf(thunder(3), RATE), undefined)
  assert.equal(asked.length, 3)
  answer({ id: 2, samples: new Float32Array(8) })
  assert.equal((await rolling)?.length, 8)
  void coming()
  void coming()
})

/** Every way the browser can fail a worker that was running. */
const FAILURES = {
  "a script error": ({ worker }: ReturnType<typeof rig>) => {
    let prevented = 0
    worker.onerror?.({
      message: "boom",
      preventDefault: () => prevented++,
    } as unknown as ErrorEvent)
    assert.equal(prevented, 1, "kept from the page's own error handlers")
  },
  "an unreadable answer": ({ worker }: ReturnType<typeof rig>) =>
    worker.onmessageerror?.(new MessageEvent("messageerror")),
  "a post that throws": ({ worker, samplesOf }: ReturnType<typeof rig>) => {
    worker.postMessage = () => {
      throw new Error("cannot be cloned")
    }
    void samplesOf(moo(), RATE)
  },
} as const
for (const [name, fail] of Object.entries(FAILURES))
  test(`after ${name} the page renders the sound the worker held, its echo and every later one`, async (t) => {
    const it = rig(t)
    it.ready()
    const sound = moo(),
      held = [it.coming(sound), it.coming(sound)]
    fail(it)
    assert.deepEqual(await Promise.all(held), [undefined, undefined])
    assert.equal(it.samplesOf(moo(), RATE), undefined)
    assert.equal(await it.samplesOf(sound, RATE), undefined, "a late echo too")
    // An answer already under way when it failed changes nothing.
    it.answer({ id: 1, samples: new Float32Array(4) })
    t.mock.timers.tick(60_000)
    assert.deepEqual(it.counts(), { made: 1, ended: 1, warned: 1 })
  })

test("a worker silent for a second while it holds a sound is ended; one that keeps answering is not", async (t) => {
  const { coming, answer, ready, counts } = rig(t)
  ready()
  t.mock.timers.tick(60_000)
  assert.equal(counts().ended, 0, "it holds nothing: no answer is due")
  const queue = [coming()]
  for (let id = 1; id <= 8; id++) {
    queue.push(coming())
    t.mock.timers.tick(900)
    answer({ id, samples: new Float32Array(id) })
  }
  assert.deepEqual(
    (await Promise.all(queue.slice(0, 8))).map((samples) => samples?.length),
    [1, 2, 3, 4, 5, 6, 7, 8],
  )
  queue.push(coming())
  // The page stood still for over a second: the timer runs before the answer it kept from being read.
  t.mock.timers.tick(1000)
  answer({ id: 9, samples: new Float32Array(9) })
  t.mock.timers.tick(1000)
  assert.equal(counts().ended, 0)
  t.mock.timers.tick(100)
  assert.equal((await queue[8])?.length, 9)
  assert.equal(await queue[9], undefined)
  assert.deepEqual(counts(), { made: 1, ended: 1, warned: 1 })
})

test("without workers the page renders every sound", (t) => {
  const none = rig(t, () => {
    throw new ReferenceError("Worker is not defined")
  })
  assert.equal(none.samplesOf(moo(), RATE), undefined)
  assert.equal(none.samplesOf(moo(), RATE), undefined)
  assert.deepEqual(none.counts(), { made: 1, ended: 0, warned: 1 })
})

test("a worker whose script does not load is not tried again", (t) => {
  const { samplesOf, worker, counts } = rig(t)
  assert.equal(samplesOf(moo(), RATE), undefined)
  worker.onerror?.(new Event("error") as ErrorEvent)
  assert.equal(samplesOf(moo(), RATE), undefined)
  assert.deepEqual(counts(), { made: 1, ended: 1, warned: 1 })
})
