/**
 * Start-up work in slices: the browser host's long steps (decoding the map, planning the streamed
 * world, building the first view) run as generators or loops that pause between small pieces, so
 * that no task holds the page for long (a task over 50 ms is a long one, the start-up budget is
 * 200 ms on the phone profile: docs/architecture.md, "Start-up budgets"). A pause is a macrotask
 * boundary, where the browser delivers input and paints; the sim and the render read none of this.
 *
 * @module slices
 */

/** How long (ms) a piece of start-up work may run before it pauses: well inside the 200 ms the phone profile allows a task. */
export const SLICE_MS = 50

/**
 * Resolves in a later task, after whatever the browser has queued (input, a paint due). A message
 * rather than a timer: a timer in a background tab waits about a second, and start-up has many
 * pauses.
 */
export const yielded = (): Promise<void> =>
  new Promise((done) => {
    const channel = new MessageChannel()
    channel.port1.onmessage = () => {
      channel.port1.close()
      done()
    }
    channel.port2.postMessage(undefined)
  })

/** A clock for slices of work: `due` says whether `SLICE_MS` have passed since it started or was last `reset`. */
export const slicer = (slice = SLICE_MS) => {
  let since = performance.now()
  return {
    /** Whether the slice's time is up. */
    due: (): boolean => performance.now() - since >= slice,
    /** Starts the next slice (after a pause). */
    reset: (): void => {
      since = performance.now()
    },
  }
}

/**
 * Runs `steps` to its end, pausing (`yielded`) between two steps whenever `SLICE_MS` have passed
 * since the last pause, and gives what it returns. One step can be as long as it is; a step that
 * would hold the page past the slice's time yields in the middle of its own work instead.
 */
export const drive = async <T>(steps: Generator<unknown, T>): Promise<T> => {
  const clock = slicer()
  for (;;) {
    const next = steps.next()
    if (next.done === true) return next.value
    if (clock.due()) {
      await yielded()
      clock.reset()
    }
  }
}
