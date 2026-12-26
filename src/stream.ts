/**
 * Browser host: streams the map's 2 km tiles (`src/sim/map/tiles.ts`) round the player, so that
 * every tile a step reads is in memory before the step runs (`ready`; `main.ts` pauses the game
 * until it is). Each animation frame, paused or not, `update` asks for the tiles the next step reads
 * (round the player and round an `extra` point: the respawn point while the player is dead), then
 * every listed tile within `NEAR` of the player, those the renderer's view needs (`wanted`) and
 * those within `NEAR` of `extra`, in that order. It keeps at most `IN_FLIGHT` downloads going
 * (one more for a tile the next step reads, when none of them is one),
 * cancels one that brings fewer than `PROGRESS` bytes in `DEADLINE` ms or that nothing needs any
 * more, retries a failed one after a wait that doubles (shorter for a tile the next step reads, and
 * over once the browser is `online` again: `Failure`), hands over at most one downloaded tile a
 * frame, and lets a tile go only once it lies farther than `KEEP` from the player and neither the
 * view nor `extra` needs it, two updates running: the frame's render and audio read the events its
 * steps left round where the last update found the player (after a jump, the old place: a skid, a
 * crash). A tile that cannot ever come (the server has no such file, as after a new build replaced
 * the site, or the file is from another build) is `gone`: `main.ts` offers a reload. Residency is the
 * host's alone: the sim's answers never depend on it.
 *
 * Decoding a tile takes tens of milliseconds, over 100 with the CPU slowed 4×, so the host decodes it
 * off the page (`decode`) and the stream puts it into memory a slice a frame (`SLICE`). It holds the
 * file until the tile is in: where `decode` could not, or the game stands still for the tile, it hands
 * the file to `provide`, which decodes it whole in that frame.
 *
 * It imports no sim module (the tile store comes in through `TileStreamHost`), so `boot.ts` shares
 * its download before the map is loaded.
 *
 * @module stream
 */

/** A point on the map, m east and north of the origin. */
export interface Point {
  readonly x: number
  readonly y: number
}

/** Every listed tile within this distance (m, along either axis) of the player is fetched. */
export const NEAR = 1000
/** A tile is let go only once it lies farther than this (m, along either axis) from the player. */
export const KEEP = 1500
/** Downloads running at once, at most: one more for a tile the next step reads, while none that runs is one. */
const IN_FLIGHT = 3
/** The wait (ms) before the first retry of a failed tile; each failure doubles it, up to `RETRY_MAX`. */
const RETRY = 500
const RETRY_MAX = 16_000
/** The longest wait (ms) for a tile the next step reads when no answer came: the game stands still for it. */
const RETRY_URGENT = 2000
/**
 * A download that brings fewer than `PROGRESS` bytes in `DEADLINE` ms is cancelled and tried again: a
 * stalled connection, or one that trickles, must not hold a slot for good. A slow one that moves goes
 * on, as cancelling it throws away what has come. 16 kB in 15 s is 1.1 kB/s: three downloads sharing
 * 5 kB/s (GPRS) pass, and the largest tile a map may hold (0.7 MB) is in or cancelled within about 11 min.
 */
const DEADLINE = 15_000
const PROGRESS = 16_000

/**
 * How long (ms) a frame works on putting a tile into memory, one step past it at most: an eighth of the
 * time since the last frame, within these. At 60 frames a second that is the least; a host that draws
 * slowly does more a frame, or its tiles would come seconds later than they land.
 */
const SLICE = 2
const SLICE_MAX = 8

/** An HTTP error: the file and the status. */
export class HttpError extends Error {
  readonly status: number
  constructor(url: URL, status: number) {
    super(`${url.pathname}: HTTP ${status}`)
    this.status = status
  }
}

/**
 * The connection failed under a download: the request never got an answer, or its body broke off.
 * Never the file's own fault: bytes that arrive whole and are wrong fail in the gunzip or the decode.
 */
export class ConnectionError extends Error {
  constructor(cause: unknown) {
    super(cause instanceof Error ? cause.message : String(cause), { cause })
  }
}

/** The response for `url` (cancelled by `signal`); throws, naming the file, on an HTTP error, and a `ConnectionError` with no answer. */
export const fetchFile = async (url: URL, signal?: AbortSignal): Promise<Response> => {
  const response = await fetch(url, { signal }).catch((error: unknown) => {
    throw new ConnectionError(error)
  })
  if (!response.ok || response.body === null) throw new HttpError(url, response.status)
  return response
}

/** Whether `error` says the file will never come: the server has none (404, 410), or it is not this map's (a tile `provideTile` refuses). */
const permanent = (error: unknown): boolean =>
  error instanceof HttpError
    ? error.status === 404 || error.status === 410
    : error instanceof Error && /from another build|not on this map/.test(error.message)

/**
 * The gzipped body of `response`, gunzipped as it arrives; `count` hears the size of each
 * compressed chunk (the loading bar's bytes). The files are named `.bin`, so no server labels them
 * `Content-Encoding: gzip` and the browser leaves them for this to gunzip. A body that breaks off
 * throws a `ConnectionError`; the browser's own error is a `TypeError` for that and for bad gzip alike.
 */
export const gunzipped = async (
  response: Response,
  count?: (bytes: number) => void,
): Promise<Uint8Array> => {
  const reader = response.body!.getReader()
  let lost: ConnectionError | undefined
  const counted = new ReadableStream<Uint8Array<ArrayBuffer>>({
    pull: async (out) => {
      const { done, value } = await reader.read().catch((error: unknown) => {
        lost = new ConnectionError(error)
        throw lost
      })
      if (done) return out.close()
      count?.(value.byteLength)
      out.enqueue(value)
    },
    cancel: (reason) => reader.cancel(reason),
  })
  try {
    return new Uint8Array(
      await new Response(counted.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer(),
    )
  } catch (error) {
    // Not what the pipe throws: a browser may put an error of its own in the place of the stream's.
    throw lost ?? error
  }
}

/** The tile file at `url`, downloaded and gunzipped (cancelled by `signal`); `count` hears the size of each compressed chunk. */
const download = async (
  url: URL,
  signal: AbortSignal,
  count: (bytes: number) => void,
): Promise<Uint8Array> => gunzipped(await fetchFile(url, signal), count)

/** A tile downloading: when its `DEADLINE` started (ms), the bytes come since, and how to cancel it. */
interface Loading {
  since: number
  bytes: number
  readonly abort: AbortController
}

/**
 * A tile whose last try failed: how many tries failed, when the last did and when the next may start
 * (ms). `answered` is a server that answered with an error or a file the store could not read: it
 * keeps the whole wait, so a server in trouble is not asked more often by the players who stand
 * still for it. With no answer the connection may be down, and its return ends the wait.
 */
interface Failure {
  readonly tries: number
  readonly at: number
  readonly until: number
  readonly answered: boolean
}

/** A tile decoded off the page: each `next` puts a piece of it together, the last puts it into memory, or throws as `provide` does. */
type Steps = Iterator<unknown>

/** A tile downloaded and not in memory yet: its file, whether it is being decoded off the page, and its steps once it is. */
interface Arrived {
  readonly file: Uint8Array
  away: boolean
  steps?: Steps | undefined
}

/** What the stream works on: the map's tile store (`src/sim/map/tiles.ts`) and where its tiles download from. */
interface TileStreamHost {
  /** Where tile `key` downloads from (`src/maps.ts`). */
  readonly url: (key: string) => URL
  /** The keys of the listed tiles a lookup over the box reads, in key order (`tilesOver`). */
  readonly over: (minX: number, minY: number, maxX: number, maxY: number) => ReadonlyArray<string>
  /** The keys of the tiles in memory (`residentTiles`). */
  readonly resident: () => ReadonlyArray<string>
  /** Takes a downloaded tile file into memory (`provideTile`); may throw (a tile from another build). */
  readonly provide: (file: Uint8Array) => void
  /** Decodes a tile file off the page; `undefined` when it could not, never a rejection (default: `provide` decodes every tile). */
  readonly decode?: (file: Uint8Array) => Promise<Steps | undefined>
  /** Lets tile `key` go (`dropTile`). */
  readonly drop: (key: string) => void
  /** Half the side of the square round the player whose tiles a step reads (`STEP_REACH`), m. */
  readonly reach: number
  /** Called once tile `key` is in memory. */
  readonly onProvided?: (key: string) => void
  /** Called just before tile `key` goes. */
  readonly onDropped?: (key: string) => void
  /** Downloads and gunzips a tile file, cancelled by the signal, telling `count` of the bytes as they come (default: `fetchFile`, then `gunzipped`). */
  readonly load?: (
    url: URL,
    signal: AbortSignal,
    count: (bytes: number) => void,
  ) => Promise<Uint8Array>
  /** Milliseconds, for the retry waits (default: `performance.now`). */
  readonly now?: () => number
  /** Where the browser says `online`, the connection back (default: the window). */
  readonly network?: EventTarget
}

/** A tile stream over `host`: `update` it every animation frame, and step the game only while it is `ready`. */
export const makeTileStream = (host: TileStreamHost) => {
  const { url, over, resident, provide, decode, drop, reach } = host
  const {
    onProvided,
    onDropped,
    load = download,
    now = () => performance.now(),
    network = window,
  } = host
  const loading = new Map<string, Loading>()
  /** Tiles downloaded and not yet handed over. */
  const arrived = new Map<string, Arrived>()
  /** The tiles the game stands still for: those the last `ready` found missing. */
  let missing: ReadonlySet<string> = new Set()
  const failed = new Map<string, Failure>()
  /** Tiles that will never come: tried no more. */
  const gone = new Set<string>()
  /** The tiles the last update kept. */
  let kept: ReadonlySet<string> = new Set()
  /** The tiles the last update asked for. */
  let needed: ReadonlySet<string> = new Set()
  const around = (p: Point, r: number) => over(p.x - r, p.y - r, p.x + r, p.y + r)
  /** The connection is back: a tile it failed waits as after a first failure, so a link that flaps starts it twice a second at most. */
  const online = () => {
    for (const [key, { at, answered }] of failed)
      if (!answered) failed.set(key, { tries: 1, at, until: at + RETRY, answered })
  }
  /** Listens for `online` only while a failed tile the player still needs waits, and no more once one is `gone`: only a reload helps then. */
  const listen = () => {
    if (failed.size > 0 && gone.size === 0) network.addEventListener("online", online)
    else network.removeEventListener("online", online)
  }
  const fail = (key: string, error: unknown, answered = error instanceof HttpError) => {
    if (permanent(error)) {
      gone.add(key)
      listen()
      console.error(`map tile ${key}: ${error instanceof Error ? error.message : String(error)}`)
      return
    }
    const tries = (failed.get(key)?.tries ?? 0) + 1
    const wait = Math.min(RETRY_MAX, RETRY * 2 ** (tries - 1))
    const at = now()
    failed.set(key, { tries, at, until: at + wait, answered })
    listen()
    console.warn(
      `map tile ${key}: ${error instanceof Error ? error.message : String(error)}; retrying within ${wait} ms`,
    )
  }
  const start = (key: string) => {
    const abort = new AbortController(),
      download: Loading = { since: now(), bytes: 0, abort }
    loading.set(key, download)
    load(url(key), abort.signal, (bytes) => {
      download.bytes += bytes
      if (download.bytes < PROGRESS) return
      download.since = now()
      download.bytes = 0
    })
      .then(
        (file) => {
          if (abort.signal.aborted) return
          failed.delete(key)
          const tile: Arrived = { file, away: false }
          arrived.set(key, tile)
          if (decode === undefined || missing.has(key)) return
          tile.away = true
          void decode(file).then((steps) => {
            tile.away = false
            tile.steps = steps
          })
        },
        (error: unknown) => {
          // A cancelled download was settled where it was cancelled: no failure when nothing needs it any more, one at once
          // past its deadline (so its retry waits the backoff).
          if (!abort.signal.aborted) fail(key, error)
        },
      )
      .finally(() => {
        if (loading.get(key) === download) loading.delete(key)
      })
  }
  /** When the last update began (ms), and how long this one works on putting a tile into memory. */
  let updated = now(),
    slice = SLICE
  /** Puts a tile into memory, `whole` or a frame's slice of its steps, and says whether it is in; may throw, as `provide` does. */
  const putIn = ({ file, steps }: Arrived, whole: boolean): boolean => {
    try {
      const until = whole ? Infinity : now() + slice
      if (steps !== undefined)
        for (;;) {
          if (steps.next().done === true) return true
          if (now() >= until) return false
        }
    } catch {
      // `provide` decodes the file afresh, and says what is wrong with it if anything is.
    }
    provide(file)
    return true
  }

  return {
    /**
     * Fetches, hands over and lets go of tiles for the player at `player` (its pose after the last
     * step), the `extra` point and the tiles the renderer's view needs (`wanted`). Call it every
     * animation frame, also while the game is paused, so the downloads go on.
     */
    update: (player: Point, extra: Point | undefined, wanted: ReadonlySet<string>): void => {
      const began = now()
      slice = Math.min(SLICE_MAX, Math.max(SLICE, (began - updated) / 8))
      updated = began
      const urgent = new Set([
        ...around(player, reach),
        ...(extra === undefined ? [] : around(extra, reach)),
      ])
      const need = new Set([
        ...urgent,
        ...around(player, NEAR),
        ...wanted,
        ...(extra === undefined ? [] : around(extra, NEAR)),
      ])
      const here = new Set(resident())
      for (const key of arrived.keys()) if (!need.has(key) || here.has(key)) arrived.delete(key)
      // The most urgent first, one a frame. One the game stands still for, or would now, does not wait for its decode elsewhere.
      const pressing = new Set([...missing, ...around(player, reach)])
      for (const key of need) {
        const tile = arrived.get(key)
        if (tile === undefined || (tile.away && !pressing.has(key))) continue
        try {
          if (!putIn(tile, pressing.has(key))) break
          here.add(key)
          onProvided?.(key)
        } catch (error) {
          fail(key, error, true)
        }
        arrived.delete(key)
        break
      }
      const keep = new Set([
        ...around(player, KEEP),
        ...wanted,
        ...(extra === undefined ? [] : around(extra, NEAR)),
      ])
      for (const key of here)
        if (!keep.has(key) && !kept.has(key)) {
          onDropped?.(key)
          drop(key)
        }
      kept = keep
      needed = need
      const t = now()
      for (const [key, { since, abort }] of loading) {
        if (!need.has(key)) abort.abort("unneeded")
        else if (t - since > DEADLINE) {
          const error = new Error(`under ${PROGRESS} bytes in ${DEADLINE} ms`)
          abort.abort(error)
          fail(key, error)
        } else continue
        loading.delete(key)
      }
      // Once its wait is over, a failure nothing needs any more is forgotten.
      for (const [key, { until }] of failed) if (until <= t && !need.has(key)) failed.delete(key)
      listen()
      for (const key of need) {
        // The game stands still for an urgent tile: it does not wait for a slow download of one that is not.
        const spare = urgent.has(key) && ![...loading.keys()].some((k) => urgent.has(k)) ? 1 : 0
        if (loading.size >= IN_FLIGHT + spare) break
        if (here.has(key) || loading.has(key) || arrived.has(key) || gone.has(key)) continue
        const failure = failed.get(key)
        if (failure !== undefined && failure.until > t) {
          const soon = urgent.has(key) && !failure.answered
          if (!soon || failure.at + RETRY_URGENT > t) continue
        }
        start(key)
      }
    },
    /** The tiles that will never come (`gone`), in the order they failed: a reload is the way on. */
    gone: (): ReadonlyArray<string> => [...gone],
    /**
     * Whether the next `update` for the same player, `extra` and view would do nothing: every tile the last one needed is
     * in memory or gone, none waits to be handed over and none is to be let go. A paused loop rests on it (`main.ts`), so
     * any new wait between a download and `onProvided` counts here too.
     */
    settled: (): boolean => {
      const here = new Set(resident())
      return (
        arrived.size === 0 &&
        [...needed].every((key) => here.has(key) || gone.has(key)) &&
        [...here].every((key) => kept.has(key))
      )
    },
    /** Whether every listed tile a step reads round `player`, and round `extra` when given, is in memory. */
    ready: (player: Point, extra: Point | undefined): boolean => {
      const here = new Set(resident())
      const read = [...around(player, reach), ...(extra === undefined ? [] : around(extra, reach))]
      missing = new Set(read.filter((key) => !here.has(key)))
      return missing.size === 0
    },
  }
}
