import assert from "node:assert/strict"
import { test } from "node:test"

import { drive, SLICE_MS, yielded } from "../slices.ts"

/** Holds the thread for `ms`. */
const spin = (ms: number): void => {
  for (const end = performance.now() + ms; performance.now() < end;);
}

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

test("drive runs the steps to their end and gives what they return, pausing only once a slice has passed", async () => {
  const seen: Array<boolean> = []
  let queued = false
  queue(() => (queued = true))
  function* steps(): Generator<void, string> {
    // a first step shorter than a slice: no pause yet
    spin(1)
    yield
    seen.push(queued)
    // a step past it: the pause comes before the next
    spin(SLICE_MS + 5)
    yield
    seen.push(queued)
    return "done"
  }
  assert.equal(await drive(steps()), "done")
  assert.deepEqual(seen, [false, true])
})
