import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { assetFiles, digests, serviceWorker } from "../vite-sw.ts"

test("assetFiles: the hashed files under assets/, sorted; the page and the worker are not listed", () => {
  assert.deepEqual(assetFiles(["index.html", "assets/b-2.js", "sw.js", "assets/a-1.bin"]), [
    "assets/a-1.bin",
    "assets/b-2.js",
  ])
})

const sha = (bytes: string | Uint8Array) => createHash("sha256").update(bytes).digest("base64")

test("digests: each file's SHA-256 in base64, of the bytes on disk", () => {
  const outDir = mkdtempSync(join(tmpdir(), "gta-sw-"))
  try {
    mkdirSync(join(outDir, "assets"))
    const gz = Uint8Array.from([0x1f, 0x8b, 0x08, 0xff, 0x00])
    writeFileSync(join(outDir, "assets/a-1.bin"), gz)
    writeFileSync(join(outDir, "assets/b-2.js"), "export const é = 1\n")
    assert.deepEqual(digests(outDir, ["assets/a-1.bin", "assets/b-2.js"]), {
      "assets/a-1.bin": sha(gz),
      "assets/b-2.js": sha("export const é = 1\n"),
    })
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})

test("the plugin writes sw.js beside the page: one classic script holding the build's files and their digests", async () => {
  const outDir = mkdtempSync(join(tmpdir(), "gta-sw-"))
  try {
    mkdirSync(join(outDir, "assets"))
    writeFileSync(join(outDir, "assets/monzone-AAAA.bin"), "map bytes")
    writeFileSync(join(outDir, "assets/x-1.js"), "export {}\n")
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
    // The minified script quotes its strings as it likes: each name, then its digest, in any quotes.
    const quoted = (text: string) =>
      `["'\`]${text.replaceAll(/[.*+?^${}()|[\]\\/]/g, "\\$&")}["'\`]`
    for (const [name, bytes] of [
      ["assets/monzone-AAAA.bin", "map bytes"],
      ["assets/x-1.js", "export {}\n"],
    ] as const)
      assert.match(worker, new RegExp(`${quoted(name)}:${quoted(sha(bytes))}`), name)
    assert.doesNotMatch(worker, /index\.html/)
    assert.doesNotMatch(worker, /^\s*(import|export)\b/m)
    assert.doesNotMatch(worker, /BUILT_FILES/)
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})
