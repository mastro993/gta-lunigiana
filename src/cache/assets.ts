/**
 * What the service worker (`src/cache/sw.ts`) keeps and drops: the hashed files of the deploy it
 * was built with (the map's files, its tiles, the scripts and styles), answered cache-first from
 * Cache Storage once seen. A hashed name never holds other bytes, so a stored file never goes
 * stale; but a stored file can be damaged (a cut-short copy, a captive portal's page, a corrupted
 * disk), so the build bakes each file's SHA-256 beside its name and the worker checks the bytes and
 * the status: before it stores a file and before it serves a stored one, rebuilding what it stores
 * and serves with status 200 and the type the name gives, so no stored header reaches the page. A
 * copy that does not match is deleted and the network answers, as it would without a worker; the
 * network's answer is stored only when it matches, and else passed on unstored. No damaged copy
 * reaches the page, whatever damaged it. A new deploy's worker, on activating, deletes the stored
 * files its own list lacks. Whatever goes wrong with the storage (full, blocked) leaves the request
 * to the network. Written against a host, so Node tests it with a fake storage and network.
 *
 * @module cache/assets
 */

/** The name of the Cache Storage cache holding the files: one for every deploy, as a hashed name repeats only for the same bytes. */
export const CACHE = "gta-assets"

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
  /** This deploy's hashed files, as paths from `scope` (`assets/monzone-CNJoqCD3.bin`), each with the SHA-256 of its bytes in base64. */
  readonly files: Readonly<Record<string, string>>
  /** Opens the cache (`caches.open(CACHE)`); may throw when storage is blocked. */
  readonly open: () => Promise<CacheLike>
  /** The network (`fetch`). */
  readonly fetch: (request: Request) => Promise<Response>
}

/** The SHA-256 of `bytes`, in base64. */
const digest = async (bytes: ArrayBuffer): Promise<string> =>
  btoa(String.fromCodePoint(...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes))))

/** The type each kind of hashed file is served with, by its extension (the build emits these). */
const TYPES: Readonly<Record<string, string>> = {
  bin: "application/octet-stream",
  css: "text/css",
  js: "text/javascript",
  opus: "audio/ogg",
  png: "image/png",
}

/** The content type of the hashed file `file`, by its extension (anything else as bytes). */
const typeOf = (file: string): string =>
  TYPES[file.slice(file.lastIndexOf(".") + 1)] ?? "application/octet-stream"

/** A cache and the rules over it, for the worker's four events. */
export const makeAssetCache = (host: AssetCacheHost) => {
  const { scope, open, files } = host
  /** The file `url` names, as a path from the scope; undefined for a URL outside the scope or with a query. */
  const fileOf = (url: string): string | undefined => {
    if (!url.startsWith(scope) || !URL.canParse(url)) return undefined
    const { search, hash } = new URL(url)
    return search === "" && hash === "" ? url.slice(scope.length) : undefined
  }
  /** Whether this deploy lists the file at `url`. */
  const listed = (url: string): boolean => {
    const file = fileOf(url)
    return file !== undefined && Object.hasOwn(files, file)
  }
  /**
   * `response` as the file at `url`, rebuilt from its bytes with status 200 and the type its name
   * gives (`typeOf`), when its status is 200 and its bytes are the file's; undefined otherwise, or
   * when they cannot be read. The rebuilt answer is what is stored and served, so no stored status
   * or header, a CDN's one wrong answer included, ever reaches the page.
   */
  const checked = async (url: string, response: Response): Promise<Response | undefined> => {
    try {
      if (response.status !== 200) return undefined
      const file = fileOf(url)!,
        bytes = await response.arrayBuffer()
      if ((await digest(bytes)) !== files[file]) return undefined
      return new Response(bytes, { status: 200, headers: { "content-type": typeOf(file) } })
    } catch {
      return undefined
    }
  }
  /** The cache, or undefined when the storage cannot be opened. */
  const opened = (): Promise<CacheLike | undefined> => open().catch(() => undefined)
  /** Stores `response` under `url`, rebuilt by `checked`, unless it is partial, an error or not the file's bytes; a full or refusing storage is ignored. */
  const store = async (cache: CacheLike, url: string, response: Response): Promise<void> => {
    const good = await checked(url, response)
    if (good !== undefined) await cache.put(url, good).catch(() => undefined)
  }

  return {
    /**
     * The answer for `request`: the stored file when its bytes are the file's, else the network's
     * (stored behind it when its bytes are the file's, `wait` told the promise so the worker lives
     * until it settles); a stored copy that fails the check is deleted first. Undefined for what is
     * not a plain GET of a file of this deploy, which the browser then fetches as usual. A network
     * error rejects as it would without the worker.
     */
    respond: (
      request: Request,
      wait: (stored: Promise<unknown>) => void,
    ): Promise<Response> | undefined => {
      if (request.method !== "GET" || request.headers.has("range") || !listed(request.url))
        return undefined
      return (async () => {
        const cache = await opened()
        const hit = await cache?.match(request.url).catch(() => undefined)
        if (cache !== undefined && hit !== undefined) {
          // What is served is the bytes the check read, rebuilt: never the stored status or headers.
          const good = await checked(request.url, hit)
          if (good !== undefined) return good
          await cache.delete(request.url).catch(() => false)
        }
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
