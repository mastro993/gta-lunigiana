/**
 * How a one-shot that reaches the ears is played: its direct sound under its kind's cap, then, if it
 * is loud and sharp enough to have them, its echoes off the rock faces in sight. The director's frames
 * and the audition page (lab.ts) play through here, so what is judged there is what the game plays.
 *
 * @module audio/director/one-shot
 */
import {
  airCutoff,
  airLoss,
  audibility,
  dbToGain,
  gainToDb,
  panOf,
  SPEED_OF_SOUND,
  spreading,
} from "../acoustics.ts"
import type { Echo } from "../places.ts"
import type { Continuous, OneShot, Placement, Speaker } from "../types.ts"
import type { Ears, Hearing } from "./hearing.ts"
import { ECHO_MIN_DB, echoes, levelOf, MOST_DB } from "./levels.ts"

/** What is round the ears as a one-shot is played. */
export interface Surroundings {
  readonly speaker: Pick<Speaker, "play">
  readonly ears: Ears
  /** How enclosed the ears are, 0 (open) … 1 (a narrow street, or a tunnel). */
  readonly street: number
  /** The masking floor at the ears, dB(A). */
  readonly ambient: number
  readonly echoes: ReadonlyArray<Echo>
}

/** Each capped kind's most over gain 1, dB. */
const MOST: Partial<Record<OneShot["kind"] | Continuous["kind"], number>> = MOST_DB

/**
 * `at` no louder than `kind`'s cap, over the `quiet` dB its voice plays under its nominal: a held voice that scales itself (a
 * curve's squeal) puts out its gain less that, so a gentle one keeps its level.
 */
export const capped = (
  kind: OneShot["kind"] | Continuous["kind"],
  at: Placement,
  quiet = 0,
): Placement => {
  const most = MOST[kind]
  return most === undefined ? at : { ...at, gain: Math.min(at.gain, dbToGain(most + quiet)) }
}

/** A placement Web Audio accepts: a non-finite one would mute its kind for the session. */
export const finite = (p: Placement): boolean =>
  Number.isFinite(p.gain + p.pan + p.cutoff + p.cents + p.wet)

/** Plays `sound`, heard as `at`, `after` s past its travel time; false when it is inaudible. */
export const playOneShot = (
  sound: OneShot,
  at: Hearing,
  after: number,
  { speaker, ears, street, ambient, echoes: faces }: Surroundings,
): boolean => {
  const delay = at.delay + after
  if (!at.audible || !finite(at.placement) || !Number.isFinite(delay)) return false
  // The direct sound only: its echoes, far under it, keep the way's own level.
  speaker.play(sound, capped(sound.kind, at.placement), delay)
  if (!echoes(sound)) return true
  for (const echo of faces) {
    // The echo's extra way past the direct sound, the air taking its 1 kHz share on the way out and back, never closer
    // than `ECHO_MIN_DB` under it; in a street the facades hide all but the open share of the faces. It comes back from
    // outside, through the cabin a sound of the own car skipped.
    const shell = at.shell?.loss ?? 0,
      way = echo.delay * SPEED_OF_SOUND
    const extra =
      Math.max(
        ECHO_MIN_DB,
        echo.loss + airLoss(ears.absorption, 1000) * way - spreading(at.r, levelOf(sound).rMin),
      ) -
      gainToDb(1 - street) +
      shell
    if (audibility(at.level - extra, ambient) === 0) continue
    const placement = {
      gain: at.placement.gain * dbToGain(-extra),
      pan: panOf(echo.dx, echo.dy, ears.right),
      cutoff: Math.min(
        at.placement.cutoff,
        airCutoff(way, ears.absorption),
        at.shell?.cutoff ?? 20000,
      ),
      cents: 0,
      // The send is post-gain, and the cabin's loss is in the gain now.
      wet: at.placement.wet * dbToGain(shell),
    }
    if (finite(placement)) speaker.play(sound, placement, delay + echo.delay)
  }
  return true
}
