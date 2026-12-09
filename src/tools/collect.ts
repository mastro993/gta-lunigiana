// A full garbage collection on demand, for the map build's phase seams (docs/standards/map.md,
// "build memory"): V8 would collect what a finished phase left only as the heap grows, and with
// `--heap-growing-percent=20` that is late, while the resident set already stands at the phase's
// peak. Exposed at run time, so `node src/tools/build-map.ts` needs no extra flag.
import { setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"

setFlagsFromString("--expose-gc")
const gc = runInNewContext("gc") as () => void

/** Collects the garbage a finished phase left: its typed arrays go with it, which `heapUsed` alone does not show. */
export const collect = (): void => gc()
