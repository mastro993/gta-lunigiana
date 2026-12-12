import { defineConfig } from "vite"

import { serviceWorker } from "./src/tools/vite-sw.ts"

export default defineConfig({ plugins: [serviceWorker()] })
