// The playtest bot's start-up budgets: the ceiling each number of a cold or a warm start must stay
// within, the page script that records the first frame and the long tasks, and the report with its
// verdict. src/tools/playtest.ts loads the page and gathers the numbers.
import { frameStats, quantile } from "./playtest-drive.ts"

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
type Measured = "firstFrameS" | "downloadMB" | "p95FrameMs" | "heapMB"

/**
 * A cold start's ceilings. The heap's is the 150 MB issue #180 asks for (ADR 0009). The bytes and
 * the longest task have none, only the report: the game may grow, as the service worker keeps what
 * a player has downloaded (`WARM_BUDGETS` holds that). A frame is due every 16.7 ms at 60 Hz: the
 * 95th percentile stays within one frame. The first frame's is the 0.9 s docs/specs/building-types.md
 * allows, set when the bot's former heap mode, the cache on, read 0.80–0.84 s on a local server
 * under a load average of 3–5 (2026-12-10). On a busy machine (load average 20–31, 2026-12-11) the
 * cache off read 1.1–4.85 s across runs, against 1.3–1.7 s with it on in a probe beside them: the
 * load, not the cache, moves the first frame, so a run needs an idle machine.
 */
const BUDGETS: Readonly<Partial<Record<Measured, number>>> = {
  firstFrameS: 0.9,
  p95FrameMs: 17.5,
  heapMB: 150,
}

/**
 * The ceilings of a warm start, a second visit with the service worker's cache (`pnpm perf --warm`):
 * the file bytes before the first frame, which only the worker's cache can bring under 0.5 MB (issue
 * #181; the cold start's download is what the cache spares), and the frames and the heap, as the
 * cold start's. The first frame is the cold start's budget (the decode on the main thread), which
 * the cache does not move.
 */
const WARM_BUDGETS: Readonly<Partial<Record<Measured, number>>> = {
  downloadMB: 0.5,
  p95FrameMs: 17.5,
  heapMB: 150,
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

/** The report of a cold start (a warm one against `WARM_BUDGETS`): its numbers, and every budget they break as "name value > budget". */
export const perfReport = (
  measures: Measures,
  warm = false,
): { readonly numbers: Readonly<Record<string, number>>; readonly over: ReadonlyArray<string> } => {
  const seconds = measures.frames.reduce((sum, dt) => sum + dt, 0) / 1000
  const measured: Record<Measured, number> = {
    firstFrameS: Math.round(measures.firstFrameS * 100) / 100,
    // To the KB: the tenth hid 0.04 MB under a warm start's 0.5 MB budget.
    downloadMB: Math.round(measures.downloadMB * 1000) / 1000,
    p95FrameMs: tenths(quantile(measures.frames, 0.95)),
    heapMB: Math.round(measures.heapMB),
  }
  const { slowest, p99 } = frameStats(measures.frames)
  // The bytes are compared to the byte: rounded, a start just past its ceiling would pass (#198).
  const compared: Record<Measured, number> = { ...measured, downloadMB: measures.downloadMB }
  const over = Object.entries(warm ? WARM_BUDGETS : BUDGETS)
    .filter(([name, budget]) => compared[name as Measured] > budget)
    .map(([name, budget]) => `${name} ${compared[name as Measured]} > ${budget}`)
  return {
    numbers: {
      ...measured,
      longestLoadTaskMs: Math.round(measures.longestLoadTaskMs),
      fps: seconds > 0 ? tenths(measures.frames.length / seconds) : 0,
      p99FrameMs: tenths(p99),
      slowestFrameMs: tenths(slowest),
    },
    over,
  }
}
