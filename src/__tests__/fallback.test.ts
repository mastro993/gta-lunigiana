import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"
import { runInNewContext } from "node:vm"

import { CACHE } from "../cache/assets.ts"

/** index.html's inline fallback: the script that reports a start boot.ts never got to report. */
const FALLBACK = (() => {
  const html = readFileSync(new URL("../../index.html", import.meta.url), "utf8")
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]!)
  const found = scripts.find((s) => s.includes("did not load"))
  if (found === undefined) throw new Error("index.html lacks its fallback script")
  return found
})()

class Script {
  readonly src = "assets/index.js"
}
class Failure {
  readonly error: unknown
  constructor(error: unknown) {
    this.error = error
  }
}

/** Runs the fallback against a fake page, its card ready or not, and returns a way to fire `error` events and what they did. */
const page = (ready: boolean) => {
  let listener: ((event: object) => void) | undefined
  const dropped: Array<string> = []
  const node = (hidden: boolean) => ({ hidden, textContent: "", onclick: undefined as unknown })
  const nodes: Record<string, ReturnType<typeof node>> = {
    "title-error": node(true),
    "title-retry": node(true),
    "title-go": node(!ready),
  }
  runInNewContext(FALLBACK, {
    addEventListener: (_: string, l: (event: object) => void) => (listener = l),
    document: { getElementById: (id: string) => nodes[id] },
    HTMLScriptElement: Script,
    ErrorEvent: Failure,
    SyntaxError,
    caches: { delete: (name: string) => (dropped.push(name), Promise.resolve(true)) },
    location: { reload: () => undefined },
  })
  return { fire: (event: object) => listener!(event), nodes, dropped }
}

test("a script that did not load shows the error and Retry, and drops the stored files", async () => {
  const { fire, nodes, dropped } = page(false)
  fire({ target: new Script() })
  await Promise.resolve()
  assert.equal(
    nodes["title-error"]!.textContent,
    "Failed to start: the game's scripts did not load",
  )
  assert.equal(nodes["title-retry"]!.hidden, false)
  assert.deepEqual(dropped, [CACHE])
})

test("a script whose stored bytes do not parse, before the game is ready, fails the start the same way", async () => {
  const { fire, nodes, dropped } = page(false)
  fire(new Failure(new SyntaxError("Unexpected end of input")))
  await Promise.resolve()
  assert.equal(nodes["title-retry"]!.hidden, false)
  assert.deepEqual(dropped, [CACHE])
})

test("once the game is ready, or for any other error, the fallback stays out of the way", () => {
  const ready = page(true)
  ready.fire(new Failure(new SyntaxError("JSON")))
  assert.equal(ready.nodes["title-retry"]!.hidden, true)
  const other = page(false)
  other.fire(new Failure(new TypeError("x is undefined")))
  other.fire({ target: {} })
  assert.equal(other.nodes["title-retry"]!.hidden, true)
  assert.deepEqual([...ready.dropped, ...other.dropped], [])
})
