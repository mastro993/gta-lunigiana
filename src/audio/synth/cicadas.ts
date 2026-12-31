/**
 * The ash cicada (*Cicada orni*) singing in the trees on a hot summer day: each male's song is a
 * train of echemes, 0.08 ± 0.03 s each and 4.69 ± 1.30 a second, of tymbal clicks that ring the
 * body's resonance near its 4,825 ± 486 Hz peak (Pinto-Juma et al. 2005). Each singer's song is
 * rendered in plain TypeScript once per context, a seamless loop with its own rate and pitch, and
 * the chorus plays as many singers as its density has singing.
 *
 * The voice is diffuse, all around the listener, so it takes no Doppler shift.
 *
 * @module audio/synth/cicadas
 */
import type { Steps } from "../buffers.ts"
import type { Continuous, VoiceFactory } from "../types.ts"
import { fadeOut, outlet, unit } from "./graph.ts"
import { loopsOf } from "./loops.ts"
import { chorusAt, chorusQuiet, singing } from "./nature.ts"

type Cicadas = Extract<Continuous, { readonly kind: "cicadas" }>

/** Males within earshot at full density, each its own song. */
const SINGERS = 8
/** One song's loop, s. */
const LOOP_SECONDS = 3
/** Echemes a second, a song's own drawn evenly over this (in the measured mean's spread). */
const ECHEMES = [4, 5.4] as const
/** An echeme's length, s, drawn evenly over the measured 0.08 ± 0.03. */
const ECHEME_SECONDS = [0.05, 0.11] as const
/** The body's resonance: a song's own drawn evenly within `PEAK_SPREAD` of the measured mean, Hz; its Q. */
export const PEAK = 4825
const PEAK_SPREAD = 0.06,
  RESONANCE_Q = 5
/** Tymbal clicks a second within an echeme, and how fast each click's ring fades, s. */
const CLICKS = 220,
  CLICK_TAU = 0.0015
/** An echeme swells in and out over this, s. */
const EDGE = 0.012
/** Each singer's share of the voice: the full chorus peaks near the nominal 0.5 (TUNED by rendering: the audition page's full chorus peaks at 0.47). */
export const AMP = 0.4
/** The voice follows the density over this, s: singers fall silent or join one by one rather than at once. */
const TAU = 0.5

/** A value drawn over `range` from `random`. */
const drawn = (random: () => number, [lo, hi]: readonly [number, number]): number =>
  lo + (hi - lo) * random()

/** One song at `sampleRate` Hz, from `random`: its echemes in a `LOOP_SECONDS` loop, silent between them, so it loops without a seam; peaks at 1. */
export function* songSteps(sampleRate: number, random: () => number): Steps {
  const n = Math.round(LOOP_SECONDS * drawn(random, ECHEMES)),
    period = LOOP_SECONDS / n,
    peak = PEAK * (1 + PEAK_SPREAD * (2 * random() - 1))
  const samples = new Float32Array(Math.round(LOOP_SECONDS * sampleRate))
  // A two-pole bandpass (RBJ, constant 0 dB peak) at the body's resonance.
  const w = (2 * Math.PI * peak) / sampleRate,
    alpha = Math.sin(w) / (2 * RESONANCE_Q),
    a0 = 1 + alpha
  const b0 = alpha / a0,
    a1 = (-2 * Math.cos(w)) / a0,
    a2 = (1 - alpha) / a0
  let x1 = 0,
    x2 = 0,
    y1 = 0,
    y2 = 0,
    most = 0
  for (let k = 0; k < n; k++) {
    const seconds = drawn(random, ECHEME_SECONDS),
      // Each echeme a little early or late, ending before the loop does.
      onset = Math.min(
        LOOP_SECONDS - seconds - 0.02,
        Math.max(0, (k + 0.15 * (2 * random() - 1)) * period),
      )
    const from = Math.round(onset * sampleRate),
      to = Math.round((onset + seconds) * sampleRate)
    const phase = random()
    for (let i = from; i < Math.min(to + Math.round(0.01 * sampleRate), samples.length); i++) {
      const t = (i - from) / sampleRate,
        edge = Math.min(1, t / EDGE, Math.max(0, seconds - t) / EDGE)
      const click = ((t * CLICKS + phase) % 1) / CLICKS
      const x = i < to ? (2 * random() - 1) * Math.exp(-click / CLICK_TAU) * edge : 0
      const y = b0 * (x - x2) - a1 * y1 - a2 * y2
      ;[x2, x1, y2, y1] = [x1, x, y1, y]
      samples[i] = y
      most = Math.max(most, Math.abs(y))
    }
    x1 = x2 = y1 = y2 = 0
    yield
  }
  if (most > 0) for (let i = 0; i < samples.length; i++) samples[i]! /= most
  return samples
}

/** Every singer's song, by its place in the chorus. */
const KEYS = Array.from({ length: SINGERS }, (_, i) => String(i))
const songs = loopsOf(KEYS, (_, sampleRate) => songSteps(sampleRate, Math.random))

/** How far (dB) the voice plays under its full chorus at `density`. */
export const cicadasQuiet = (density: number): number => chorusQuiet(density, SINGERS)

/** Cicadas singing in the trees around the listener: `density` 0…1 sets how many sing and how loud. */
export const cicadas: VoiceFactory<Cicadas> = ({ ctx, out }) => {
  const level = outlet(ctx, out),
    chorus = new GainNode(ctx, { gain: 0 })
  chorus.connect(level)
  const singers = KEYS.map((key) => {
    const source = new AudioBufferSourceNode(ctx, {
        buffer: songs.get(ctx, key),
        loop: true,
        playbackRate: 1 + 0.02 * (2 * Math.random() - 1),
      }),
      gain = new GainNode(ctx, { gain: 0 })
    source
      .connect(gain)
      .connect(new StereoPannerNode(ctx, { pan: Math.random() * 1.6 - 0.8 }))
      .connect(chorus)
    source.start(0, Math.random() * LOOP_SECONDS)
    return { source, gain: gain.gain }
  })
  let tau = 0.01
  return {
    update: (sound, now) => {
      const density = unit(sound.density),
        sing = singing(density, SINGERS)
      chorus.gain.setTargetAtTime(chorusAt(density), now, tau)
      singers.forEach((singer, i) => singer.gain.setTargetAtTime(i < sing ? AMP : 0, now, tau))
      // The first update lands at once (the outlet fades the voice in); later ones glide.
      tau = TAU
    },
    stop: (now) =>
      fadeOut(
        level,
        singers.map((singer) => singer.source),
        now,
      ),
  }
}
cicadas.prepare = songs.prepare
