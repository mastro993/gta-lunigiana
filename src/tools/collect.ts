// A full garbage collection on demand, for the map build's phase seams (docs/standards/map.md,
// "build memory"): V8 would collect what a finished phase left only as the heap grows, and even with
// `--heap-growing-percent` that is late, while the resident set already stands at the phase's
// peak. It is V8's last-resort flavour of a full collection, which also hands the pages it frees
// back to the system: after an ordinary one a heap of 4 MB held 719 MB resident, after this one 71
// MB (a script that fills the heap with 680 MB of objects and drops them, Node 24.14.1).
import { setFlagsFromString } from "node:v8"
import { runInNewContext } from "node:vm"

setFlagsFromString("--expose-gc")
const gc = runInNewContext("gc") as (options: object) => void

/** Collects the garbage a finished phase left, and returns the heap's free pages to the system. */
export const collect = (): void => gc({ type: "major", execution: "sync", flavor: "last-resort" })

/**
 * Gives the memory under `array` back to the system at once: it is empty after this, as is any other
 * view of its buffer. For large arrays done with one after another, each of which would stand in
 * memory until V8's next full collection.
 */
export const release = (array: Uint8Array | Float64Array): void => {
  if (array.buffer instanceof ArrayBuffer) array.buffer.transfer(0)
}
