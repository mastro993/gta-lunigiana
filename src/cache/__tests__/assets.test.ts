import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { test } from "node:test"

import { type AssetCacheHost, makeAssetCache } from "../assets.ts"

const SCOPE = "https://example.test/gta/"
const MAP = "assets/monzone-AAAA.bin"
const TILE = "assets/0_0-BBBB.bin"
const STYLE = "assets/index-CCCC.css"
const url = (file: string) => `${SCOPE}${file}`
/** What the network answers for `file`, and its SHA-256 in base64, as the build bakes it. */
const bodyOf = (file: string) => `body of ${url(file)}`
const sha = (body: string) => createHash("sha256").update(body).digest("base64")

/** Opening the storage fails, as in a private window. */
const denied = () => Promise.reject(new DOMException("denied", "SecurityError"))

/** A fake Cache Storage entry list and network: `cached` holds the stored bodies by URL (`types` their content types), `fetched` logs every network request. */
const fake = (files: ReadonlyArray<string>, overrides: Partial<AssetCacheHost> = {}) => {
  const cached = new Map<string, string>()
  const types = new Map<string, string | null>()
  const statuses = new Map<string, number>()
  const fetched: Array<string> = []
  const waiting: Array<Promise<unknown>> = []
  const host: AssetCacheHost = {
    scope: SCOPE,
    files: Object.fromEntries(files.map((file) => [file, sha(bodyOf(file))])),
    open: () =>
      Promise.resolve({
        match: (key) => {
          const body = cached.get(key)
          const type = types.get(key)
          return Promise.resolve(
            body === undefined
              ? undefined
              : new Response(body, {
                  status: statuses.get(key) ?? 200,
                  ...(type ? { headers: { "content-type": type } } : {}),
                }),
          )
        },
        put: async (key, response) => {
          cached.set(key, await response.text())
          types.set(key, response.headers.get("content-type"))
          statuses.set(key, response.status)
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
  return { worker, cached, types, statuses, fetched, request, respond }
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

// The fourth verifier's cases: right bytes stored under a wrong type (a CDN's one bad answer) unstyled every visit, and a
// stored 404 or 500 kept a tile from ever arriving.
test("a stored copy's own type is never trusted: it is served with its file's type", async () => {
  for (const [file, type] of [
    [STYLE, "text/css"],
    [MAP, "application/octet-stream"],
  ] as const) {
    const { cached, types, fetched, request, respond } = fake([file])
    cached.set(url(file), bodyOf(file))
    types.set(url(file), "text/html")
    const hit = await respond(request(file))
    assert.equal(hit!.headers.get("content-type"), type, file)
    assert.equal(await hit!.text(), bodyOf(file))
    assert.deepEqual(fetched, [])
  }
})

test("a stored copy with the right bytes but another status is evicted and answered, and replaced, from the network", async () => {
  for (const status of [404, 500, 206]) {
    const { cached, statuses, fetched, request, respond } = fake([TILE])
    cached.set(url(TILE), bodyOf(TILE))
    statuses.set(url(TILE), status)
    const answer = await respond(request(TILE))
    assert.equal(answer!.status, 200, String(status))
    assert.deepEqual(fetched, [`${url(TILE)} default`])
    const again = await respond(request(TILE))
    assert.equal(again!.status, 200)
    assert.equal(fetched.length, 1, "the next request is a hit again")
  }
})

// Verifiers' cases 3c to 3f: a stored file with any wrong bytes (garbled, cut short at a statement, an HTML page) was served.
test("a stored copy whose digest does not match is evicted and answered, and replaced, from the network", async () => {
  for (const bad of ["", "garbled", `${bodyOf(MAP)};`, bodyOf(MAP).slice(0, -1)]) {
    const { cached, fetched, request, respond } = fake([MAP])
    cached.set(url(MAP), bad)
    assert.equal(await (await respond(request(MAP)))!.text(), bodyOf(MAP), JSON.stringify(bad))
    assert.deepEqual(fetched, [`${url(MAP)} default`])
    assert.equal(cached.get(url(MAP)), bodyOf(MAP), "the right bytes are stored in its place")
    assert.equal(await (await respond(request(MAP)))!.text(), bodyOf(MAP))
    assert.equal(fetched.length, 1, "the next request is a hit again")
  }
})

test("a network answer that does not match is passed on, not stored, and leaves no bad copy", async () => {
  const { cached, request, respond } = fake([MAP], {
    fetch: () => Promise.resolve(new Response("<html>captive portal</html>")),
  })
  assert.equal(await (await respond(request(MAP)))!.text(), "<html>captive portal</html>")
  assert.equal(cached.size, 0, "a cold miss stores nothing")
  cached.set(url(MAP), "garbled")
  assert.equal(await (await respond(request(MAP)))!.text(), "<html>captive portal</html>")
  assert.equal(cached.size, 0, "a bad copy is evicted even when the network's answer is no better")
})

test("a stored copy that cannot be read is evicted like a wrong one", async () => {
  const { cached, request, respond } = fake([MAP], {
    open: () =>
      Promise.resolve({
        match: () =>
          Promise.resolve(
            new Response(new ReadableStream({ start: (body) => body.error(new Error("io")) })),
          ),
        put: (key, response) => response.text().then((body) => void cached.set(key, body)),
        keys: () => Promise.resolve([]),
        delete: (key) => Promise.resolve(cached.delete(key)),
      }),
  })
  assert.equal(await (await respond(request(MAP)))!.text(), bodyOf(MAP))
  assert.equal(cached.get(url(MAP)), bodyOf(MAP))
})

// Chrome gives every request cache: "reload" while DevTools disables the cache, as `pnpm perf` does:
// bypassing the stored copy for that alone would make a warm start read the network.
test("a request that only has a cache mode is still answered from the stored copy", async () => {
  for (const cache of ["reload", "no-store", "no-cache", "force-cache", "default"] as const) {
    const { cached, fetched, request, respond } = fake([MAP])
    cached.set(url(MAP), bodyOf(MAP))
    assert.equal(await (await respond(request(MAP, { cache })))!.text(), bodyOf(MAP), cache)
    assert.deepEqual(fetched, [])
  }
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

// A start that failed for the connection keeps the stored files (src/cache/drop.ts), so no stored file may look like one.
test("while the network answers, nothing the storage holds or does makes a request fail", async () => {
  const kept = bodyOf(MAP)
  const copies: Record<string, () => Response> = {
    "cut short": () => new Response(kept.slice(0, 5)),
    garbled: () => new Response(`x${kept.slice(1)}`),
    "a captive portal's page": () =>
      new Response("<!doctype html>", { headers: { "content-type": "text/html" } }),
    "the wrong type": () => new Response(kept, { headers: { "content-type": "text/html" } }),
    "an encoding it does not have": () =>
      new Response(kept, { headers: { "content-encoding": "gzip" } }),
    "an error's status": () => new Response(kept, { status: 500 }),
    "no body": () => new Response(null, { status: 204 }),
    unreadable: () =>
      new Response(new ReadableStream({ start: (body) => body.error(new TypeError("io")) })),
    "an error": () => Response.error(),
  }
  const refuse = () => Promise.reject(new TypeError("Failed to fetch"))
  for (const [name, copy] of Object.entries(copies))
    for (const change of [() => Promise.resolve(true), refuse]) {
      const { request, respond } = fake([MAP], {
        open: () =>
          Promise.resolve({
            match: () => Promise.resolve(copy()),
            put: () => change().then(() => undefined),
            keys: refuse,
            delete: change,
          }),
      })
      const answer = (await respond(request(MAP)))!
      assert.deepEqual([answer.status, await answer.text()], [200, kept], name)
    }
  const { request, respond } = fake([MAP], {
    open: () => Promise.resolve({ match: refuse, put: refuse, keys: refuse, delete: refuse }),
  })
  assert.equal(await (await respond(request(MAP)))!.text(), kept, "a storage that refuses it all")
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

test("keeping stores a file only when its digest matches", async () => {
  const { worker, cached } = fake([MAP, TILE], {
    fetch: (request) =>
      Promise.resolve(new Response(request.url === url(MAP) ? "cut sh" : bodyOf(TILE))),
  })
  await worker.keep([url(MAP), url(TILE)])
  assert.deepEqual([...cached.keys()], [url(TILE)])
})

test("keeping survives a file that fails and a storage that is full", async () => {
  const flaky = fake([MAP, TILE], {
    fetch: (request) =>
      request.url === url(MAP)
        ? Promise.reject(new TypeError("offline"))
        : Promise.resolve(new Response(bodyOf(TILE))),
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
