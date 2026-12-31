/**
 * Sources and ears passing a tunnel's mouth. The ways a sound may take change there (ways.ts), and
 * so do the keys their obstacles are kept under (occluder.ts), each with a measure of its own age:
 * the way before may still be easing toward what stands in it, the one after is new or was last
 * measured on the way in. So a source heard in the frame before runs on from what it was heard to
 * lose there, and over the occluder's `EASE` to what its way takes now. Nothing is measured for it,
 * and a source not heard in the frame before is heard as it is at once.
 *
 * @module audio/director/passing
 */
import type { Between } from "./hearing.ts"
import { EASE } from "./occluder.ts"

/** What a way takes past its straight distance's spreading: the loss, dB, and the lowpass, Hz. */
type Takes = Between

/** A source as last heard. */
interface Heard {
  /** The bores the ears and the source lay in. */
  readonly bores: string
  /** What it was heard to lose. */
  readonly takes: Takes
  /** What was carried over the mouth it passed last: dB more than its way took, and the lowpass over its way's, at `since`. */
  readonly carried: { readonly loss: number; readonly cutoff: number; readonly since: number }
}

const NOTHING = { loss: 0, cutoff: 1, since: -Infinity } as const

/** What each source was heard to lose in this frame and the last. */
export const makePassing = () => {
  let last = new Map<string, Heard>(),
    heard = new Map<string, Heard>()
  return {
    /** What source `key`, in and heard from `bores`, is heard to lose at `now`, its way taking `takes`. */
    ease: (key: string, bores: string, takes: Takes, now: number): Takes => {
      const was = last.get(key)
      const carried =
        was === undefined
          ? NOTHING
          : was.bores === bores
            ? was.carried
            : {
                loss: was.takes.loss - takes.loss,
                cutoff: was.takes.cutoff / takes.cutoff,
                since: now,
              }
      const left = Math.max(0, 1 - (now - carried.since) / EASE)
      const eased =
        left === 0
          ? takes
          : {
              loss: takes.loss + carried.loss * left,
              cutoff: takes.cutoff * carried.cutoff ** left,
            }
      heard.set(key, { bores, takes: eased, carried })
      return eased
    },
    /** Once a frame, after its last source. */
    next: (): void => {
      last = heard
      heard = new Map()
    },
  }
}

/** What `makePassing` keeps. */
export type Passing = ReturnType<typeof makePassing>
