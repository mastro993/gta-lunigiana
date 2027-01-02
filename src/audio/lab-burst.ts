/**
 * The audition page's held burst: one round once the speaker has its shots, then one every interval
 * while held. Rounds are never queued: none before the speaker is ready, none after the release,
 * and a stall drops what it missed.
 *
 * @module audio/lab-burst
 */
import type { Speaker } from "./types.ts"

/** A burst on the speaker's clock. */
export const makeBurst = (
  speaker: Pick<Speaker, "now"> & { readonly ready: () => Promise<unknown> },
) => {
  /** The trigger held: its round, which gives the time to the next one (s), and when that is due (none until the speaker is ready). */
  let held: { readonly fire: () => number; next?: number } | undefined
  return {
    held: () => held !== undefined,
    hold: (fire: () => number): void => {
      const trigger: NonNullable<typeof held> = { fire }
      held = trigger
      void speaker.ready().then(() => (trigger.next = speaker.now()))
    },
    release: (): void => {
      held = undefined
    },
    /** Fires the round that has come due; call every frame. */
    tick: (): void => {
      if (held?.next === undefined) return
      const now = speaker.now()
      if (now < held.next) return
      const late = now - held.next,
        interval = held.fire()
      // From the round that was due, so the rate holds over uneven frames; after a stall, from now.
      held.next = (late < interval ? held.next : now) + interval
    },
  }
}
