import assert from "node:assert/strict"
import { once } from "node:events"
import { type IncomingHttpHeaders, createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { after, test } from "node:test"
import { setTimeout as sleep } from "node:timers/promises"

import { getBytes, getText, head, pool, request, retryDelayMs } from "../net.ts"

/** Requests seen per path, and the last request's method, URL and headers. */
const hits = new Map<string, number>()
let last: {
  readonly method?: string
  readonly url?: string
  readonly headers: IncomingHttpHeaders
} = { headers: {} }

const server = createServer((req, res) => {
  const path = (req.url ?? "/").split("?")[0]!,
    hit = (hits.get(path) ?? 0) + 1
  hits.set(path, hit)
  last = { method: req.method, url: req.url, headers: req.headers }
  if (path === "/down") res.writeHead(503).end()
  else if (path === "/retry-after" && hit === 1)
    res.writeHead(429, { "retry-after": "0" }).end("try again")
  else if (path === "/retry-after") res.writeHead(200).end("ready")
  else if (path.startsWith("/missing")) res.writeHead(404).end("no")
  else if (path === "/file")
    res
      .writeHead(200, { "content-length": 1234 })
      .end(req.method === "HEAD" ? undefined : "x".repeat(1234))
  else res.writeHead(200).end("hello")
}).listen(0, "127.0.0.1")
await once(server, "listening")
const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
after(() => {
  server.closeAllConnections()
  server.close()
})

test("requests name only the project", async () => {
  assert.equal(await (await request(`${base}/ua`)).text(), "hello")
  assert.equal(last.headers["user-agent"], "gta-lunigiana map build")
  for (const name of ["from", "referer", "cookie", "authorization"])
    assert.equal(last.headers[name], undefined, name)
})

test("request gives a 4xx at once, and the last 5xx when the tries run out", async () => {
  const start = performance.now()
  assert.equal((await request(`${base}/missing`)).status, 404)
  assert.equal(hits.get("/missing"), 1)
  assert.equal((await request(`${base}/down`, "GET", 1)).status, 503)
  assert.equal(hits.get("/down"), 1)
  assert.ok(performance.now() - start < 1000)
})

test("request follows a 429 Retry-After value", async () => {
  const start = performance.now()
  const response = await request(`${base}/retry-after`, "GET", 2)
  assert.equal(response.status, 200)
  assert.equal(await response.text(), "ready")
  assert.equal(hits.get("/retry-after"), 2)
  assert.ok(performance.now() - start < 1000)
})

test("retryDelayMs caps seconds and dates at one minute", () => {
  const now = Date.parse("2026-12-02T12:00:00Z")
  assert.equal(retryDelayMs("3600", 1, now), 60_000)
  assert.equal(retryDelayMs("Fri, 02 Dec 2026 13:00:00 GMT", 1, now), 60_000)
  assert.equal(retryDelayMs(null, 3, now), 8_000)
})

test("request throws a network error when the tries run out", async () => {
  const closed = createServer().listen(0, "127.0.0.1")
  await once(closed, "listening")
  const { port } = closed.address() as AddressInfo
  closed.close()
  await once(closed, "close")
  await assert.rejects(request(`http://127.0.0.1:${port}/`, "GET", 1), TypeError)
})

test("getText and getBytes give a 2xx body and throw with the URL and status otherwise", async () => {
  assert.equal(await getText(`${base}/hello`), "hello")
  assert.deepEqual(await getBytes(`${base}/file`), Buffer.from("x".repeat(1234)))
  await assert.rejects(getText(`${base}/missing-text`), {
    message: `${base}/missing-text: HTTP 404`,
  })
})

test("head reads the status and the size", async () => {
  assert.deepEqual(await head(`${base}/file`), { status: 200, bytes: 1234 })
  assert.equal(last.method, "HEAD")
  assert.equal((await head(`${base}/missing-head`)).status, 404)
})

test("pool gives the results in item order, whatever order the calls end in", async () => {
  const out = await pool([30, 0, 20, 10], 2, async (ms, i) => {
    await sleep(ms)
    return `${i}:${ms}`
  })
  assert.deepEqual(out, ["0:30", "1:0", "2:20", "3:10"])
})

/** pool over `n` items at `limit`: its results and the most calls it ran at once. */
const measure = async (n: number, limit: number) => {
  let active = 0,
    most = 0
  const out = await pool(
    Array.from({ length: n }, (_, i) => i),
    limit,
    async (item) => {
      active++
      most = Math.max(most, active)
      await sleep(1 + (item % 3))
      active--
      return item * 2
    },
  )
  return { out, most }
}

test("pool never runs more than limit calls at once, and runs that many", async () => {
  const { out, most } = await measure(10, 3)
  assert.deepEqual(out, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18])
  assert.equal(most, 3)
})

test("pool with a limit above the items runs them all at once; over no items it calls nothing", async () => {
  const { out, most } = await measure(2, 10)
  assert.deepEqual(out, [0, 2])
  assert.equal(most, 2)
  let calls = 0
  const none = await pool([], 4, () => {
    calls++
    return Promise.resolve()
  })
  assert.deepEqual(none, [])
  assert.equal(calls, 0)
})
