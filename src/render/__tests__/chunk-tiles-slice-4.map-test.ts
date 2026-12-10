import { spotSlice } from "./chunk-tile-spots.ts"

// Map check (pnpm test:map): slice 4 of the spots a chunk's build reads past its square at (chunk-tile-spots.ts).
spotSlice(import.meta.url)
