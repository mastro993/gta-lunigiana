/**
 * The service worker, built into `sw.js` beside `index.html` by `src/tools/vite-sw.ts`, which
 * bakes this deploy's hashed files and their digests into `BUILT_FILES`: it answers them from Cache
 * Storage, checked against their digests, and drops the last deploy's files (`src/cache/assets.ts`). It takes over at once (`skipWaiting`, `claim`),
 * so the visit that finds a new deploy already runs on its rules.
 *
 * @module cache/sw
 */
import { CACHE, makeAssetCache } from "./assets.ts"
import { urlsToKeep } from "./keep.ts"

/** This deploy's hashed files, as paths from the scope, each with the SHA-256 of its bytes in base64, put in by the build. */
declare const BUILT_FILES: Readonly<Record<string, string>>

/** The events this worker handles, and the parts of its global scope it uses (the project's TypeScript has no `webworker` library). */
interface Extendable extends Event {
  waitUntil(promise: Promise<unknown>): void
}
interface WorkerScope {
  readonly registration: { readonly scope: string }
  readonly clients: { claim(): Promise<void> }
  skipWaiting(): Promise<void>
  addEventListener(type: "install" | "activate", listener: (event: Extendable) => void): void
  addEventListener(
    type: "fetch",
    listener: (
      event: Extendable & { request: Request; respondWith(r: Promise<Response>): void },
    ) => void,
  ): void
  addEventListener(type: "message", listener: (event: Extendable & { data: unknown }) => void): void
}
const worker = self as unknown as WorkerScope

const assets = makeAssetCache({
  scope: worker.registration.scope,
  files: BUILT_FILES,
  open: async () => {
    const cache = await caches.open(CACHE)
    return {
      match: (key) => cache.match(key, { ignoreVary: true }),
      put: (key, response) => cache.put(key, response),
      keys: async () => (await cache.keys()).map((request) => request.url),
      delete: (key) => cache.delete(key),
    }
  },
  fetch: (request) => fetch(request),
})

worker.addEventListener("install", (event) => event.waitUntil(worker.skipWaiting()))
worker.addEventListener("activate", (event) =>
  event.waitUntil(Promise.all([assets.activate(), worker.clients.claim()])),
)
worker.addEventListener("fetch", (event) => {
  const answer = assets.respond(event.request, (stored) => event.waitUntil(stored))
  if (answer !== undefined) event.respondWith(answer)
})
worker.addEventListener("message", (event) => {
  const urls = urlsToKeep(event.data)
  if (urls !== undefined) event.waitUntil(assets.keep(urls))
})
