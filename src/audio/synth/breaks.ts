/**
 * A fence or a hedge giving way to a vehicle (issue #166), rendered once per context as the other
 * impacts are (`synth/impacts.ts`); the car's own crush, by the speed it loses, is the crash's.
 *
 * - `fence`: posts snapping off their kerb, the rails ringing thinly, wire and bolts rattling down.
 * - `hedge`: a dull thump of stems under a long, dry rush of leaves and twigs, no ring.
 *
 * @module audio/synth/breaks
 */
import { bufferOf, loop } from "../buffers.ts"
import type { Kit, OneShot, Shot } from "../types.ts"
import { bake, jitter, normalise, perContext, pick, playBuffer, strike } from "./graph.ts"

type Breaking = Extract<OneShot, { readonly kind: "break" }>

const VARIANTS = 3
/** The speed it is hit at from which it sounds its full level, m/s (50 km/h). */
const FULL = 14

/** The level at `speed` m/s re its nominal peak: 6 dB per doubling (its amplitude ∝ v), at least 0.25. */
const breakGain = (speed: number): number => Math.max(0.25, Math.min(1, speed / FULL))

/** How far (dB) a break at `speed` plays under its nominal peak, so masking counts the level played. */
export const breakQuiet = (speed: number): number => -20 * Math.log10(breakGain(speed))

const noise = (ctx: BaseAudioContext, buffer: AudioBuffer, options: BiquadFilterOptions) =>
  loop(ctx, buffer).connect(new BiquadFilterNode(ctx, options))

const fence = (ctx: OfflineAudioContext, kit: Kit): void => {
  const out = ctx.destination
  strike(ctx, noise(ctx, kit.brown, { type: "lowpass", frequency: 500 }), out, 0, 0.8, 0.03)
  // The rails: two thin steel tubes, each a few partials.
  for (const hz of [310, 455, 1240, 2150]) {
    const ring = new OscillatorNode(ctx, { frequency: hz * jitter(0.12) })
    ring.start()
    strike(ctx, ring, out, 0.004, hz < 1000 ? 0.22 : 0.12, hz < 1000 ? 0.12 : 0.07)
  }
  // Posts, wire and bolts coming down after.
  for (let k = 0; k < 9; k++)
    strike(
      ctx,
      noise(ctx, kit.white, {
        type: "bandpass",
        frequency: 1500 + 3500 * Math.random(),
        Q: 4,
      }),
      out,
      0.03 + 0.55 * Math.random(),
      0.35 * Math.random(),
      0.006 + 0.01 * Math.random(),
    )
}

const hedge = (ctx: OfflineAudioContext, kit: Kit): void => {
  const out = ctx.destination
  strike(ctx, noise(ctx, kit.brown, { type: "lowpass", frequency: 260 }), out, 0, 0.7, 0.05)
  strike(
    ctx,
    noise(ctx, kit.white, { type: "bandpass", frequency: 3800, Q: 0.6 }),
    out,
    0.005,
    0.6,
    0.16,
  )
  for (let k = 0; k < 14; k++)
    strike(
      ctx,
      noise(ctx, kit.white, {
        type: "bandpass",
        frequency: 900 + 2200 * Math.random(),
        Q: 2,
      }),
      out,
      0.01 + 0.4 * Math.random() ** 2,
      0.4 * Math.random(),
      0.004 + 0.004 * Math.random(),
    )
}

const breaks = perContext(async (ctx, kit) => {
  const variants = (render: (ctx: OfflineAudioContext, kit: Kit) => void) =>
    Promise.all(
      Array.from({ length: VARIANTS }, () =>
        bake(ctx.sampleRate, 0.9, (offline) => render(offline, kit)).then((samples) => {
          normalise([samples], 0.5)
          return bufferOf(ctx, samples)
        }),
      ),
    )
  return { fence: await variants(fence), hedge: await variants(hedge) }
})

/** A fence or a hedge breaking: louder the faster it is hit, full from `FULL`. */
export const breaking: Shot<Breaking> = {
  prepare: breaks.prepare,
  play: (io, sound, when) => {
    const set = breaks.get(io.ctx)
    return set
      ? playBuffer(io, pick(set[sound.what]), when, jitter(0.08), breakGain(sound.speed))
      : when
  },
}
