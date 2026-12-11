/**
 * The page's way out of a bad stored file: the service worker serves a stored file as it is, so a
 * file with wrong bytes (a truncated or garbled map) would fail every start until a deploy renamed
 * it. A failed start drops the worker's cache (`dropAssets`) before the card offers its reload, so the
 * next load reads the network and stores the files again: a bad entry costs one failed start.
 *
 * @module cache/drop
 */
import { CACHE } from "./assets.ts"

/**
 * Deletes the worker's cache from `storage` (default: the page's `caches`). The worker opens the
 * cache on each request, so it needs no restart. Never throws: no storage, a blocked or refusing one
 * leaves the worker's files as they are, as without this call.
 */
export const dropAssets = async (
  storage: Pick<CacheStorage, "delete"> | undefined = globalThis.caches,
): Promise<void> => {
  try {
    await storage?.delete(CACHE)
  } catch (error) {
    console.warn(
      "service worker: cache not dropped:",
      error instanceof Error ? error.message : error,
    )
  }
}
