import assert from "node:assert/strict"
import { test } from "node:test"

import { drive, SLICE_MS, yielded } from "../slices.ts"

/** Runs `task` in a task of its own, ahead of the ones queued after it. */
const queue = (task: () => void): void => {
  const channel = new MessageChannel()
  channel.port1.onmessage = () => {
    channel.port1.close()
    task()
  }
  channel.port2.postMessage(undefined)
}

test("yielded resolves in a later task: what is queued before it runs first", async () => {
  const order: Array<string> = []
  queue(() => order.push("queued"))
  await yielded()
  order.push("yielded")
  assert.deepEqual(order, ["queued", "yielded"])
})

test("drive runs the steps to their end and gives what they return, pausing only once a slice has passed", async (t) => {
  // the test's own clock: on a busy machine a step meant to be short could outlast a slice
  let now = 0
  t.mock.method(performance, "now", () => now)
  const seen: Array<boolean> = []
  let queued = false
  queue(() => (queued = true))
  function* steps(): Generator<void, string> {
    // a first step shorter than a slice: no pause yet
    now += 1
    yield
    seen.push(queued)
    // a step that fills it: the pause comes before the next
    now += SLICE_MS - 1
    yield
    seen.push(queued)
    return "done"
  }
  assert.equal(await drive(steps()), "done")
  assert.deepEqual(seen, [false, true])
})
