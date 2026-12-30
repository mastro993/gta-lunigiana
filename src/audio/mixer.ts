/**
 * The master bus: every emitter's dry signal and the shared reverb's return meet in a master gain,
 * then a limiter (its makeup gain trimmed off), an analyser (the output level, for browser checks)
 * and the speakers. The reverb is two convolvers on generated impulse responses, a stone street's
 * and a road tunnel's longer one, crossfaded by where the listener stands (`bore`); the emitters'
 * sends say how much of it each sound gets (none in the open).
 *
 * @module audio/mixer
 */
import { impulseResponse } from "./buffers.ts"
import type { Bus } from "./emitter.ts"

/** The mix the emitters play into. */
export interface Mixer extends Bus {
  /** The output's RMS level over the last ~43 ms, dBFS (`SILENCE_DB` when silent). */
  readonly level: () => number
  /** Glides the reverb from `now` to a street's (`share` 0), a tunnel bore's (1) or a mix of the two. */
  readonly bore: (share: number, now: number) => void
}

/** The floor `level` reports for silence, dBFS. */
export const SILENCE_DB = -100

const MASTER = 0.8
/**
 * A gentle limiter rather than the squashing defaults (synthesis.md §1.1, physics.md §9). TUNED: a 1 ms attack, so a crash
 * (crest ~10 dB) driven 15–25 dB over, as one a few metres away or the player's own is, peaks near −0.3 dBFS at worst; at
 * 3 ms its transients got through to +0.1…+2.4 dBFS and clipped.
 */
const LIMITER = { threshold: -6, knee: 6, ratio: 12, attack: 0.001, release: 0.25 } as const
/**
 * The compressor's built-in makeup gain for LIMITER, dB (spec: (1 / curve(1))^0.6; measured 2.14 in
 * Chrome, 2.13 with the 1 ms attack; re-measure when LIMITER changes). Trimmed off after it, so quiet
 * mixes keep MASTER.
 */
const MAKEUP_DB = 2.14
/** An impulse response's length, RT60 and pre-delay (its first reflection's lag), s. */
interface Reverb {
  readonly seconds: number
  readonly rt60: number
  readonly preDelay: number
}

/**
 * The street's and the road tunnel's impulse responses. The street's pre-delay is the first facade's
 * return across a 4 m lane: a long stone street canyon measures 1.2–1.4 s (Picaut et al. 2005), and
 * the valley's lanes are lower, shorter and broken. A bore's is the return off a vault about 5 m
 * over the floor: 2.3 km of concrete tube rings 5.5–5.7 s at 500 Hz–1 kHz (the Sydney Harbour
 * Tunnel, Ridley and Spearritt 2011) and 2.4 km 6.4 s (Waterview, Hayne 2018); the valley's bores
 * are 30–600 m long, open at both ends and partly bare rock, so less (TUNED, a starting value).
 */
export const REVERBS = {
  street: { seconds: 1.2, rt60: 1, preDelay: 0.012 },
  bore: { seconds: 3, rt60: 2.5, preDelay: 0.02 },
} as const satisfies Record<string, Reverb>
/** The reverb glides to a new mix with this time constant, s: as fast as a voice's placement. */
const REVERB_GLIDE = 0.05
/** A fully wet send returns this many dB below the dry signal. */
const WET_DB = -12

/** RMS of `samples` in dBFS, floored at `SILENCE_DB`. */
export const rmsDb = (samples: Float32Array): number => {
  let sum = 0
  for (const v of samples) sum += v * v
  return Math.max(SILENCE_DB, 10 * Math.log10(sum / samples.length))
}

/** The return gain that puts a fully wet send `db` below the dry: the dry pan keeps power, so divide by the IR's energy. */
const returnGain = (ir: AudioBuffer, db: number): number => {
  let energy = 0
  for (let c = 0; c < ir.numberOfChannels; c++)
    for (const v of ir.getChannelData(c)) energy += v * v
  return 10 ** (db / 20) / Math.sqrt(energy)
}

/** The mix for `ctx`, playing to its destination. */
export const makeMixer = (ctx: BaseAudioContext): Mixer => {
  const master = new GainNode(ctx, { gain: MASTER })
  const analyser = new AnalyserNode(ctx, { fftSize: 2048 })
  master
    .connect(new DynamicsCompressorNode(ctx, LIMITER))
    .connect(new GainNode(ctx, { gain: 10 ** (-MAKEUP_DB / 20) }))
    .connect(analyser)
    .connect(ctx.destination)
  const reverb = new GainNode(ctx)
  // Each reverb's convolver behind a gate, so the one not ringing gets silence and idles once its tail is out.
  const gate = ({ seconds, rt60, preDelay }: Reverb, gain: number): GainNode => {
    const into = new GainNode(ctx, { gain }),
      buffer = impulseResponse(ctx, seconds, rt60, preDelay)
    // Normalisation would scale the IR by its own rule; returnGain calibrates it instead.
    reverb
      .connect(into)
      .connect(new ConvolverNode(ctx, { buffer, disableNormalization: true }))
      .connect(new GainNode(ctx, { gain: returnGain(buffer, WET_DB) }))
      .connect(master)
    return into
  }
  const street = gate(REVERBS.street, 1),
    bore = gate(REVERBS.bore, 0)
  const samples = new Float32Array(analyser.fftSize)
  return {
    dry: master,
    reverb,
    // Equal power: the two tails are uncorrelated, so halfway each plays at √½.
    bore: (share, now) => {
      street.gain.setTargetAtTime(Math.sqrt(1 - share), now, REVERB_GLIDE)
      bore.gain.setTargetAtTime(Math.sqrt(share), now, REVERB_GLIDE)
    },
    level: () => {
      analyser.getFloatTimeDomainData(samples)
      return rmsDb(samples)
    },
  }
}
