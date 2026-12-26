/**
 * The loops a voice plays, rendered in plain TypeScript once per context: ahead, in short tasks after
 * the first key press (the speaker calls `prepare`), or on the spot when a voice asks for one before
 * its turn.
 *
 * @module audio/synth/loops
 */
import { yielded } from "../../slices.ts"
import { bufferOf, type Steps } from "../buffers.ts"

/** `prepare` starts no step later than this into its task, ms, so it adds little to a frame. */
const SLICE = 2

/** A loop for each of `keys`, `render`ed at `rate` Hz (the context's rate if not given), each once per context. */
export const loopsOf = <K extends string>(
  keys: ReadonlyArray<K>,
  render: (key: K, sampleRate: number) => Steps,
  rate?: number,
) => {
  /** Each context's loops: the finished ones, and what is left to do of those begun. */
  const loops = new WeakMap<BaseAudioContext, Map<K, AudioBuffer | Steps>>()
  /** Goes on with `key`'s loop until it is done or `performance.now()` is `until`. */
  const run = (ctx: BaseAudioContext, key: K, until: number): AudioBuffer | undefined => {
    const made = loops.get(ctx) ?? new Map<K, AudioBuffer | Steps>()
    loops.set(ctx, made)
    const loop = made.get(key) ?? render(key, rate ?? ctx.sampleRate)
    if (!("next" in loop)) return loop
    // Kept only between steps: a render that throws is begun anew by whoever asks next.
    made.delete(key)
    let step = loop.next()
    while (step.done !== true && performance.now() < until) step = loop.next()
    const buffer = step.done === true ? bufferOf(ctx, step.value, rate) : undefined
    made.set(key, buffer ?? loop)
    return buffer
  }
  return {
    /** Makes every loop ahead, one after another, in tasks of `SLICE` ms. */
    prepare: async (ctx: BaseAudioContext): Promise<void> => {
      for (const key of keys) {
        do await yielded()
        while (run(ctx, key, performance.now() + SLICE) === undefined)
      }
    },
    /** `key`'s loop on `ctx`: finished now if `prepare` is not done with it. */
    get: (ctx: BaseAudioContext, key: K): AudioBuffer => run(ctx, key, Infinity)!,
  }
}
