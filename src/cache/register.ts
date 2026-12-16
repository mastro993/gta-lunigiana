/**
 * Page side of the service worker: registers `sw.js` (beside `index.html`, so under any base path)
 * and, once it is active, hands it the files this page loaded so it keeps them. The first visit's
 * files came before the worker controlled the page, so only the page knows them. Called after the
 * first frame, so a cold start does not wait on it; a browser without service workers, a private
 * window, a refused registration or a failure of any kind leaves the game as it is without it.
 *
 * @module cache/register
 */
import { keepMessage } from "./keep.ts"

/** The worker once it is active: the one this call registered, or the one it replaces after a new deploy. */
const activated = (registration: ServiceWorkerRegistration): Promise<ServiceWorker> => {
  const worker = registration.installing ?? registration.waiting ?? registration.active
  if (worker === null) return Promise.reject(new Error("no worker"))
  if (worker.state === "activated") return Promise.resolve(worker)
  return new Promise<ServiceWorker>((done, fail) => {
    worker.addEventListener("statechange", () => {
      if (worker.state === "activated") done(worker)
      else if (worker.state === "redundant") fail(new Error("the worker was dropped"))
    })
  })
}

/** Registers the worker and tells it what this page loaded; never throws. */
export const keepAssets = async (): Promise<void> => {
  if (!("serviceWorker" in navigator)) return
  try {
    const registration = await navigator.serviceWorker.register(
      new URL(`${import.meta.env.BASE_URL}sw.js`, document.baseURI),
    )
    // The browser checks for a new deploy's worker on its own, perhaps not yet: ask now, so the message below reaches the new one.
    if (registration.installing === null && registration.waiting === null)
      await registration.update().catch(() => undefined)
    const worker = await activated(registration)
    const loaded = performance
      .getEntriesByType("resource")
      .map((entry) => entry.name)
      .filter((name) => name.startsWith(location.origin))
    // A worker's `postMessage` takes no target origin (the lint rule is for windows).
    // oxlint-disable-next-line unicorn/require-post-message-target-origin
    worker.postMessage(keepMessage(loaded))
  } catch (error) {
    console.warn("service worker: not in use:", error instanceof Error ? error.message : error)
  }
}
