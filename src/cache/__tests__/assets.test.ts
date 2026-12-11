import assert from "node:assert/strict"
import { test } from "node:test"

import { type AssetCacheHost, makeAssetCache, RETRY_HEADER } from "../assets.ts"

const SCOPE = "https://example.test/gta/"
const MAP = "assets/monzone-AAAA.bin"
const TILE = "assets/0_0-BBBB.bin"
const url = (file: string) => `${SCOPE}${file}`
/** The headers of a retry. */
const RETRY = { [RETRY_HEADER]: "1" }

/** Opening the storage fails, as in a private window. */
const denied = () => Promise.reject(new DOMException("denied", "SecurityError"))

/** A fake Cache Storage entry list and network: `cached` holds the stored bodies by URL, `fetched` logs every network request. */
const fake = (files: ReadonlyArray<string>, overrides: Partial<AssetCacheHost> = {}) => {
  const cached = new Map<string, string>()
  const fetched: Array<string> = []
  const waiting: Array<Promise<unknown>> = []
  const host: AssetCacheHost = {
    scope: SCOPE,
    files,
    open: () =>
      Promise.resolve({
        match: (key) => {
          const body = cached.get(key)
          return Promise.resolve(body === undefined ? undefined : new Response(body))
        },
        put: async (key, response) => {
          cached.set(key, await response.text())
        },
        keys: () => Promise.resolve([...cached.keys()]),
        delete: (key) => Promise.resolve(cached.delete(key)),
      }),
    fetch: (request) => {
      fetched.push(`${request.url} ${request.cache}`)
      return Promise.resolve(new Response(`body of ${request.url}`))
    },
    ...overrides,
  }
  const worker = makeAssetCache(host)
  const request = (file: string, init?: RequestInit) => new Request(url(file), init)
  const respond = async (req: Request) => {
    const answer = worker.respond(req, (p) => waiting.push(p))
    const response = answer === undefined ? undefined : await answer
    await Promise.all(waiting)
    return response
  }
  return { worker, cached, fetched, request, respond }
}

test("a hashed file of this deploy is fetched once, then answered from the cache", async () => {
  const { cached, fetched, request, respond } = fake([MAP])
  const first = await respond(request(MAP))
  assert.equal(await first!.text(), `body of ${url(MAP)}`)
  assert.deepEqual([...cached.keys()], [url(MAP)])
  const second = await respond(request(MAP))
  assert.equal(await second!.text(), `body of ${url(MAP)}`)
  assert.equal(fetched.length, 1)
})

test("a retry skips the stored copy and replaces it with the network's", async () => {
  const { cached, fetched, request, respond } = fake([MAP])
  cached.set(url(MAP), "bad bytes")
  const response = await respond(request(MAP, { cache: "reload", headers: RETRY }))
  assert.equal(await response!.text(), `body of ${url(MAP)}`)
  assert.equal(cached.get(url(MAP)), `body of ${url(MAP)}`)
  assert.deepEqual(fetched, [`${url(MAP)} reload`])
  assert.equal(await (await respond(request(MAP)))!.text(), `body of ${url(MAP)}`)
  assert.equal(fetched.length, 1, "the next plain request is a hit again")
})

// Chrome gives every request cache: "reload" while DevTools disables the cache, as `pnpm perf` does:
// bypassing the stored copy for that alone would make a warm start read the network.
test("a request that only has a cache mode is still answered from the stored copy", async () => {
  for (const cache of ["reload", "no-store", "no-cache", "force-cache", "default"] as const) {
    const { cached, fetched, request, respond } = fake([MAP])
    cached.set(url(MAP), "stored")
    assert.equal(await (await respond(request(MAP, { cache })))!.text(), "stored", cache)
    assert.deepEqual(fetched, [])
  }
})

test("a reload that the network answers with an error leaves the stored copy", async () => {
  const { cached, request, respond } = fake([MAP], {
    fetch: () => Promise.resolve(new Response("x", { status: 500 })),
  })
  cached.set(url(MAP), "kept")
  assert.equal((await respond(request(MAP, { cache: "reload", headers: RETRY })))!.status, 500)
  assert.equal(cached.get(url(MAP)), "kept")
})

test("a request the cache does not own is left to the browser", async () => {
  const { fetched, request, respond } = fake([MAP])
  assert.equal(await respond(request("index.html")), undefined)
  assert.equal(await respond(request("assets/other-CCCC.bin")), undefined)
  assert.equal(await respond(request(`${MAP}?v=1`)), undefined)
  assert.equal(await respond(request(MAP, { method: "POST", body: "x" })), undefined)
  assert.equal(await respond(request(MAP, { headers: { range: "bytes=0-9" } })), undefined)
  assert.equal(await respond(new Request(`https://elsewhere.test/gta/${MAP}`)), undefined)
  assert.equal(await respond(new Request(`https://example.test/other/${MAP}`)), undefined)
  assert.deepEqual(fetched, [])
})

test("an answer that is not a plain 200 is passed on and not kept", async () => {
  for (const status of [206, 404, 500]) {
    const { cached, request, respond } = fake([MAP], {
      fetch: () => Promise.resolve(new Response("x", { status })),
    })
    const response = await respond(request(MAP))
    assert.equal(response!.status, status)
    assert.equal(cached.size, 0)
  }
})

test("a full or blocked storage still answers from the network", async () => {
  const quota = Object.assign(new Error("full"), { name: "QuotaExceededError" })
  const full = fake([MAP], {
    open: () =>
      Promise.resolve({
        match: () => Promise.resolve(undefined),
        put: () => Promise.reject(quota),
        keys: () => Promise.resolve([]),
        delete: () => Promise.resolve(false),
      }),
  })
  assert.equal(await (await full.respond(full.request(MAP)))!.text(), `body of ${url(MAP)}`)
  const blocked = fake([MAP], {
    open: denied,
  })
  assert.equal(await (await blocked.respond(blocked.request(MAP)))!.text(), `body of ${url(MAP)}`)
  assert.equal(blocked.fetched.length, 1)
})

test("a network error reaches the page as it does without the cache", async () => {
  const { worker, request } = fake([MAP], {
    fetch: () => Promise.reject(new TypeError("Failed to fetch")),
  })
  await assert.rejects(
    worker.respond(request(MAP), () => undefined)!,
    /Failed to fetch/,
  )
})

test("activating deletes this scope's files that the new deploy does not list, and only those", async () => {
  const { worker, cached } = fake([MAP, TILE])
  const old = url("assets/monzone-OLD0.bin")
  const stranger = "https://example.test/other/assets/monzone-OLD0.bin"
  for (const key of [url(MAP), url(TILE), old, url("assets/index-OLD1.js"), stranger])
    cached.set(key, "x")
  await worker.activate()
  assert.deepEqual([...cached.keys()].sort(), [url(MAP), url(TILE), stranger].sort())
})

test("keeping fetches the listed files the cache lacks, from the HTTP cache first", async () => {
  const { worker, cached, fetched } = fake([MAP, TILE])
  cached.set(url(MAP), "kept")
  await worker.keep([url(MAP), url(TILE), url("index.html"), url("assets/unlisted-DDDD.bin")])
  assert.deepEqual(fetched, [`${url(TILE)} force-cache`])
  assert.deepEqual([...cached.keys()].sort(), [url(MAP), url(TILE)].sort())
  assert.equal(cached.get(url(MAP)), "kept")
})

test("keeping survives a file that fails and a storage that is full", async () => {
  const flaky = fake([MAP, TILE], {
    fetch: (request) =>
      request.url === url(MAP)
        ? Promise.reject(new TypeError("offline"))
        : Promise.resolve(new Response("ok")),
  })
  await flaky.worker.keep([url(MAP), url(TILE)])
  assert.deepEqual([...flaky.cached.keys()], [url(TILE)])
  const blocked = fake([MAP], {
    open: denied,
  })
  await blocked.worker.keep([url(MAP)])
  assert.deepEqual(blocked.fetched, [])
})

test("activating with a blocked storage does not throw", async () => {
  const { worker } = fake([MAP], {
    open: denied,
  })
  await worker.activate()
})
