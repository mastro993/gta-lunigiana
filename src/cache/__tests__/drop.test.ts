import assert from "node:assert/strict"
import { mock, test, type TestContext } from "node:test"
import { gzipSync } from "node:zlib"

import { fetchFile, gunzipped } from "../../stream.ts"
import { CACHE } from "../assets.ts"
import { dropAssets, started } from "../drop.ts"

/** A browser's `localStorage`, empty. */
const browser = () => {
  const held = new Map<string, string>()
  const marks = {
    getItem: (key: string) => held.get(key) ?? null,
    setItem: (key: string, value: string) => void held.set(key, value),
    removeItem: (key: string) => void held.delete(key),
  }
  return () => marks
}

/** The names of the caches `dropAssets` deletes after a start that failed with `error`, in a browser whose last start succeeded unless given another. */
const droppedAfter = async (error: unknown, marks = browser()): Promise<Array<string>> => {
  const deleted: Array<string> = []
  await dropAssets(
    error,
    {
      delete: (name) => {
        deleted.push(name)
        return Promise.resolve(true)
      },
    },
    marks,
  )
  return deleted
}

/** What a start's download of a map file fails with when `fetch` answers `answer`. */
const failure = async (t: TestContext, answer: () => Promise<Response>): Promise<unknown> => {
  const answered = t.mock.method(globalThis, "fetch", answer)
  try {
    await gunzipped(await fetchFile(new URL("https://tiles.test/0_0.bin")), () => undefined)
  } catch (error) {
    return error
  } finally {
    answered.mock.restore()
  }
  throw new Error("the download did not fail")
}

const file = gzipSync(new TextEncoder().encode('{"version":3}\n'.repeat(500)))
/** A body that breaks off after `bytes`, as a connection lost on the way does. */
const broken = (bytes: Uint8Array<ArrayBuffer>) =>
  new ReadableStream({
    start: (body) => body.enqueue(bytes),
    pull: (body) => body.error(new TypeError("network error")),
  })

// Issue #181: a stored file the worker keeps serving (its headers wrong, which the digest check does not see) failed every visit
// and Retry: a failure whose cause is not surely the connection must go on dropping the cache.
test("a failed start drops the worker's cache, so the next load reads the network, whatever the failure's cause but the connection's", async (t) => {
  const answers: Record<string, () => Promise<Response>> = {
    "a file the deploy replaced": () => Promise.resolve(new Response(null, { status: 404 })),
    "a server error": () => Promise.resolve(new Response("x", { status: 500 })),
    "a copy cut short": () => Promise.resolve(new Response(file.subarray(0, file.length >> 1))),
    "a garbled copy": () =>
      Promise.resolve(new Response(file.map((byte, i) => (i > 20 ? ~byte : byte)))),
    "a captive portal's page": () => Promise.resolve(new Response("<!doctype html><p>Log in")),
  }
  for (const [name, answer] of Object.entries(answers))
    assert.deepEqual(await droppedAfter(await failure(t, answer)), [CACHE], name)
  // What a browser says of an import does not tell a lost connection from a script stored wrong.
  for (const error of [
    new TypeError("Failed to fetch dynamically imported module: https://tiles.test/main.js"),
    new TypeError("error loading dynamically imported module: https://tiles.test/main.js"),
    new TypeError("Importing a module script failed."),
    new TypeError("Failed to fetch"),
    new SyntaxError("Unexpected end of input"),
    new Error("map tile 0_0 is from another build"),
    undefined,
  ])
    assert.deepEqual(await droppedAfter(error), [CACHE], String(error))
})

// A dropped connection cleared every stored file, and the retry downloaded 4.9 MB for the one 0.5 MB tile that was missing.
test("a start whose map download lost its connection keeps the stored files", async (t) => {
  const refused = await failure(t, () => Promise.reject(new TypeError("Failed to fetch")))
  assert.deepEqual(await droppedAfter(refused), [], "never answered")
  const lost = await failure(t, () => Promise.resolve(new Response(broken(file.subarray(0, 40)))))
  assert.deepEqual(await droppedAfter(lost), [], "broken off half way")
})

// Were some cause ever taken for the connection's by mistake, a start that keeps failing must not keep its files for good.
test("only the first lost connection in a row keeps the files; a start that succeeds counts afresh", async (t) => {
  const lost = await failure(t, () => Promise.reject(new TypeError("Failed to fetch")))
  const marks = browser()
  assert.deepEqual(await droppedAfter(lost, marks), [], "the first")
  assert.deepEqual(await droppedAfter(lost, marks), [CACHE], "the second")
  assert.deepEqual(await droppedAfter(lost, marks), [CACHE], "the third")
  started(marks)
  assert.deepEqual(await droppedAfter(lost, marks), [], "the first after a good start")
  started(marks)
  assert.deepEqual(await droppedAfter(new Error("no WebGL"), marks), [CACHE])
  assert.deepEqual(await droppedAfter(lost, marks), [CACHE], "after another failure")
})

test("where the browser blocks its storage, each failure drops the files", async (t) => {
  const lost = await failure(t, () => Promise.reject(new TypeError("Failed to fetch")))
  const refuse = () => {
    throw new DOMException("denied", "SecurityError")
  }
  const full = { getItem: () => null, setItem: refuse, removeItem: refuse }
  for (const marks of [refuse, () => full]) {
    assert.deepEqual(await droppedAfter(lost, marks), [CACHE])
    started(marks)
  }
})

test("dropAssets goes on where the storage is missing, blocked or refuses", async (t) => {
  const warn = mock.method(console, "warn", () => undefined)
  t.after(() => warn.mock.restore())
  await dropAssets(new Error("x"), undefined)
  await dropAssets(new Error("x"), {
    delete: () => Promise.reject(new DOMException("denied", "SecurityError")),
  })
  await dropAssets(new Error("x"), {
    delete: () => {
      throw new DOMException("denied", "SecurityError")
    },
  })
  assert.equal(warn.mock.callCount(), 2, "a refusal is logged, a missing storage is not")
})
