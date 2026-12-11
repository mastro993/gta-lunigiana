// The warm start of the playtest bot's perf mode (`pnpm perf --warm`): a second visit to the page,
// after a first one let the service worker (src/cache/) keep the files. Page-level Resource Timing
// reads 0 bytes for a file the worker fetched on the page's behalf, so the bytes the worker's own
// requests cost are counted from the worker's target, and the second visit must be one the worker
// controls. src/tools/playtest.ts runs it.
import { CACHE } from "../cache/assets.ts"
import type { Session, Tab } from "./cdp.ts"

/** The longest the first visit's files take to reach Cache Storage after the first frame (ms). */
const KEPT_TIMEOUT_MS = 60_000

/** Forgets everything the browser stored for `url`'s origin (service workers, Cache Storage) and its HTTP cache: the next load is a first visit. */
export const forgetOrigin = async (tab: Tab, url: string): Promise<void> => {
  await tab.send("Network.clearBrowserCache")
  await tab.send("Storage.clearDataForOrigin", {
    origin: new URL(url).origin,
    storageTypes: "all",
  })
}

/**
 * The page script that waits until the service worker is active and Cache Storage holds every
 * hashed file the page loaded (`/assets/` in a URL), then returns how many; it throws, saying what
 * was missing, past `KEPT_TIMEOUT_MS`.
 */
export const KEPT_SCRIPT = `(async () => {
  const deadline = performance.now() + ${KEPT_TIMEOUT_MS}
  await Promise.race([
    navigator.serviceWorker.ready,
    new Promise((_, fail) => setTimeout(() => fail(new Error("no service worker became active")), ${KEPT_TIMEOUT_MS})),
  ])
  const cache = await caches.open(${JSON.stringify(CACHE)})
  const wanted = performance.getEntriesByType("resource").map((e) => e.name).filter((name) => name.includes("/assets/"))
  let missing = wanted
  while (performance.now() < deadline) {
    const kept = new Set((await cache.keys()).map((request) => request.url))
    missing = wanted.filter((name) => !kept.has(name))
    if (missing.length === 0) return wanted.length
    await new Promise((done) => setTimeout(done, 250))
  }
  throw new Error("the service worker did not keep " + missing.join(", "))
})()`

/** The script that says whether the service worker controls the page. */
export const CONTROLLED_SCRIPT = "navigator.serviceWorker.controller !== null"

/** One request of the service worker's own: the bytes it cost over the wire, and when it ended (s since the epoch). */
export interface WorkerFetch {
  readonly bytes: number
  readonly endedAt: number
}

/**
 * Starts logging the worker's own network requests, with the HTTP cache off for them (the page's
 * `Network.setCacheDisabled` does not reach the worker's target): a worker that missed its cache
 * would then show the bytes it fetched. Returns what has ended so far.
 */
export const watchWorker = async (worker: Session): Promise<() => ReadonlyArray<WorkerFetch>> => {
  const started = new Map<string, { readonly wall: number; readonly timestamp: number }>()
  const ended: Array<WorkerFetch> = []
  worker.on("Network.requestWillBeSent", (p) => {
    started.set(p.requestId as string, {
      wall: p.wallTime as number,
      timestamp: p.timestamp as number,
    })
  })
  worker.on("Network.loadingFinished", (p) => {
    const request = started.get(p.requestId as string)
    if (request === undefined) return
    ended.push({
      bytes: p.encodedDataLength as number,
      endedAt: request.wall + ((p.timestamp as number) - request.timestamp),
    })
  })
  await worker.send("Network.enable")
  await worker.send("Network.setCacheDisabled", { cacheDisabled: true })
  return () => ended
}

/** The bytes of the worker's requests that ended by `by` (s since the epoch). */
export const workerBytesBy = (fetches: ReadonlyArray<WorkerFetch>, by: number): number =>
  fetches.reduce((sum, { bytes, endedAt }) => (endedAt <= by ? sum + bytes : sum), 0)
