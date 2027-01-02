/**
 * Long work in steps: a generator that pauses at each `yield`, so a host can spread it over several
 * frames, or run whole (`atOnce`); and a lookup's memo of what it builds from a tile or a place that
 * way (`derivedInSteps`), as `derived` (./tiles.ts) keeps what is quick to build. A lookup that asks
 * before every step has run takes the whole value at once: the steps move the work, never an answer.
 *
 * @module map/stepped
 */

/** Runs `steps` to its end without a pause, and gives what it returns. */
export const atOnce = <T>(steps: Generator<unknown, T>): T => {
  for (;;) {
    const next = steps.next()
    if (next.done === true) return next.value
  }
}

/** What `derivedInSteps` keeps of each key. */
export interface Stepped<K extends object, T> {
  /** `key`'s value, the steps not run yet run now. */
  readonly of: (key: K) => T
  /** `key`'s value if every step of it has run. */
  readonly made: (key: K) => T | undefined
  /** Runs `key`'s steps, pausing after each, until its value is made, here or by a lookup meanwhile. */
  readonly steps: (key: K) => Generator<void, void>
}

/** A memo of `make`'s value for each key, whose work pauses at each `yield`; each is made once and kept while its key is in memory. */
export const derivedInSteps = <K extends object, T>(
  make: (key: K) => Generator<void, T>,
): Stepped<K, T> => {
  const values = new WeakMap<K, { readonly value: T }>(),
    making = new WeakMap<K, Generator<void, T>>()
  /** Runs one step of `key`'s. One that throws leaves nothing behind: the next lookup starts again, and throws as it did. */
  const step = (key: K): void => {
    const steps = making.get(key) ?? make(key)
    making.delete(key)
    const next = steps.next()
    if (next.done === true) values.set(key, next)
    else making.set(key, steps)
  }
  return {
    of: (key) => {
      for (;;) {
        const made = values.get(key)
        if (made !== undefined) return made.value
        step(key)
      }
    },
    made: (key) => values.get(key)?.value,
    *steps(key) {
      while (!values.has(key)) {
        step(key)
        yield
      }
    },
  }
}
