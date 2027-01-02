import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

import {
  BYTES_BEFORE_FIRST_FRAME,
  longestBefore,
  type Measures,
  perfReport,
} from "../playtest-perf.ts"

/** 600 frames at 60 Hz, ten of them doubled: 10.1 s. */
const SMOOTH = [
  ...Array.from({ length: 590 }, () => 16.7),
  ...Array.from({ length: 10 }, () => 33.4),
]

/** 100 frames, ten of them doubled: the 95th percentile breaks its budget. */
const JANKY = Array.from({ length: 100 }, (_, k) => (k < 90 ? 16.7 : 33.4))

/** A cold start within every budget, its bytes, longest task and heap far past any start's: they are reported, not held. */
const WITHIN: Measures = {
  firstFrameS: 0.82,
  downloadMB: 50,
  longestLoadTaskMs: 614.2,
  frames: SMOOTH,
  heapMB: 2048.4,
}

test("perfReport: a start within every budget breaks none, whatever its bytes, longest task and heap, and reports each number", () => {
  const { numbers, over } = perfReport(WITHIN)
  assert.deepEqual(over, [])
  assert.deepEqual(numbers, {
    firstFrameS: 0.82,
    downloadMB: 50,
    longestLoadTaskMs: 614,
    p95FrameMs: 16.7,
    heapMB: 2048,
    fps: 58.9,
    p99FrameMs: 33.4,
    slowestFrameMs: 33.4,
  })
})

test("perfReport: each budget fails alone once past its ceiling", () => {
  const past: ReadonlyArray<[Partial<Measures>, string]> = [
    [{ firstFrameS: 0.91 }, "firstFrameS 0.91 > 0.9"],
    [{ frames: JANKY }, "p95FrameMs 33.4 > 17.5"],
  ]
  for (const [change, broken] of past)
    assert.deepEqual(perfReport({ ...WITHIN, ...change }).over, [broken])
})

test("perfReport: a warm start is held to 0.5 MB, compared to the byte, and the frames, not the cold start's first frame or a heap", () => {
  const at = (bytes: number, change: Partial<Measures> = {}) =>
    perfReport({ ...WITHIN, firstFrameS: 9, downloadMB: bytes / 1e6, ...change }, true)
  assert.deepEqual(at(500_000).over, [])
  assert.deepEqual(at(500_001).over, ["downloadMB 0.500001 > 0.5"])
  assert.equal(at(500_001).numbers["downloadMB"], 0.5)
  assert.deepEqual(at(12_000, { frames: JANKY }).over, ["p95FrameMs 33.4 > 17.5"])
})

test("perfReport: no frames read as none, not as a fault", () => {
  const { numbers } = perfReport({ ...WITHIN, frames: [] })
  assert.equal(numbers["fps"], 0)
  assert.equal(numbers["p95FrameMs"], 0)
})

test("longestBefore: only tasks that began before the first frame count", () => {
  const tasks: ReadonlyArray<readonly [number, number]> = [
    [100, 80],
    [900, 600],
    [2000, 700],
  ]
  assert.equal(longestBefore(tasks, 1500), 600)
  assert.equal(longestBefore(tasks, 50), 0)
})

test("BYTES_BEFORE_FIRST_FRAME: the document and every file that ended by the first frame, a file ending after it left out", () => {
  const entries = {
    navigation: [{ responseEnd: 40, transferSize: 3_000 }],
    resource: [
      { responseEnd: 300, transferSize: 5_849_699 }, // the global file
      { responseEnd: 900, transferSize: 450_000 }, // a start tile, ending as the card shows
      { responseEnd: 900.5, transferSize: 470_000 }, // a tile streamed for play
    ],
  }
  const bytes = runInNewContext(BYTES_BEFORE_FIRST_FRAME, {
    performance: { getEntriesByType: (type: keyof typeof entries) => entries[type] },
    window: { __firstFrame: 900 },
  }) as number
  assert.equal(bytes, 3_000 + 5_849_699 + 450_000)
})
