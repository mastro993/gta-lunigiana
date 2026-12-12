import assert from "node:assert/strict"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

import {
  type BUDGETS,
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

/** Main's phone-profile start on 2026-12-11 (the live site, three runs; the global file of version 7's 5.8 MB): over on the first frame, the bytes, the longest task and the heap (150 MB since #187). */
const MAIN_PHONE: Measures = {
  firstFrameS: 9.31,
  downloadMB: 8.04,
  longestLoadTaskMs: 614.2,
  frames: SMOOTH,
  heapMB: 182.6,
}

test("perfReport: the phone start of version 7's files breaks the first frame's, the bytes', the longest task's and the heap's budgets, and nothing else", () => {
  const { numbers, over } = perfReport("phone", MAIN_PHONE)
  assert.deepEqual(over, [
    "firstFrameS 9.31 > 6",
    "downloadMB 8.04 > 5",
    "longestLoadTaskMs 614 > 200",
    "heapMB 183 > 150",
  ])
  assert.deepEqual(numbers, {
    firstFrameS: 9.31,
    downloadMB: 8.04,
    longestLoadTaskMs: 614,
    p95FrameMs: 16.7,
    heapMB: 183,
    fps: 58.9,
    p99FrameMs: 33.4,
    slowestFrameMs: 33.4,
  })
})

test("perfReport: a start within every budget breaks none; each budget fails alone once past its ceiling", () => {
  const within: Measures = {
    firstFrameS: 5.9,
    downloadMB: 5,
    longestLoadTaskMs: 150,
    frames: SMOOTH,
    heapMB: 150,
  }
  assert.deepEqual(perfReport("phone", within).over, [])
  const past: ReadonlyArray<[keyof typeof BUDGETS.phone, Partial<Measures>]> = [
    ["firstFrameS", { firstFrameS: 6.01 }],
    ["downloadMB", { downloadMB: 5.1 }],
    ["longestLoadTaskMs", { longestLoadTaskMs: 201 }],
    ["p95FrameMs", { frames: Array.from({ length: 100 }, (_, k) => (k < 90 ? 16.7 : 33.4)) }],
    ["heapMB", { heapMB: 151 }],
  ]
  for (const [name, change] of past) {
    const { over } = perfReport("phone", { ...within, ...change })
    assert.equal(over.length, 1, name)
    assert.ok(over[0]!.startsWith(`${name} `), `${name}: ${over[0]}`)
  }
})

test("perfReport: the bytes are compared to the byte, so #143's 5,025,808 B break the 5,000,000 B a rounding to the tenth let pass", () => {
  const start: Measures = { ...MAIN_PHONE, firstFrameS: 5, longestLoadTaskMs: 150, heapMB: 145 }
  const at = (bytes: number) => perfReport("phone", { ...start, downloadMB: bytes / 1e6 })
  assert.deepEqual(at(5_025_808).over, ["downloadMB 5.025808 > 5"])
  assert.equal(at(5_025_808).numbers["downloadMB"], 5.026)
  assert.deepEqual(at(5_000_001).over, ["downloadMB 5.000001 > 5"])
  assert.deepEqual(at(5_000_000).over, [])
  assert.deepEqual(
    perfReport("desktop", { ...start, firstFrameS: 0.8, downloadMB: 5.000001 }).over,
    ["downloadMB 5.000001 > 5"],
  )
})

test("perfReport: the desktop has no long-task budget and a first frame budget of its own", () => {
  const start: Measures = {
    firstFrameS: 0.82,
    downloadMB: 4.7,
    longestLoadTaskMs: 400,
    frames: SMOOTH,
    heapMB: 143,
  }
  assert.deepEqual(perfReport("desktop", start).over, [])
  assert.deepEqual(perfReport("desktop", { ...start, firstFrameS: 1.2 }).over, [
    "firstFrameS 1.2 > 0.9",
  ])
})

test("perfReport: a warm start is held to 0.5 MB and the frames and heap, not the cold start's first frame and task", () => {
  const warm: Measures = { ...MAIN_PHONE, downloadMB: 0.012, heapMB: 145 }
  const report = perfReport("phone", warm, true)
  assert.deepEqual(report.over, [])
  assert.equal(report.numbers["downloadMB"], 0.012)
  assert.deepEqual(perfReport("phone", { ...warm, downloadMB: 0.504 }, true).over, [
    "downloadMB 0.504 > 0.5",
  ])
  assert.deepEqual(perfReport("desktop", { ...warm, downloadMB: 8 }, true).over, [
    "downloadMB 8 > 0.5",
  ])
  assert.deepEqual(perfReport("phone", { ...warm, heapMB: 182 }, true).over, ["heapMB 182 > 150"])
})

test("perfReport: no frames read as none, not as a fault", () => {
  const { numbers } = perfReport("phone", { ...MAIN_PHONE, frames: [] })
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
