// Checks the service worker across a deploy (src/cache/): serves one production build, visits it
// in headless Chrome until the worker keeps its files, swaps the served folder for another build
// whose files carry other hashes, visits again, and fails unless the new map was the one loaded,
// every file of the old deploy that the new one lacks left the cache, and the files the two share
// stayed. Both builds are `pnpm build --base=./ --outDir <dir>`; for a second one with a new map,
// build a copy of the tree whose map is gzipped again (`gzip -dc monzone.bin | gzip -1 >`, the
// same map in other bytes, so another hash).
// Run: node src/tools/cache-deploy.ts <old-dist> <new-dist> [--port N]  (Chrome as docs/standards/playtest.md step 2 says)
import { once } from "node:events"
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs"
import { createServer } from "node:http"
import type { AddressInfo } from "node:net"
import { extname, join, resolve, sep } from "node:path"
import { setTimeout as sleep } from "node:timers/promises"
import { parseArgs } from "node:util"

import { CACHE } from "../cache/assets.ts"
import { evaluate, openTab } from "./cdp.ts"
import { forgetOrigin, KEPT_SCRIPT } from "./playtest-warm.ts"
import { navigate, prepare } from "./playtest.ts"

/** A built deploy: its map file and every hashed file, as paths from its root (`assets/x-1.js`). */
export interface Deploy {
  readonly map: string
  readonly files: ReadonlySet<string>
}

/** What a visit left: the files the page loaded and the files Cache Storage holds, as paths from the root. */
export interface Visit {
  readonly loaded: ReadonlyArray<string>
  readonly cached: ReadonlyArray<string>
}

/**
 * What a visit to the new deploy got wrong, one sentence each: `first` is the visit to the old
 * deploy and `second` the one after the swap.
 */
export const deployFailures = (
  old: Deploy,
  next: Deploy,
  first: Visit,
  second: Visit,
): Array<string> => {
  const failures: Array<string> = []
  if (old.map === next.map) failures.push(`both deploys have the map ${old.map}: nothing to swap`)
  if (!second.loaded.includes(next.map))
    failures.push(`the visit did not load the new map ${next.map}`)
  if (second.loaded.includes(old.map)) failures.push(`the visit loaded the old map ${old.map}`)
  if (!second.cached.includes(next.map)) failures.push(`the cache lacks the new map ${next.map}`)
  for (const file of second.cached)
    if (!next.files.has(file))
      failures.push(`the cache still holds ${file}, which the new deploy lacks`)
  for (const file of first.cached)
    if (next.files.has(file) && !second.cached.includes(file))
      failures.push(`the cache dropped ${file}, which the new deploy still has`)
  return failures
}

/** The hashed files of the build in `root` (everything under `assets/`), and its map. */
export const readDeploy = (root: string): Deploy => {
  const files = readdirSync(join(root, "assets")).map((name) => `assets/${name}`)
  const map = files.find((file) => /^assets\/monzone-[^/]+\.bin$/.test(file))
  if (map === undefined) throw new Error(`${root}/assets holds no monzone-<hash>.bin`)
  return { map, files: new Set(files) }
}

const TYPES: Readonly<Record<string, string>> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".png": "image/png",
  ".bin": "application/octet-stream",
}

/** A static server over the folder `root()` names, read at each request: swapping it is a deploy. */
const serve = async (root: () => string) => {
  const server = createServer((req, res) => {
    const path = decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname)
    const file = resolve(join(root(), path === "/" ? "index.html" : path))
    if (!file.startsWith(resolve(root()) + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end()
      return
    }
    res.writeHead(200, { "content-type": TYPES[extname(file)] ?? "application/octet-stream" })
    createReadStream(file).pipe(res)
  })
  server.listen(0, "localhost")
  await once(server, "listening")
  return { port: (server.address() as AddressInfo).port, stop: () => server.close() }
}

/** The paths from the origin's root of what the page loaded and what the cache holds now. */
const visitScript = `(async () => {
  const cache = await caches.open(${JSON.stringify(CACHE)})
  const path = (url) => new URL(url).pathname.replace(/^\\//, "")
  return {
    loaded: performance.getEntriesByType("resource").map((e) => path(e.name)).filter((p) => p.startsWith("assets/")),
    cached: (await cache.keys()).map((r) => path(r.url)),
  }
})()`

/** The loaded and cached files once the worker holds what the page loaded and, after a swap, `settled` says its cache has only the deploy's files. */
const visit = async (
  tab: Awaited<ReturnType<typeof openTab>>,
  url: string,
  settled: (visit: Visit) => boolean,
): Promise<Visit> => {
  await navigate(tab, url)
  await evaluate(tab, KEPT_SCRIPT, 90_000)
  for (let k = 0; k < 80; k++) {
    const now = await evaluate<Visit>(tab, visitScript)
    if (settled(now) || k === 79) return now
    await sleep(250)
  }
  throw new Error("unreachable")
}

if (import.meta.main) {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { port: { type: "string" } },
  })
  const [oldDist, newDist] = positionals
  if (oldDist === undefined || newDist === undefined || positionals.length !== 2) {
    console.error("usage: node src/tools/cache-deploy.ts <old-dist> <new-dist> [--port N]")
    process.exit(2)
  }
  const old = readDeploy(oldDist),
    next = readDeploy(newDist)
  let served = oldDist
  const server = await serve(() => served)
  const url = `http://localhost:${server.port}/`
  const tab = await openTab(Number(values.port ?? 9333))
  try {
    await tab.send("Network.enable")
    await tab.send("Network.setCacheDisabled", { cacheDisabled: true })
    await forgetOrigin(tab, url)
    await prepare(tab)
    const first = await visit(tab, url, () => true)
    console.error(`old deploy: ${first.loaded.length} files loaded, ${first.cached.length} cached`)
    served = newDist
    const second = await visit(tab, url, (now) => now.cached.every((file) => next.files.has(file)))
    console.error(
      `new deploy: ${second.loaded.length} files loaded, ${second.cached.length} cached`,
    )
    const failures = deployFailures(old, next, first, second)
    console.log(
      JSON.stringify({
        oldMap: old.map,
        newMap: next.map,
        firstCached: first.cached.length,
        secondCached: second.cached.length,
        kept: first.cached.filter((file) => second.cached.includes(file)).length,
        evicted: first.cached.filter((file) => !second.cached.includes(file)).length,
        failures,
      }),
    )
    if (failures.length > 0) process.exitCode = 1
  } finally {
    await tab.close()
    server.stop()
  }
}
