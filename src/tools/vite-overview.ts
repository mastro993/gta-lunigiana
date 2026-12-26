/**
 * The Vite plugin that makes each map's small overview (`src/tools/overview-small.ts`) from the
 * overview beside its tiles. The page names it as a file next to the overview,
 * `new URL("…/overview-small.png", import.meta.url)`, which is on no disk: a production build emits
 * it as a hashed asset, so the service worker lists it with the others (`vite-sw.ts`), and the dev
 * server makes it when it is asked for. So a change to it rebuilds no map. A build in a checkout with
 * no maps still works, as it did: it warns, and leaves the URL as Vite leaves the maps'.
 *
 * @module tools/vite-overview
 */
import { existsSync, readFileSync } from "node:fs"
import { basename, dirname, join, resolve } from "node:path"

import type { Plugin } from "vite"

import { smallOverview } from "./overview-small.ts"

const NAME = "overview-small.png"
/** A small overview's URL as the source writes it, its path the one group. */
const URLS = /\bnew URL\(\s*"([^"]+\/overview-small\.png)",\s*import\.meta\.url,?\s*\)/g

/** The overview the small one that would lie at `file` is made from: the one beside it. */
const overviewOf = (file: string): string => join(dirname(file), "overview.png")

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
      if (code.replaceAll(URLS, "").includes(`/${NAME}"`))
        throw new Error(`${id} names ${NAME} otherwise than new URL("…/${NAME}", import.meta.url)`)
      const built = code.replaceAll(URLS, (url, path: string) => {
        const overview = overviewOf(resolve(dirname(id), path))
        if (!existsSync(overview)) {
          this.warn(`${overview} is missing (pnpm maps builds it): the page has no small overview`)
          return url
        }
        const source = smallOverview(readFileSync(overview)),
          file = this.emitFile({ type: "asset", name: NAME, source })
        // Vite gives the file's path from the site's root, which is no URL without a base.
        return `new URL(import.meta.ROLLUP_FILE_URL_${file}, import.meta.url)`
      })
      return { code: built, map: null }
    },
    configureServer: ({ config, middlewares }) => {
      middlewares.use((request, response, next) => {
        const { pathname } = new URL(request.url ?? "/", "http://localhost")
        if (basename(pathname) !== NAME) return next()
        response.setHeader("content-type", "image/png")
        response.end(smallOverview(readFileSync(overviewOf(join(config.root, pathname)))))
      })
    },
  }
}
