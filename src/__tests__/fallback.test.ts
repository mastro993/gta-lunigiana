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

/** Runs the fallback against a fake page and returns a way to fire `error` events and what they did. */
const page = () => {
  let listener: ((event: object) => void) | undefined
  const dropped: Array<string> = []
  const node = (hidden: boolean) => ({ hidden, textContent: "", onclick: undefined as unknown })
  const nodes: Record<string, ReturnType<typeof node>> = {
    "title-error": node(true),
    "title-retry": node(true),
  }
  runInNewContext(FALLBACK, {
    addEventListener: (_: string, l: (event: object) => void) => (listener = l),
    document: { getElementById: (id: string) => nodes[id] },
    HTMLScriptElement: Script,
    caches: { delete: (name: string) => (dropped.push(name), Promise.resolve(true)) },
    location: { reload: () => undefined },
  })
  return { fire: (event: object) => listener!(event), nodes, dropped }
}

test("a script that did not load shows the error and Retry, and drops the stored files", async () => {
  const { fire, nodes, dropped } = page()
  fire({ target: new Script() })
  await Promise.resolve()
  assert.equal(
    nodes["title-error"]!.textContent,
    "Failed to start: the game's scripts did not load",
  )
  assert.equal(nodes["title-retry"]!.hidden, false)
  assert.deepEqual(dropped, [CACHE])
})

test("any other error leaves the card to boot.ts, which reports its own", () => {
  const { fire, nodes, dropped } = page()
  fire(new Failure(new SyntaxError("Unexpected end of input")))
  fire(new Failure(new TypeError("x is undefined")))
  fire({ target: {} })
  assert.equal(nodes["title-retry"]!.hidden, true)
  assert.deepEqual(dropped, [])
})
