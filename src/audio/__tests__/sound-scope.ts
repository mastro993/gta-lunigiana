/**
 * The thread `sound-worker.ts` runs: a stand-in for a web worker's scope round
 * `src/audio/sound-worker.ts`, its random draws seeded by each request's id. A file of its own, not a
 * text: what a thread made from text loads, the slow tests' runner cannot see (src/tools/test-reads.ts).
 *
 * @module audio/__tests__/sound-scope
 */
import { parentPort, type Transferable } from "node:worker_threads"

import { seeded } from "../synth/crash/dsp.ts"

const page = parentPort!
const scope = globalThis as unknown as {
  postMessage: (answer: unknown, transfer: Array<Transferable>) => void
  onmessage: (event: { readonly data: unknown }) => void
}
scope.postMessage = (answer, transfer) => page.postMessage(answer, transfer)
await import("../sound-worker.ts")
page.on("message", (data: { readonly id: number }) => {
  Math.random = seeded(data.id)
  scope.onmessage({ data })
})
// oxlint-disable-next-line unicorn/require-post-message-target-origin
page.postMessage("up")
