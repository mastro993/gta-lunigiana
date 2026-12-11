/**
 * What the service worker (`src/cache/sw.ts`) keeps and drops: the hashed files of the deploy it was
 * built with (the map's files, its tiles, the scripts and styles), answered cache-first from Cache
 * Storage once seen. A hashed name never holds other bytes, so a stored file never goes stale and
 * needs no check; a new deploy's worker, on activating, deletes the stored files its own list lacks.
 * Whatever goes wrong with the storage (full, blocked) leaves the request to the network, as it is
 * without a worker. Written against a host, so Node tests it with a fake storage and network.
 *
 * @module cache/assets
 */

/** The name of the Cache Storage cache holding the files: one for every deploy, as a hashed name repeats only for the same bytes. */
export const CACHE = "gta-assets"

/** The request header with which the page marks a retry (`fetchFile` in `src/stream.ts`): the stored copy may be what failed. */
export const RETRY_HEADER = "x-retry"

/** The part of a `Cache` the worker uses. */
export interface CacheLike {
  readonly match: (key: string) => Promise<Response | undefined>
  readonly put: (key: string, response: Response) => Promise<void>
  /** The URLs stored. */
  readonly keys: () => Promise<ReadonlyArray<string>>
  readonly delete: (key: string) => Promise<boolean>
}

/** What the worker runs on: this deploy's files, the storage and the network. */
export interface AssetCacheHost {
  /** The worker's scope, as a URL ending in `/`: the folder `sw.js` sits in. */
  readonly scope: string
  /** This deploy's hashed files, as paths from `scope` (`assets/monzone-CNJoqCD3.bin`). */
  readonly files: ReadonlyArray<string>
  /** Opens the cache (`caches.open(CACHE)`); may throw when storage is blocked. */
  readonly open: () => Promise<CacheLike>
  /** The network (`fetch`). */
  readonly fetch: (request: Request) => Promise<Response>
}

/** A cache and the rules over it, for the worker's four events. */
export const makeAssetCache = (host: AssetCacheHost) => {
  const { scope, open } = host
  const files = new Set(host.files)
  /** The file `url` names, as a path from the scope; undefined for a URL outside the scope or with a query. */
  const fileOf = (url: string): string | undefined => {
    if (!url.startsWith(scope) || !URL.canParse(url)) return undefined
    const { search, hash } = new URL(url)
    return search === "" && hash === "" ? url.slice(scope.length) : undefined
  }
  /** Whether this deploy lists the file at `url`. */
  const listed = (url: string): boolean => {
    const file = fileOf(url)
    return file !== undefined && files.has(file)
  }
  /** The cache, or undefined when the storage cannot be opened. */
  const opened = (): Promise<CacheLike | undefined> => open().catch(() => undefined)
  /** Stores `response` under `url` unless it is partial or an error; a full or refusing storage is ignored. */
  const store = async (cache: CacheLike, url: string, response: Response): Promise<void> => {
    if (response.status !== 200) return
    await cache.put(url, response).catch(() => undefined)
  }

  return {
    /**
     * The answer for `request`: the stored file, else the network's (stored behind it, `wait` told
     * the promise so the worker lives until it settles; a request with the `RETRY_HEADER`
     * skips the stored file and replaces it); undefined for what is not a plain GET of a
     * file of this deploy, which the browser then fetches as usual. A network error rejects as it would
     * without the worker.
     */
    respond: (
      request: Request,
      wait: (stored: Promise<unknown>) => void,
    ): Promise<Response> | undefined => {
      if (request.method !== "GET" || request.headers.has("range") || !listed(request.url))
        return undefined
      return (async () => {
        const cache = await opened()
        // A retry after a failure skips the stored copy, which may be what failed, and replaces it. It is told by its
        // header, not `cache: "reload"`: Chrome gives every request that mode while DevTools disables the cache,
        // as `pnpm perf` does.
        const hit = request.headers.has(RETRY_HEADER)
          ? undefined
          : await cache?.match(request.url).catch(() => undefined)
        if (hit !== undefined) return hit
        const response = await host.fetch(request)
        if (cache !== undefined) wait(store(cache, request.url, response.clone()))
        return response
      })()
    },
    /** Deletes the stored files of this scope that this deploy does not list: the last deploy's. */
    activate: async (): Promise<void> => {
      const cache = await opened()
      if (cache === undefined) return
      const stored = await cache.keys().catch(() => [])
      await Promise.all(
        stored
          .filter((url) => fileOf(url) !== undefined && !listed(url))
          .map((url) => cache.delete(url).catch(() => false)),
      )
    },
    /**
     * Stores the files at `urls` that this deploy lists and the cache lacks, read from the HTTP
     * cache when it holds them (the page has just downloaded them): the first visit's files, which
     * the worker did not see, as it did not control the page yet.
     */
    keep: async (urls: ReadonlyArray<string>): Promise<void> => {
      const cache = await opened()
      if (cache === undefined) return
      await Promise.all(
        urls
          .filter(listed)
          .map(async (url) => {
            if ((await cache.match(url).catch(() => undefined)) !== undefined) return
            const response = await host.fetch(new Request(url, { cache: "force-cache" }))
            await store(cache, url, response)
          })
          .map((kept) => kept.catch(() => undefined)),
      )
    },
  }
}
