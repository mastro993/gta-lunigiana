// HTTP for the map tools. Every request names only the project in its User-Agent (AGENTS.md), and
// what an overloaded server drops (a network error, 429, a 5xx) is retried with backoff.

import { setTimeout as sleep } from "node:timers/promises"

/** The only thing the requests say about who asks: the project (no names, no addresses). */
export const HEADERS = { "User-Agent": "gta-lunigiana map build" }

const MAX_RETRY_DELAY_MS = 60_000

/** Bounds a response's Retry-After delay and preserves exponential backoff when no delay is supplied. */
export const retryDelayMs = (
  retryAfter: string | null,
  attempt: number,
  now = Date.now(),
): number => {
  if (retryAfter === null) return Math.min(MAX_RETRY_DELAY_MS, 1000 * 2 ** attempt)
  const seconds = Number(retryAfter),
    date = Number.isFinite(seconds) ? Number.NaN : Date.parse(retryAfter),
    delay = Number.isFinite(seconds)
      ? Math.max(0, seconds * 1000)
      : Number.isFinite(date)
        ? Math.max(0, date - now)
        : 1000 * 2 ** attempt
  return Math.min(MAX_RETRY_DELAY_MS, delay)
}

/** `read` of the answer to `request`: a connection that drops while it reads the body is tried again too. */
const answered = async <T>(
  read: (res: Response) => Promise<T> | T,
  url: string,
  method = "GET",
  tries = 5,
  timeoutMs?: number,
): Promise<T> => {
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, {
        method,
        headers: HEADERS,
        ...(timeoutMs === undefined ? {} : { signal: AbortSignal.timeout(timeoutMs) }),
      })
      if ((res.status !== 429 && res.status < 500) || attempt >= tries) return await read(res)
      const delay = retryDelayMs(res.headers.get("retry-after"), attempt)
      if (delay > 0)
        console.warn(`Retrying in ${Math.ceil(delay / 1000)} s after HTTP ${res.status}`)
      await res.body?.cancel()
      await sleep(delay)
      continue
    } catch (error) {
      if (attempt >= tries) throw error
    }
    await sleep(1000 * 2 ** attempt)
  }
}

/**
 * `fetch` with HEADERS, tried up to `tries` times on a network error (a try longer than `timeoutMs`
 * included), 429 or a 5xx; it honors `Retry-After` when supplied and otherwise backs off 2, 4, 8…
 * s. Any other answer (a 404, the OSM API's 400 for too many nodes) comes back as it is, its body
 * still to read.
 */
export const request = (
  url: string,
  method?: string,
  tries?: number,
  timeoutMs?: number,
): Promise<Response> => answered((res) => res, url, method, tries, timeoutMs)

/** The status and the whole body of the answer from `url`, tried as `request` tries. */
export const requestBytes = (
  url: string,
): Promise<{ readonly status: number; readonly bytes: Buffer }> =>
  answered(
    async (res) => ({ status: res.status, bytes: Buffer.from(await res.arrayBuffer()) }),
    url,
  )

/** The bytes of a 2xx answer from `url`; throws with the URL and status otherwise. */
export const getBytes = async (url: string): Promise<Buffer> => {
  const { status, bytes } = await requestBytes(url)
  if (status < 200 || status > 299) throw new Error(`${url}: HTTP ${status}`)
  return bytes
}

/** The text of a 2xx answer from `url`; throws with the URL and status otherwise. */
export const getText = async (url: string): Promise<string> =>
  new TextDecoder().decode(await getBytes(url))

/** A HEAD answer: the status, and the size when the server gives it. */
export interface Head {
  readonly status: number
  readonly bytes?: number
}

/** HEAD `url`. */
export const head = async (url: string): Promise<Head> => {
  const res = await request(url, "HEAD")
  const bytes = res.headers.get("content-length")
  return { status: res.status, ...(bytes === null ? {} : { bytes: Number(bytes) }) }
}

/** `fn` over `items`, at most `limit` at a time (to spare the servers), results in item order. */
export const pool = async <T, R>(
  items: ReadonlyArray<T>,
  limit: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<Array<R>> => {
  if (!(limit >= 1)) throw new Error(`pool: limit ${limit}`)
  const out = Array.from<R>({ length: items.length })
  let next = 0
  const worker = async (): Promise<void> => {
    for (let i = next++; i < items.length; i = next++) out[i] = await fn(items[i]!, i)
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  return out
}
