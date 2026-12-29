// The tables the game would otherwise work out at load from the dense layers, which it now has
// only near the player: each reads the terrain or the walls map-wide. Every one is computed by the
// game's own code (the owner module's `bake…`), so the bake and the game agree. Each bake's run is a
// module of its own in `bakes/`, named as its landings in `BAKES` (bake-landings.ts), so a change to
// the game's code reruns only the bakes whose program it changes (bake-pool.ts keys each by its own
// module). They run on the map the process has loaded, in worker processes (bake-worker.ts): the
// build's provisional map, or the shipped one, which src/tools/__tests__/bake.map-test.ts bakes
// again to check the baked tables are current.
import type { Bakes } from "./bake-landings.ts"
import type { BakeRun } from "./bakes/run.ts"

/** Each bake's module, loaded when it is first run: it decodes `MAP`. */
export const RUNS: { readonly [K in keyof Bakes]: () => Promise<BakeRun<K, unknown>> } = {
  lanes: async () => (await import("./bakes/lanes.ts")).lanes as BakeRun<"lanes", unknown>,
  parked: async () => (await import("./bakes/parked.ts")).parked as BakeRun<"parked", unknown>,
  floors: async () => (await import("./bakes/floors.ts")).floors as BakeRun<"floors", unknown>,
  bells: async () => (await import("./bakes/bells.ts")).bells as BakeRun<"bells", unknown>,
  farms: async () => (await import("./bakes/farms.ts")).farms as BakeRun<"farms", unknown>,
  lamps: async () => (await import("./bakes/lamps.ts")).lamps as BakeRun<"lamps", unknown>,
  mouths: async () => (await import("./bakes/mouths.ts")).mouths as BakeRun<"mouths", unknown>,
}
