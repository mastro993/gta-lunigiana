// The playtest bot's start-up budgets: the device profiles a cold start is measured on, the budget
// each number must stay within, the page script that records the first frame and the long tasks, and
// the report with its verdict. src/tools/playtest.ts loads the page and gathers the numbers.
import { frameStats, quantile } from "./playtest-drive.ts"

/** A device a cold start is measured as. */
export type Profile = "phone" | "desktop"

/** The CDP settings of a profile: the viewport, and for the phone its slowed CPU and network. */
export interface Emulation {
  readonly metrics: {
    readonly width: number
    readonly height: number
    readonly deviceScaleFactor: number
    readonly mobile: boolean
  }
  /** How many times slower the CPU runs (1: as it is). The GPU is never slowed. */
  readonly cpuSlowdown: number
  /** Unset: the network as it is. */
  readonly network?: {
    readonly latency: number
    readonly downloadThroughput: number
    readonly uploadThroughput: number
  }
}

/**
 * The profiles. The phone is a mid-range one on a decent 4G link: 4× CPU slowdown, as Lighthouse's
 * mobile run uses; 1.5 MB/s down at 100 ms round trip; a landscape 844×390 screen at a pixel ratio
 * of 3, with touch. The desktop is the machine and network as they are, at 1280×720 and a pixel ratio
 * of 1, as the other playtest modes run.
 */
export const PROFILES: Readonly<Record<Profile, Emulation>> = {
  phone: {
    metrics: { width: 844, height: 390, deviceScaleFactor: 3, mobile: true },
    cpuSlowdown: 4,
    network: { latency: 100, downloadThroughput: 1_500_000, uploadThroughput: 750_000 },
  },
  desktop: {
    metrics: { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false },
    cpuSlowdown: 1,
  },
}

/** What a cold start measured. */
export interface Measures {
  /** s from navigation start to the card's "Press any key", the game's first frame. */
  readonly firstFrameS: number
  /** MB (10^6 bytes) over the wire, headers included, before the first frame. */
  readonly downloadMB: number
  /** ms of the longest task before the first frame (0: none over 50 ms). */
  readonly longestLoadTaskMs: number
  /** ms between animation frames over the seconds after the card went. */
  readonly frames: ReadonlyArray<number>
  /** JS heap after a forced GC, MB. */
  readonly heapMB: number
}

/** The reported numbers a budget can hold. */
type Measured = "firstFrameS" | "downloadMB" | "longestLoadTaskMs" | "p95FrameMs" | "heapMB"

/**
 * Each profile's ceilings. The heap and the bytes do not depend on the device: the heap's is the
 * 150 MB issue #180 asks for (ADR 0009; 144-145 MB since the one grid of every edge, #187), the bytes' the 5.0 MB issue #180 asks for, compared to the byte (issue #198; the global file and
 * the start tiles, smaller since version 10 stores each tree as its offset from its guess), so the
 * start stops growing unnoticed. A frame is due every 16.7 ms at 60 Hz: the 95th percentile
 * stays within one frame. The phone waits at most 6 s for the first frame and its page never
 * freezes for more than 200 ms while loading. The desktop's is the 0.9 s docs/specs/building-types.md
 * allows, set when the bot's former heap mode, the cache on, read 0.80–0.84 s on a local server
 * under a load average of 3–5 (2026-12-10). On a busy machine (load average 20–31, 2026-12-11) the
 * cache off read 1.1–4.85 s across runs, against 1.3–1.7 s with it on in a probe beside them: the
 * load, not the cache, moves the first frame, so a run needs an idle machine.
 */
export const BUDGETS: Readonly<Record<Profile, Readonly<Partial<Record<Measured, number>>>>> = {
  phone: {
    firstFrameS: 6,
    downloadMB: 5,
    longestLoadTaskMs: 200,
    p95FrameMs: 17.5,
    heapMB: 150,
  },
  desktop: { firstFrameS: 0.9, downloadMB: 5, p95FrameMs: 17.5, heapMB: 150 },
}

/**
 * The ceilings of a warm start, a second visit with the service worker's cache (`pnpm perf --warm`):
 * the file bytes before the first frame, which only the worker's cache can bring under 0.5 MB (issue
 * #181; the cold start's 8 MB over a phone's link is what the cache spares), and the frames and the
 * heap, as the cold start's. The first frame and the longest task are the cold start's budgets
 * (the decode on the main thread), which the cache does not move.
 */
const WARM_BUDGETS: Readonly<Record<Profile, Readonly<Partial<Record<Measured, number>>>>> = {
  phone: { downloadMB: 0.5, p95FrameMs: 17.5, heapMB: 150 },
  desktop: { downloadMB: 0.5, p95FrameMs: 17.5, heapMB: 150 },
}

/**
 * The page's bytes over the wire, headers included, of the document and every file that finished
 * before the first frame (Resource Timing: every file is the page's own origin, so none reads 0).
 */
export const BYTES_BEFORE_FIRST_FRAME = `[...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")]
  .filter((e) => e.responseEnd <= window.__firstFrame)
  .reduce((sum, e) => sum + e.transferSize, 0)`

/**
 * The script each new document runs first: keeps every file's timing (the buffer holds 250 by
 * default), and records when the title card's "Press any key" shows
 * (`titleReady` in src/hud/title.ts) as `__firstFrame`, and every task over 50 ms as `__longTasks`
 * ([start ms, duration ms] pairs).
 */
export const PERF_SCRIPT = `performance.setResourceTimingBufferSize(10000)
window.__longTasks = []
new PerformanceObserver((list) => {
  for (const e of list.getEntries()) window.__longTasks.push([e.startTime, e.duration])
}).observe({ type: "longtask", buffered: true })
new MutationObserver((records, observer) => {
  for (const r of records)
    if (r.target.id === "title-go" && !r.target.hidden) {
      window.__firstFrame = performance.now()
      observer.disconnect()
      return
    }
}).observe(document, { subtree: true, attributes: true, attributeFilter: ["hidden"] })`

/** The longest of the [start, duration] tasks that began before `before` ms, or 0. */
export const longestBefore = (tasks: ReadonlyArray<readonly [number, number]>, before: number) =>
  tasks.reduce(
    (longest, [start, duration]) => (start < before ? Math.max(longest, duration) : longest),
    0,
  )

/** A value in ms or s to a tenth, as the reports print it. */
export const tenths = (value: number): number => Math.round(value * 10) / 10

/** The report of a cold start on `profile` (a warm one against `WARM_BUDGETS`): its numbers, and every budget they break as "name value > budget". */
export const perfReport = (
  profile: Profile,
  measures: Measures,
  warm = false,
): { readonly numbers: Readonly<Record<string, number>>; readonly over: ReadonlyArray<string> } => {
  const seconds = measures.frames.reduce((sum, dt) => sum + dt, 0) / 1000
  const measured: Record<Measured, number> = {
    firstFrameS: Math.round(measures.firstFrameS * 100) / 100,
    // To the KB: the tenth hid 0.04 MB under a warm start's 0.5 MB budget.
    downloadMB: Math.round(measures.downloadMB * 1000) / 1000,
    longestLoadTaskMs: Math.round(measures.longestLoadTaskMs),
    p95FrameMs: tenths(quantile(measures.frames, 0.95)),
    heapMB: Math.round(measures.heapMB),
  }
  const { slowest, p99 } = frameStats(measures.frames)
  // The bytes are compared to the byte: to the tenth, #143's 5,025,808 B read 5.0 MB and passed (#198).
  const compared: Record<Measured, number> = { ...measured, downloadMB: measures.downloadMB }
  const budgets = (warm ? WARM_BUDGETS : BUDGETS)[profile]
  const over = Object.entries(budgets)
    .filter(([name, budget]) => compared[name as Measured] > budget)
    .map(([name, budget]) => `${name} ${compared[name as Measured]} > ${budget}`)
  return {
    numbers: {
      ...measured,
      fps: seconds > 0 ? tenths(measures.frames.length / seconds) : 0,
      p99FrameMs: tenths(p99),
      slowestFrameMs: tenths(slowest),
    },
    over,
  }
}
