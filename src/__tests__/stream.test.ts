import assert from "node:assert/strict"
import { test } from "node:test"
import { gzipSync } from "node:zlib"

import { STEP_REACH, tilesOver } from "../sim/map/tiles.ts"
import {
  ConnectionError,
  fetchFile,
  gunzipped,
  HttpError,
  KEEP,
  makeTileStream,
  NEAR,
  type Point,
} from "../stream.ts"

/** Lets every settled download's handlers run. */
const settle = () =>
  new Promise<void>((done) => {
    setImmediate(done)
  })

/**
 * A fake tile store and network: `load` records each request and waits for the test to answer it,
 * a tile file is its key's bytes, and `calls` logs what the stream did, in order.
 */
const fake = (resident: ReadonlyArray<string> = []) => {
  const here = new Set(resident)
  const pending = new Map<
    string,
    {
      ok: (file: Uint8Array) => void
      fail: (error: Error) => void
      count: (bytes: number) => void
    }
  >()
  const requested: Array<string> = []
  const calls: Array<string> = []
  let clock = 0
  const host = {
    url: (key: string) => new URL(`${key}.bin`, "https://tiles.test/"),
    over: tilesOver,
    resident: () => [...here],
    provide: (file: Uint8Array) => {
      const key = new TextDecoder().decode(file)
      calls.push(`provide ${key}`)
      here.add(key)
    },
    drop: (key: string) => {
      calls.push(`drop ${key}`)
      here.delete(key)
    },
    reach: STEP_REACH,
    onProvided: (key: string) => calls.push(`provided ${key}`),
    onDropped: (key: string) => calls.push(`dropped ${key}`),
    load: (url: URL, signal: AbortSignal, count: (bytes: number) => void) =>
      new Promise<Uint8Array>((ok, fail) => {
        const key = url.pathname.slice(1, -".bin".length)
        requested.push(key)
        pending.set(key, { ok, fail, count })
        // As fetch does: a cancelled download fails with the signal's reason.
        signal.addEventListener("abort", () => {
          pending.delete(key)
          fail(signal.reason instanceof Error ? signal.reason : new Error(String(signal.reason)))
        })
      }),
    now: () => clock,
    network: new EventTarget(),
  }
  return {
    host,
    here,
    requested,
    calls,
    /** Answers the download of `key` with its file. */
    answer: (key: string) => {
      pending.get(key)!.ok(new TextEncoder().encode(key))
      pending.delete(key)
    },
    /** Fails the download of `key` (a server error, unless given another). */
    refuse: (key: string, error = new Error("HTTP 503")) => {
      pending.get(key)!.fail(error)
      pending.delete(key)
    },
    pending: () => [...pending.keys()],
    /** `bytes` more of the file of `key` come. */
    bring: (key: string, bytes: number) => pending.get(key)!.count(bytes),
    /** The browser says the connection is back. */
    online: () => host.network.dispatchEvent(new Event("online")),
    wait: (ms: number) => (clock += ms),
  }
}

const none: ReadonlySet<string> = new Set()
/** What fetch throws when no answer comes: the connection is down, or the server is. */
const lost = () => new TypeError("Failed to fetch")
/** In tile 0_0, 900 m from its south-west corner: the step's square holds only 0_0, the kilometre round it four tiles. */
const near: Point = { x: 900, y: 900 }

test("the tiles the next step reads are asked for first, then the rest within a kilometre, three at a time", async () => {
  const net = fake()
  const stream = makeTileStream(net.host)
  assert.deepEqual(tilesOver(300, 300, 1500, 1500), ["0_0"], "the step's square")
  assert.deepEqual(
    tilesOver(near.x - NEAR, near.y - NEAR, near.x + NEAR, near.y + NEAR),
    ["-1_-1", "0_-1", "-1_0", "0_0"],
    "the kilometre round the player",
  )
  stream.update(near, undefined, none)
  assert.deepEqual(net.requested, ["0_0", "-1_-1", "0_-1"])
  stream.update(near, undefined, none)
  assert.equal(net.requested.length, 3, "no fourth download while three run")
  for (const key of net.pending()) net.answer(key)
  await settle()
  assert.equal(stream.ready(near, undefined), false, "downloaded is not yet handed over")
  stream.update(near, undefined, none)
  assert.deepEqual(net.calls, ["provide 0_0", "provided 0_0"], "one tile a frame, the step's first")
  assert.equal(stream.ready(near, undefined), true)
  assert.deepEqual(net.requested, ["0_0", "-1_-1", "0_-1", "-1_0"], "the fourth once one is done")
  stream.update(near, undefined, none)
  stream.update(near, undefined, none)
  assert.deepEqual(net.calls.slice(2), [
    "provide -1_-1",
    "provided -1_-1",
    "provide 0_-1",
    "provided 0_-1",
  ])
})

test("ready: every tile a step reads round the player and round the extra point (the respawn) is in memory; the extra's come before the player's kilometre", () => {
  const net = fake(["0_0"])
  const stream = makeTileStream(net.host)
  assert.equal(stream.ready(near, undefined), true)
  assert.equal(stream.ready({ x: 1700, y: 900 }, undefined), false, "600 m east reaches 1_0")
  const respawn = { x: -1000, y: -3000 }
  assert.deepEqual(tilesOver(-1600, -3600, -400, -2400), ["-1_-2"], "the respawn's step square")
  assert.equal(stream.ready(near, respawn), false)
  stream.update(near, respawn, none)
  assert.deepEqual(net.requested, ["-1_-2", "-1_-1", "0_-1"])
  net.here.add("-1_-2")
  assert.equal(stream.ready(near, respawn), true)
})

test("a tile the next step reads starts at once though three others hold every slot: one more at a time, and none for the others", async () => {
  const net = fake(["0_0"])
  const stream = makeTileStream(net.host)
  stream.update(near, undefined, new Set(["2_0"]))
  assert.deepEqual(net.pending(), ["-1_-1", "0_-1", "-1_0"], "the kilometre round the player")
  // The player dies: the game stands still for the respawn's tile, and no slow download need end first.
  const respawn = { x: -1000, y: -3000 }
  stream.update(near, respawn, new Set(["2_0"]))
  assert.deepEqual(net.pending(), ["-1_-1", "0_-1", "-1_0", "-1_-2"])
  net.answer("-1_-1")
  await settle()
  stream.update(near, respawn, new Set(["2_0"]))
  assert.deepEqual(net.pending(), ["0_-1", "-1_0", "-1_-2"], "three run: 2_0 waits its turn")
})

test("a tile is let go only past 1.5 km from the player, never while the view or the extra point needs it, and the host hears first", () => {
  const net = fake(["0_0", "1_1", "2_0", "-2_-2"])
  const stream = makeTileStream(net.host)
  assert.ok(!tilesOver(near.x - KEEP, near.y - KEEP, near.x + KEEP, near.y + KEEP).includes("2_0"))
  stream.update(near, { x: -3000, y: -3000 }, new Set(["2_0"]))
  assert.deepEqual(
    net.calls.filter((call) => call.includes("drop")),
    [],
    "1_1 lies within 1.5 km, the view wants 2_0, -2_-2 is by the extra point",
  )
  stream.update(near, undefined, none)
  assert.equal(
    net.calls.filter((call) => call.includes("drop")).length,
    0,
    "the last update kept them",
  )
  stream.update(near, undefined, none)
  assert.deepEqual(
    net.calls.filter((call) => call.includes("drop")),
    ["dropped 2_0", "drop 2_0", "dropped -2_-2", "drop -2_-2"],
  )
  assert.ok(net.here.has("1_1") && net.here.has("0_0"))
})

// Review of #64: the steps of the frame that jumped (a respawn, a teleport) left events at the old place (a skid, a crash), and the
// render and audio read the ground there after the stream had let its tiles go: "map tile i_j not loaded".
test("a tile goes only once two updates running would let it go: the frame after a jump still reads the old place", () => {
  const net = fake(["0_0"])
  const stream = makeTileStream(net.host)
  stream.update(near, undefined, none)
  const far: Point = { x: 4900, y: -5900 }
  stream.update(far, undefined, none)
  assert.ok(net.here.has("0_0"), "kept through the frame of the jump")
  stream.update(far, undefined, none)
  assert.deepEqual(
    net.calls.filter((call) => call.includes("drop")),
    ["dropped 0_0", "drop 0_0"],
  )
})

test("settled: nothing downloading, waiting to be handed over, waiting to be tried again or to be let go", async (t) => {
  t.mock.method(console, "warn", () => {})
  t.mock.method(console, "error", () => {})
  const net = fake(["0_0", "-1_-1", "0_-1"])
  const stream = makeTileStream(net.host)
  assert.equal(stream.settled(), false, "nothing asked for yet")
  stream.update(near, undefined, none)
  assert.equal(stream.settled(), false, "-1_0 downloads")
  net.refuse("-1_0")
  await settle()
  stream.update(near, undefined, none)
  assert.equal(stream.settled(), false, "offline: it waits for its next try")
  net.wait(500)
  stream.update(near, undefined, none)
  net.answer("-1_0")
  await settle()
  assert.equal(stream.settled(), false, "downloaded, not handed over")
  stream.update(near, undefined, none)
  assert.equal(stream.settled(), true)
  stream.update(near, undefined, new Set(["2_0"]))
  assert.equal(stream.settled(), false, "the view turned to a tile")
  net.refuse("2_0", new HttpError(new URL("https://tiles.test/2_0.bin"), 404))
  await settle()
  assert.equal(stream.settled(), true, "one that never comes is not waited for")
  net.here.add("5_5")
  stream.update(near, undefined, new Set(["5_5"]))
  assert.equal(stream.settled(), true)
  stream.update(near, undefined, none)
  assert.equal(stream.settled(), false, "5_5 is to go")
  stream.update(near, undefined, none)
  assert.equal(stream.settled(), true)
})

test("a failed download is retried after a wait that doubles", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  const tries = () => net.requested.filter((key) => key === "0_0").length
  stream.update(near, undefined, none)
  net.refuse("0_0")
  net.answer("-1_-1")
  net.answer("0_-1")
  await settle()
  stream.update(near, undefined, none)
  assert.equal(tries(), 1, "not at once")
  net.wait(501)
  stream.update(near, undefined, none)
  assert.equal(tries(), 2, "after half a second")
  net.refuse("0_0")
  await settle()
  net.wait(900)
  stream.update(near, undefined, none)
  assert.equal(tries(), 2, "the second wait is a second")
  net.wait(101)
  stream.update(near, undefined, none)
  assert.equal(tries(), 3)
  net.answer("0_0")
  await settle()
  stream.update(near, undefined, none)
  assert.equal(stream.ready(near, undefined), true)
})

/**
 * A stream over `net` whose downloads all fail with `error` at once, updated every 100 ms for `ms`:
 * how many downloads of each tile started in that time.
 */
const outage = async (
  net: ReturnType<typeof fake>,
  stream: ReturnType<typeof makeTileStream>,
  ms: number,
  error: () => Error,
) => {
  const before = net.requested.length
  for (let t = 0; t < ms; t += 100) {
    stream.update(near, undefined, none)
    for (const key of net.pending()) net.refuse(key, error())
    await settle()
    net.wait(100)
  }
  const starts = new Map<string, number>()
  for (const key of net.requested.slice(before)) starts.set(key, (starts.get(key) ?? 0) + 1)
  return starts
}

test("the connection is back (online): every tile it failed is asked for again within half a second, three at a time, however long it was down", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  await outage(net, stream, 120_000, lost)
  const asked = net.requested.length
  net.online()
  net.wait(500)
  stream.update(near, undefined, none)
  assert.deepEqual(net.requested.slice(asked), ["0_0", "-1_-1", "0_-1"])
  // It was not back after all: the waits grow again, the second a second long.
  for (const key of net.pending()) net.refuse(key, lost())
  await settle()
  net.wait(999)
  stream.update(near, undefined, none)
  assert.deepEqual(net.requested.slice(asked + 3), ["-1_0"], "the fourth had not had its turn")
  net.wait(1)
  stream.update(near, undefined, none)
  assert.deepEqual(net.requested.slice(asked + 4), ["0_0", "-1_-1"])
})

test("with no online event (a VPN, a captive portal) a tile the next step reads waits 2 s at most, the others up to 16 s", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  await outage(net, stream, 60_000, lost)
  const starts = await outage(net, stream, 160_000, lost)
  assert.ok(starts.get("0_0")! >= 75 && starts.get("0_0")! <= 80, `0_0: ${starts.get("0_0")}`)
  for (const key of ["-1_-1", "0_-1", "-1_0"]) assert.equal(starts.get(key), 10, key)
})

test("a server that answers with an error keeps its backoff: no shorter wait for the next step's tile, and online changes nothing", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  const down = () => new HttpError(new URL("https://tiles.test/0_0.bin"), 503)
  await outage(net, stream, 60_000, down)
  const asked = net.requested.length
  net.online()
  net.wait(500)
  stream.update(near, undefined, none)
  assert.equal(net.requested.length, asked)
  const starts = await outage(net, stream, 160_000, down)
  for (const [key, count] of starts) assert.equal(count, 10, key)
})

test("a connection that flaps, online ten times a second, starts each tile twice a second at most", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  const starts = new Map<string, number>()
  for (let i = 0; i < 100; i++) {
    for (const [key, count] of await outage(net, stream, 100, lost))
      starts.set(key, (starts.get(key) ?? 0) + count)
    net.online()
  }
  assert.equal(starts.size, 4)
  for (const [key, count] of starts) assert.ok(count >= 15 && count <= 20, `${key}: ${count}`)
})

test("it listens for online only while a failed tile waits, and no more once a tile is gone", async (t) => {
  t.mock.method(console, "warn", () => {})
  t.mock.method(console, "error", () => {})
  const net = fake()
  const heard = new Set<unknown>()
  t.mock.method(net.host.network, "addEventListener", (_: string, f: unknown) => heard.add(f))
  t.mock.method(net.host.network, "removeEventListener", (_: string, f: unknown) => heard.delete(f))
  const stream = makeTileStream(net.host)
  stream.update(near, undefined, none)
  assert.equal(heard.size, 0, "nothing has failed")
  net.refuse("0_0", lost())
  net.refuse("-1_-1", lost())
  await settle()
  assert.equal(heard.size, 1)
  net.wait(500)
  stream.update(near, undefined, none)
  net.answer("0_0")
  await settle()
  stream.update(near, undefined, none)
  assert.equal(heard.size, 1, "-1_-1 has not come")
  net.answer("-1_-1")
  await settle()
  stream.update(near, undefined, none)
  assert.equal(heard.size, 0, "both came")
  net.refuse("0_-1", lost())
  await settle()
  net.wait(500)
  stream.update({ x: 4900, y: -5900 }, undefined, none)
  assert.equal(heard.size, 0, "the player has left the tile that failed")
  stream.update(near, undefined, none)
  net.refuse("0_-1", lost())
  await settle()
  assert.equal(heard.size, 1)
  net.refuse("-1_0", new HttpError(new URL("https://tiles.test/-1_0.bin"), 404))
  await settle()
  assert.equal(heard.size, 0, "a tile is gone: only a reload helps")
  net.wait(500)
  stream.update(near, undefined, none)
  net.refuse("0_-1", lost())
  await settle()
  assert.equal(heard.size, 0, "a later failure does not listen again")
})

test("a tile the store refuses (from another build) or the server has not (404) is gone: tried no more, and named", async (t) => {
  t.mock.method(console, "error", () => {})
  const net = fake()
  const stream = makeTileStream({
    ...net.host,
    provide: (file) => {
      if (new TextDecoder().decode(file) === "0_0")
        throw new Error("map tile 0_0 is from another build")
      net.host.provide(file)
    },
  })
  stream.update(near, undefined, none)
  for (const key of net.pending()) net.answer(key)
  await settle()
  for (let frame = 0; frame < 3; frame++) stream.update(near, undefined, none)
  // The fourth tile of the kilometre started once a slot was free: the server has no such file.
  net.refuse("-1_0", new HttpError(new URL("https://tiles.test/-1_0.bin"), 404))
  await settle()
  net.wait(20_000)
  for (let frame = 0; frame < 3; frame++) stream.update(near, undefined, none)
  assert.deepEqual(stream.gone(), ["0_0", "-1_0"])
  assert.equal(stream.ready(near, undefined), false)
  assert.deepEqual(net.requested, ["0_0", "-1_-1", "0_-1", "-1_0"], "neither is asked for again")
})

test("a download that stalls past its deadline is cancelled and tried again; one nothing needs any more is cancelled, not failed", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  stream.update(near, undefined, none)
  assert.deepEqual(net.pending(), ["0_0", "-1_-1", "0_-1"])
  net.wait(15_001)
  stream.update(near, undefined, none)
  await settle()
  // All three were cancelled, and none is asked for again before its retry wait (review of #64: they restarted at once): a
  // freed slot goes to the kilometre's fourth tile, never tried yet.
  assert.deepEqual(net.requested.slice(3), ["-1_0"])
  stream.update(near, undefined, none)
  assert.deepEqual(net.requested.slice(3), ["-1_0"])
  // Once the wait is over they are asked for again, most urgent first, into the two slots left.
  net.wait(501)
  stream.update(near, undefined, none)
  assert.deepEqual(net.requested.slice(4), ["0_0", "-1_-1"])
  // Far away: the downloads round `near` are cancelled with no failure, so they start at once when needed again.
  const far: Point = { x: 4900, y: -5900 }
  stream.update(far, undefined, none)
  await settle()
  stream.update(near, undefined, none)
  assert.deepEqual(net.pending().slice(0, 1), ["0_0"])
})

test("a slow download goes on while it brings 16 kB in every 15 s; one that trickles is cancelled after 15 s", async (t) => {
  t.mock.method(console, "warn", () => {})
  const net = fake()
  const stream = makeTileStream(net.host)
  stream.update(near, undefined, none)
  assert.deepEqual(net.pending(), ["0_0", "-1_-1", "0_-1"])
  // 0_0 at 1.1 kB/s in chunks, for the 10 min a 0.7 MB tile takes so; -1_-1 brings a byte every 14 s, 0_-1 nothing.
  for (let s = 0; s < 600; s += 7) {
    net.wait(7000)
    assert.ok(net.pending().includes("0_0"), `0_0 still runs after ${s + 7} s`)
    net.bring("0_0", 8000)
    if (s % 14 === 7 && net.pending().includes("-1_-1")) net.bring("-1_-1", 1)
    stream.update(near, undefined, none)
    await settle()
    const running = net.pending().filter((key) => key === "-1_-1" || key === "0_-1")
    if (s === 7) assert.equal(running.length, 2, "both still run after 14 s")
    if (s === 14) assert.equal(running.length, 0, "both are cancelled after 21 s")
  }
  // It stops moving: 15 s later its slot is free.
  net.wait(15_001)
  stream.update(near, undefined, none)
  assert.ok(!net.pending().includes("0_0"))
})

test("a download that lands once nothing needs it is let go, not handed over", async () => {
  const net = fake()
  const stream = makeTileStream(net.host)
  stream.update(near, undefined, none)
  for (const key of net.pending()) net.answer(key)
  await settle()
  const far = { x: 4500, y: -7500 }
  assert.ok(!tilesOver(far.x - KEEP, far.y - KEEP, far.x + KEEP, far.y + KEEP).includes("0_0"))
  stream.update(far, undefined, none)
  assert.ok(net.calls.every((call) => !call.endsWith(" 0_0")))
})

// The start keeps its stored files only after a `ConnectionError` (src/cache/drop.ts): it must never stand for bad bytes.
test("a lost connection is told from bytes that are not the file's, whatever the browser calls both", async (t) => {
  const lost = new TypeError("Failed to fetch")
  const rejected = t.mock.method(globalThis, "fetch", () => Promise.reject(lost))
  await assert.rejects(
    fetchFile(new URL("https://tiles.test/0_0.bin")),
    (error) =>
      error instanceof ConnectionError && error.cause === lost && error.message === lost.message,
  )
  rejected.mock.restore()
  const zipped = gzipSync(new TextEncoder().encode('{"version":3}\n'.repeat(500)))
  const half = zipped.subarray(0, zipped.length >> 1)
  const breaks = new ReadableStream({
    start: (body) => body.enqueue(half),
    pull: (body) => body.error(new TypeError("network error")),
  })
  await assert.rejects(gunzipped(new Response(breaks)), ConnectionError)
  await assert.rejects(
    gunzipped(new Response(half)),
    (error) => error instanceof TypeError && !(error instanceof ConnectionError),
    "whole answer, half a file",
  )
})

test("tile files arrive gunzipped, their compressed bytes counted as they come", async () => {
  const file = new TextEncoder().encode('{"version":3}\n'.repeat(50))
  const zipped = gzipSync(file)
  let counted = 0
  const out = await gunzipped(new Response(zipped), (bytes) => (counted += bytes))
  assert.deepEqual(out, file)
  assert.equal(counted, zipped.length)
})

test("a download that fails names the file and the status", async (t) => {
  t.mock.method(globalThis, "fetch", () => Promise.resolve(new Response(null, { status: 404 })))
  await assert.rejects(fetchFile(new URL("https://tiles.test/0_0.bin")), /\/0_0\.bin: HTTP 404/)
})

/**
 * `fake` with a decoder off the page: `decoded` answers a tile with `steps` steps of 1 ms each, the last of
 * which puts it into memory, or, given none, says it could not be decoded there.
 */
const offPage = () => {
  const net = fake()
  const away = new Map<string, (steps: Iterator<unknown> | undefined) => void>()
  const handed: Array<string> = []
  const host = {
    ...net.host,
    decode: (file: Uint8Array) =>
      new Promise<Iterator<unknown> | undefined>((done) => {
        const key = new TextDecoder().decode(file)
        handed.push(key)
        away.set(key, done)
      }),
  }
  function* putTogether(key: string, steps: number, error?: Error) {
    for (let k = 1; ; k++) {
      net.wait(1)
      net.calls.push(`step ${key}`)
      if (error !== undefined) throw error
      if (k === steps) break
      yield
    }
    net.here.add(key)
  }
  return {
    ...net,
    host,
    /** The tiles handed to the decoder, in order. */
    handed,
    /** Every pending download comes, and the handlers run. */
    land: async () => {
      for (const key of net.pending()) net.answer(key)
      await settle()
    },
    decoded: async (key: string, steps?: number, error?: Error) => {
      away.get(key)!(steps === undefined ? undefined : putTogether(key, steps, error))
      await settle()
    },
  }
}
const stepsOf = (key: string, n: number) => Array.from({ length: n }, () => `step ${key}`)
/** `near` with its own tile in memory: the three others within a kilometre are merely near. */
const settled = () => {
  const net = offPage()
  net.here.add("0_0")
  const stream = makeTileStream(net.host)
  const frame = (player = near, extra?: Point) => {
    stream.update(player, extra, none)
    return stream.ready(player, extra)
  }
  return { net, stream, frame }
}

test("a tile no step reads yet is decoded off the page and put into memory 2 ms a frame, one tile at a time, the most urgent first", async () => {
  const { net, frame } = settled()
  frame()
  await net.land()
  assert.deepEqual(net.handed, ["-1_-1", "0_-1", "-1_0"])
  frame()
  assert.deepEqual(net.calls, [], "all three are still away")
  await net.decoded("0_-1", 1)
  await net.decoded("-1_-1", 5)
  frame()
  frame()
  assert.ok(!net.here.has("-1_-1"), "half together is not in memory")
  frame()
  frame()
  assert.deepEqual(net.calls, [
    ...stepsOf("-1_-1", 5),
    "provided -1_-1",
    "step 0_-1",
    "provided 0_-1",
  ])
  assert.deepEqual(net.requested, ["-1_-1", "0_-1", "-1_0"], "each downloaded once")
})

test("a slow host puts more of a tile together a frame, an eighth of the time between two, 8 ms at most", async () => {
  const { net, frame } = settled()
  frame()
  await net.land()
  await net.decoded("-1_-1", 40)
  const done = (ms: number) => {
    net.wait(ms)
    const before = net.calls.length
    frame()
    return net.calls.length - before
  }
  done(16)
  // Each step takes 1 ms, which the time to the next frame counts too.
  assert.deepEqual([done(14), done(38), done(1000), done(0)], [2, 5, 8, 2])
})

test("a tile the game stands still for is decoded on the page the frame after it lands, as without a worker: a jump's four, one a frame", async () => {
  const { net, frame } = settled()
  frame()
  await net.land()
  frame()
  // To the corner of four tiles far away: the step there reads them all.
  const jump: Point = { x: -14000, y: -6000 }
  const four = tilesOver(jump.x - STEP_REACH, jump.y - STEP_REACH, jump.x + 600, jump.y + 600)
  assert.equal(four.length, 4)
  assert.equal(frame(near, jump), false)
  net.handed.length = 0
  for (let n = 0; n < 4; n++) {
    await net.land()
    frame(near, jump)
  }
  await net.land()
  assert.equal(frame(near, jump), true)
  assert.deepEqual(net.handed, [], "none waits for the worker")
  assert.deepEqual(
    net.calls,
    four.flatMap((key) => [`provide ${key}`, `provided ${key}`]),
  )
})

test("a tile still being decoded, or half together, when the player comes to it is in memory that very frame", async () => {
  const { net, frame } = settled()
  frame()
  await net.land()
  await net.decoded("-1_0", 9)
  await net.decoded("0_-1")
  frame()
  frame()
  assert.ok(!net.here.has("-1_0"), "0_-1 came first, then a slice of it")
  net.calls.length = 0
  const west: Point = { x: 500, y: 900 }
  assert.deepEqual(tilesOver(west.x - 600, west.y - 600, west.x + 600, west.y + 600), [
    "-1_0",
    "0_0",
  ])
  assert.equal(frame(west), true)
  assert.deepEqual(net.calls, [...stepsOf("-1_0", 7), "provided -1_0"])
  const corner: Point = { x: 500, y: 500 }
  assert.equal(frame(corner), true, "-1_-1 is still away: the page decodes it from the file")
  assert.deepEqual(net.calls.slice(8), ["provide -1_-1", "provided -1_-1"])
  await net.decoded("-1_-1", 1)
  frame(corner)
  assert.equal(net.calls.length, 10, "the worker's answer, now late, is let go")
})

test("a tile that could not be decoded off the page is decoded on it, from the file it has; its steps failing too", async () => {
  const { net, frame } = settled()
  frame()
  await net.land()
  await net.decoded("-1_-1")
  await net.decoded("0_-1", 3, new Error("half a tile"))
  frame()
  frame()
  assert.deepEqual(net.calls, [
    "provide -1_-1",
    "provided -1_-1",
    "step 0_-1",
    "provide 0_-1",
    "provided 0_-1",
  ])
  assert.deepEqual(net.requested, ["-1_-1", "0_-1", "-1_0"], "none is downloaded again")
})

test("a tile from another build, decoded off the page or not, is gone with the store's own words", async (t) => {
  const said = t.mock.method(console, "error", () => {})
  const { net } = settled()
  const refuse = () => {
    throw new Error("map tile is from another build (b, not a)")
  }
  const stream = makeTileStream({ ...net.host, provide: refuse })
  stream.update(near, undefined, none)
  await net.land()
  await net.decoded("-1_-1", 1, new Error("map tile is from another build (b, not a)"))
  await net.decoded("0_-1")
  for (let frame = 0; frame < 3; frame++) stream.update(near, undefined, none)
  assert.deepEqual(stream.gone(), ["-1_-1", "0_-1"])
  assert.deepEqual(said.mock.calls[0]!.arguments, [
    "map tile -1_-1: map tile is from another build (b, not a)",
  ])
})

test("a tile nothing needs any more while it is away or half together is let go, and downloaded again when it is needed again", async () => {
  const { net, frame } = settled()
  const far: Point = { x: 4900, y: -5900 }
  frame()
  await net.land()
  await net.decoded("-1_-1", 9)
  frame()
  frame(far)
  await net.decoded("0_-1", 1)
  net.calls.length = 0
  frame(far)
  frame()
  assert.ok(net.calls.every((call) => !call.includes("-1_-1") && !call.includes("0_-1")))
  await net.land()
  await net.land()
  assert.equal(net.requested.filter((key) => key === "-1_-1").length, 2)
  assert.equal(net.handed.filter((key) => key === "-1_-1").length, 2)
  await net.decoded("-1_-1", 1)
  net.calls.length = 0
  frame()
  frame()
  assert.deepEqual(net.calls.slice(-2), ["step -1_-1", "provided -1_-1"], "after 0_0, the step's")
})
