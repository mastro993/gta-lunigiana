import { defineConfig } from "vite"

import { smallOverviews } from "./src/tools/vite-overview.ts"
import { serviceWorker } from "./src/tools/vite-sw.ts"

export default defineConfig({
  plugins: [smallOverviews(), serviceWorker()],
  server: {
    watch: {
      // What the page is not made of. The dev server reads a watched folder again each time a file in
      // it changes, so a headless browser's profile under .research kept it on a whole core with
      // nobody editing. It does watch .research/base, the tree `pnpm playtest frames` serves.
      ignored: ["**/data/raw/**", "**/test-maps/**", /\/\.research\/(?!base(?:\/|$))/],
    },
  },
})
