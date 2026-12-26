/**
 * The page's last resort for a failure the worker's own check cannot see: the worker serves a
 * stored file only when its bytes match the build's digest (`src/cache/assets.ts`), which says
 * nothing of the headers stored with them (a script kept with a wrong `Content-Type` fails to load
 * on every visit) or of a bug in the worker itself. A failed start drops the worker's cache
 * (`dropAssets`) before the card offers its reload, so the next load reads the network and stores
 * the files again. A start whose map download lost its connection keeps them (`ConnectionError`): the
 * worker lets no stored file fail a request, so none can be behind it, and the retry needs them all.
 * But only the first failure in a row does: were that ever wrong, the next one still drops them.
 *
 * @module cache/drop
 */
import { ConnectionError } from "../stream.ts"
import { CACHE } from "./assets.ts"

/** The `localStorage` entry a failed start leaves until one succeeds; there, a retry in another tab counts too. */
const FAILED = "gta-lunigiana/start-failed"

/** The part of `localStorage` the count uses, read at each call: where the browser blocks it, reading it throws. */
type Marks = Pick<Storage, "getItem" | "setItem" | "removeItem">
const local = (): Marks => localStorage

/** Whether no start has failed since the last that succeeded, noting that one has now; false where the storage is blocked. */
const firstFailure = (marks: () => Marks): boolean => {
  try {
    if (marks().getItem(FAILED) !== null) return false
    marks().setItem(FAILED, "1")
    return true
  } catch {
    return false
  }
}

/** Says a start drew its first frame: the next failure is the first in a row again. Never throws. */
export const started = (marks: () => Marks = local): void => {
  try {
    marks().removeItem(FAILED)
  } catch {
    // Blocked: every failure drops the files.
  }
}

/**
 * Deletes the worker's cache from `storage` (default: the page's `caches`) after a start that failed
 * with `failure`, unless that is surely the connection's and the first since a start that succeeded
 * (`started`). A failed import is not surely the connection's: it reads the same for a lost
 * connection and for a script the browser refuses. The worker opens the cache on each request, so it
 * needs no restart. Never throws: no storage, a blocked or refusing one leaves the worker's files as
 * they are, as without this call.
 */
export const dropAssets = async (
  failure: unknown,
  storage: Pick<CacheStorage, "delete"> | undefined = globalThis.caches,
  marks: () => Marks = local,
): Promise<void> => {
  // Every failure counts, so one of the connection's after any other drops the files too.
  if (firstFailure(marks) && failure instanceof ConnectionError) return
  try {
    await storage?.delete(CACHE)
  } catch (error) {
    console.warn(
      "service worker: cache not dropped:",
      error instanceof Error ? error.message : error,
    )
  }
}
