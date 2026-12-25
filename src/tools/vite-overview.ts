/**
 * The Vite plugin that makes each map's small overview (`src/tools/overview-small.ts`) from the
 * overview beside its tiles. The page names it as a file next to the overview,
 * `new URL("…/overview-small.png", import.meta.url)`, which is on no disk: a production build emits
 * it as a hashed asset, so the service worker lists it with the others (`vite-sw.ts`), and the dev
 * server makes it when it is asked for. So a change to it rebuilds no map.
 *
 * @module tools/vite-overview
 */
import { readFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"

import type { Plugin } from "vite"

import { smallOverview } from "./overview-small.ts"

const NAME = "overview-small.png"
/** A small overview's URL as the source writes it, its path the one group. */
const URLS = /\bnew URL\(\s*"([^"]+\/overview-small\.png)",\s*import\.meta\.url,?\s*\)/g

/** Makes the small overview that would lie at `file`, from the overview beside it. */
const make = (file: string): Buffer =>
  smallOverview(readFileSync(join(dirname(file), "overview.png")))

/** Emits the small overviews the page names in a build, and serves them in dev. */
export const smallOverviews = (): Plugin => {
  let build = false
  return {
    name: "gta-small-overview",
    // Before Vite's own look at the asset URLs, which would leave these alone: no such file.
    enforce: "pre",
    configResolved: (config) => {
      build = config.command === "build"
    },
    transform(code, id) {
      if (!build || !code.includes(NAME)) return undefined
      const built = code.replaceAll(URLS, (_, path: string) => {
        const source = make(resolve(dirname(id), path))
        return `new URL(import.meta.ROLLUP_FILE_URL_${this.emitFile({ type: "asset", name: NAME, source })})`
      })
      if (built.includes(`/${NAME}"`))
        throw new Error(`${id} names ${NAME} otherwise than new URL("…/${NAME}", import.meta.url)`)
      return { code: built, map: null }
    },
    configureServer: ({ config, middlewares }) => {
      middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url ?? "/", "http://localhost")
        if (basename(pathname) !== NAME) return next()
        response.setHeader("content-type", "image/png")
        response.end(make(join(config.root, pathname)))
      })
    },
  }
}
