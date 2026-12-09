// A full garbage collection on demand, for the map build's phase seams (docs/standards/map.md,
// "build memory"): V8 would collect what a finished phase left only as the heap grows, and with
// `--heap-growing-percent=20` that is late, while the resident set already stands at the phase's
// peak.
import { setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"

setFlagsFromString("--expose-gc")
const gc = runInNewContext("gc") as () => void

/** Collects the garbage a finished phase left. */
export const collect = (): void => gc()
