import assert from "node:assert/strict"
import { test } from "node:test"

import type { Session } from "../cdp.ts"
import { watchWorker, workerBytesBy } from "../playtest-warm.ts"

test("workerBytesBy: only the worker's requests that ended by the first frame count", () => {
  const fetches = [
    { bytes: 5_849_685, endedAt: 100.2 },
    { bytes: 400_000, endedAt: 100.9 },
    { bytes: 12, endedAt: 101 },
  ]
  assert.equal(workerBytesBy(fetches, 100.5), 5_849_685)
  assert.equal(workerBytesBy(fetches, 101), 6_249_697)
  assert.equal(workerBytesBy(fetches, 99), 0)
})

test("watchWorker: logs a request's size and end time from its start's wall time, and ignores one that never started", async () => {
  const handlers = new Map<string, (params: Record<string, unknown>) => void>()
  const sent: Array<string> = []
  const worker: Session = {
    send: (method) => {
      sent.push(method)
      return Promise.resolve({}) as never
    },
    on: (method, handler) => void handlers.set(method, handler),
    close: () => Promise.resolve(),
  }
  const ended = await watchWorker(worker)
  assert.deepEqual(sent, ["Network.enable", "Network.setCacheDisabled"])
  handlers.get("Network.requestWillBeSent")!({ requestId: "1", wallTime: 1000, timestamp: 50 })
  handlers.get("Network.loadingFinished")!({
    requestId: "1",
    timestamp: 52.5,
    encodedDataLength: 700,
  })
  handlers.get("Network.loadingFinished")!({ requestId: "2", timestamp: 53, encodedDataLength: 9 })
  assert.deepEqual(ended(), [{ bytes: 700, endedAt: 1002.5 }])
})
