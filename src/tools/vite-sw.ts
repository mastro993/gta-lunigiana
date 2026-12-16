/**
 * The Vite plugin that builds the service worker: after a production build it bundles
 * `src/cache/sw.ts` into `sw.js` at the root of the output, beside `index.html` (a worker controls
 * only the folder it sits in, so under a sub-path base it must not go in `assets/`), with the
 * build's hashed files listed inside it, each beside the SHA-256 of the bytes the build wrote, which
 * the worker checks before it stores or serves the file (`src/cache/assets.ts`). A new deploy that
 * changes any file changes `sw.js`, which is how the browser finds the new worker. The dev server
 * has no worker.
 *
 * @module tools/vite-sw
 */
import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join, resolve } from "node:path"

import { build, type Plugin } from "vite"

/** The files a build wrote under `assets/`, as paths from the output root (`bundle`'s keys). */
export const assetFiles = (names: ReadonlyArray<string>): Array<string> =>
  names.filter((name) => name.startsWith("assets/")).sort()

/** The SHA-256, in base64, of each of `names` as the build wrote it under `outDir`: what the worker holds the file to. */
export const digests = (outDir: string, names: ReadonlyArray<string>): Record<string, string> =>
  Object.fromEntries(
    names.map((name) => [
      name,
      createHash("sha256")
        .update(readFileSync(join(outDir, name)))
        .digest("base64"),
    ]),
  )

/** Builds `sw.js` into the output folder after each production build. */
export const serviceWorker = (): Plugin => {
  let root = ""
  let outDir = ""
  let files: Array<string> = []
  return {
    name: "gta-service-worker",
    apply: "build",
    configResolved: (config) => {
      root = config.root
      outDir = resolve(config.root, config.build.outDir)
    },
    generateBundle: (_, bundle) => {
      files = assetFiles(Object.keys(bundle))
    },
    closeBundle: async () => {
      await build({
        root,
        configFile: false,
        logLevel: "warn",
        define: { BUILT_FILES: JSON.stringify(digests(outDir, files)) },
        build: {
          outDir,
          emptyOutDir: false,
          copyPublicDir: false,
          lib: {
            entry: resolve(root, "src/cache/sw.ts"),
            formats: ["iife"],
            name: "sw",
            fileName: () => "sw.js",
          },
        },
      })
    },
  }
}
