import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { importClosure } from "../tools/map-key.ts"

const ROOT = join(import.meta.dirname, "../..")

test("the modules the pages load in the browser import no Node built-in", () => {
  // Vite leaves a `node:` module out of the page, and the game fails to start when one is read: the
  // map tools the game shares (geometry.ts for `hash01`, and through it region.ts) must not import
  // `node:fs` and the like. The entries are index.html's and lab.html's scripts, and the tile worker's.
  const entries = ["src/boot.ts", "src/audio/lab.ts", "src/tile-worker.ts"]
  const files = [...new Set(entries.flatMap((e) => importClosure(e)))]
  assert.ok(files.includes("src/main.ts") && files.includes("src/tools/region.ts"))
  const node = files.filter((f) => readFileSync(join(ROOT, f), "utf8").includes(`from "node:`))
  assert.deepEqual(node, [])
})

test("the page starts the tile worker by a literal URL, which the build turns into a hashed file, and never before a tile streams in", () => {
  // Vite bundles a worker only where `new Worker(new URL("…", import.meta.url), …)` is written out (src/main.ts); any other way
  // of naming the script leaves the built page asking for a .ts file that is not there. boot.ts must not start it: start-up does not use it.
  const starts = (file: string) =>
    readFileSync(join(ROOT, file), "utf8").match(/new Worker\([^)]*\)/gu)
  assert.deepEqual(starts("src/main.ts"), [
    'new Worker(new URL("./tile-worker.ts", import.meta.url)',
  ])
  assert.equal(starts("src/boot.ts"), null)
})
