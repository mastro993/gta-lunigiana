/**
 * The page's last resort for a failure the worker's own check cannot see: the worker serves a
 * stored file only when its bytes match the build's digest (`src/cache/assets.ts`), which says
 * nothing of the headers stored with them (a script kept with a wrong `Content-Type` fails to load
 * on every visit) or of a bug in the worker itself. A failed start drops the worker's cache
 * (`dropAssets`) before the card offers its reload, so the next load reads the network and stores
 * the files again. A start whose map download lost its connection keeps them (`ConnectionError`): the
 * worker lets no stored file fail a request, so none can be behind it, and the retry needs them all.
 *
 * @module cache/drop
 */
import { ConnectionError } from "../stream.ts"
import { CACHE } from "./assets.ts"

/**
 * Deletes the worker's cache from `storage` (default: the page's `caches`) after a start that failed
 * with `failure`, unless that is surely the connection's. A failed import is not: it reads the same
 * for a lost connection and for a script the browser refuses. The worker opens the cache on each
 * request, so it needs no restart. Never throws: no storage, a blocked or refusing one leaves the
 * worker's files as they are, as without this call.
 */
export const dropAssets = async (
  failure: unknown,
  storage: Pick<CacheStorage, "delete"> | undefined = globalThis.caches,
): Promise<void> => {
  if (failure instanceof ConnectionError) return
  try {
    await storage?.delete(CACHE)
  } catch (error) {
    console.warn(
      "service worker: cache not dropped:",
      error instanceof Error ? error.message : error,
    )
  }
}
