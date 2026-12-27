/**
 * The sound worker as the browser runs it, in a thread of its own: `src/audio/sound-worker.ts` itself
 * behind a stand-in for a web worker's scope, its random draws seeded by each request's id so that
 * the page can make the same ones. Shared by `sound-worker.test.ts` and `sound-worker.long-test.ts`.
 *
 * @module audio/__tests__/sound-worker
 */
import assert from "node:assert/strict"
import { once } from "node:events"
import { Worker } from "node:worker_threads"

import type { SoundAnswer, SoundRequest, WorkerSound } from "../sound-worker.ts"
import { renderSpeech } from "../speech/render.ts"
import { renderAnimal } from "../synth/animals.ts"
import { seeded } from "../synth/crash/dsp.ts"
import { renderExplosion } from "../synth/explosion.ts"
import { thunderRender } from "../synth/thunder.ts"

const SCOPE = `
const { parentPort, workerData } = require("node:worker_threads")
globalThis.postMessage = (answer, transfer) => parentPort.postMessage(answer, transfer)
import(workerData.dsp).then(async ({ seeded }) => {
  await import(workerData.worker)
  parentPort.on("message", (data) => {
    Math.random = seeded(data.id)
    globalThis.onmessage({ data })
  })
  parentPort.postMessage("up")
})`

/** Posts the worker a request and gives its answer. */
type Ask = (request: SoundRequest) => Promise<SoundAnswer>

/** Runs `use` with a way to ask the worker, ended when `use` is done. */
export const withWorker = async (use: (ask: Ask) => Promise<void>): Promise<void> => {
  const at = (path: string) => new URL(path, import.meta.url).href
  const worker = new Worker(SCOPE, {
    eval: true,
    workerData: { worker: at("../sound-worker.ts"), dsp: at("../synth/crash/dsp.ts") },
  })
  try {
    await once(worker, "message")
    await use(async (request) => {
      const answer = once(worker, "message")
      // oxlint-disable-next-line unicorn/require-post-message-target-origin
      worker.postMessage(request)
      return ((await answer) as [SoundAnswer])[0]
    })
  } finally {
    await worker.terminate()
  }
}

/** `sound` as the page renders it from the draws of `seed`. */
const onPage = (sound: WorkerSound, rate: number, seed: number): Float32Array => {
  const random = seeded(seed)
  if (sound.kind === "talk") return renderSpeech(sound, false, rate, random)
  if (sound.kind === "explosion") return renderExplosion(sound, rate, random)
  if (sound.kind === "thunder") return thunderRender(sound).samples
  return renderAnimal(sound, rate, random)
}

/** Asserts the worker's samples of every one of `sounds` at `rate` are the page's, bit for bit. */
export const same = async (
  ask: Ask,
  sounds: ReadonlyArray<WorkerSound>,
  rate: number,
): Promise<void> => {
  for (const [i, sound] of sounds.entries()) {
    const { id, samples } = await ask({ id: i + 1, rate, sound }),
      here = onPage(sound, rate, i + 1)
    assert.equal(id, i + 1)
    assert.ok(samples !== undefined && samples.length > rate / 10, `${sound.kind}: no samples`)
    assert.deepEqual(
      Buffer.from(samples.buffer, samples.byteOffset, samples.byteLength),
      Buffer.from(here.buffer, here.byteOffset, here.byteLength),
      `${JSON.stringify(sound)} at ${rate} Hz`,
    )
  }
}
