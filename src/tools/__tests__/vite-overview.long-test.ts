import assert from "node:assert/strict"
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { build } from "vite"

import type { SMALL_OVERVIEWS } from "../../hud/overview-bitmap.ts"
import { pngData } from "../png.ts"

const ROOT = resolve(import.meta.dirname, "../../..")

test("a production build holds each map's small overview under a hashed name, which its script asks for and the service worker names", async () => {
  // The module that names them alone, built with the project's own config: the whole game adds nothing to it.
  const outDir = mkdtempSync(join(tmpdir(), "gta-overview-"))
  try {
    await build({
      root: ROOT,
      logLevel: "error",
      build: {
        outDir,
        emptyOutDir: true,
        rolldownOptions: {
          input: resolve(ROOT, "src/hud/overview-bitmap.ts"),
          preserveEntrySignatures: "strict",
        },
      },
    })
    const files = readdirSync(join(outDir, "assets")),
      small = files.filter((name) => /^overview-small-[\w-]{8}\.png$/.test(name))
    assert.equal(small.length, 2, files.join())
    const worker = readFileSync(join(outDir, "sw.js"), "utf8"),
      scripts = files
        .filter((name) => name.endsWith(".js"))
        .map((name) => readFileSync(join(outDir, "assets", name), "utf8"))
        .join("\n")
    for (const name of small) {
      const { width, height } = pngData(readFileSync(join(outDir, "assets", name)))
      assert.equal(Math.max(width, height), 2048, name)
      assert.ok(scripts.includes(name), `the script names ${name}`)
      assert.ok(worker.includes(`assets/${name}`), `the worker lists ${name}`)
    }
    assert.doesNotMatch(scripts, /overview-small\.png|ROLLUP_FILE_URL/, "none left unresolved")
    // Regression: the build wrote `new URL("/assets/…")` with no base, which throws, so the game did not start.
    const script = files.find((name) => /^overview-bitmap-.*\.js$/.test(name))!,
      entry = pathToFileURL(join(outDir, "assets", script)),
      page = (await import(entry.href)) as { readonly SMALL_OVERVIEWS: typeof SMALL_OVERVIEWS }
    // From the site's root, wherever the script is: a file URL's root keeps Windows's drive.
    assert.deepEqual(
      Object.values(page.SMALL_OVERVIEWS)
        .map((url) => url.href)
        .sort(),
      small.map((name) => new URL(`/assets/${name}`, entry).href).sort(),
    )
  } finally {
    rmSync(outDir, { recursive: true, force: true })
  }
})
