/**
 * Speech: The Sims-style Italian talking. `lineFor` picks what a person says (gibberish that
 * sounds Italian, real fillers, cries in real Italian), `lineSeconds` how long it lasts, and
 * `speechShot` plays it, rendered in pure TypeScript by a Klatt-style formant synth (render.ts) at
 * the context's rate up to 48 kHz, what is said in the sound worker and what is yelled on the main
 * thread: ≈ 3 ms per second of speech at 48 kHz on a desktop (a chat line ≈ 6 ms, a yell ≈ 2.5 ms),
 * several times that on a phone, so the director starts only a few lines a frame.
 *
 * @module audio/speech
 */
import { rendered } from "../synth/graph.ts"
import type { Shot } from "../types.ts"
import { renderSpeech } from "./render.ts"
import type { Speech } from "./types.ts"

export { lineFor } from "./lines.ts"
export { lineSeconds } from "./plan.ts"

/** A line of speech, said (`talk`) or yelled (`loud`, `yell`). */
export const speechShot = (loud: boolean): Shot<Speech> => ({
  // Not under `renderRate`: at 24 kHz a line renders in half the time, but the formant resonators near Nyquist brighten the
  // 2.8–5.6 kHz octave by 2–3 dB.
  play: rendered((speech: Speech, rate, random) => renderSpeech(speech, loud, rate, random)),
})
