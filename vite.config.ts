import { defineConfig } from "vite"

import { smallOverviews } from "./src/tools/vite-overview.ts"
import { serviceWorker } from "./src/tools/vite-sw.ts"

export default defineConfig({ plugins: [smallOverviews(), serviceWorker()] })
