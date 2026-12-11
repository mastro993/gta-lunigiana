import assert from "node:assert/strict"
import { mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { assetFiles, serviceWorker } from "../vite-sw.ts"

test("assetFiles: the hashed files under assets/, sorted; the page and the worker are not listed", () => {
  assert.deepEqual(assetFiles(["index.html", "assets/b-2.js", "sw.js", "assets/a-1.bin"]), [
    "assets/a-1.bin",
    "assets/b-2.js",
  ])
})

test("the plugin writes sw.js beside the page: one classic script holding the build's files", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "gta-sw-"))
  try {
    // The hooks a build calls, in its order, with the parts of their arguments the plugin reads.
    const hooks = serviceWorker() as unknown as {
      configResolved: (config: unknown) => void
      generateBundle: (options: unknown, bundle: Record<string, unknown>) => void
      closeBundle: () => Promise<void>
    }
    hooks.configResolved({ root: process.cwd(), build: { outDir } })
    hooks.generateBundle(
      {},
      { "index.html": {}, "assets/monzone-AAAA.bin": {}, "assets/x-1.js": {} },
    )
    await hooks.closeBundle()
    const worker = readFileSync(join(outDir, "sw.js"), "utf8")
    assert.match(worker, /assets\/monzone-AAAA\.bin/)
    assert.doesNotMatch(worker, /index\.html/)
    assert.doesNotMatch(worker, /^\s*(import|export)\b/m)
    assert.doesNotMatch(worker, /BUILT_FILES/)
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})
