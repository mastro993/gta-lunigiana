/**
 * A train on its rails: the wheels' roar, pink noise in a band that follows the speed over the
 * rails' roughness (2.5 cm: 890 Hz at 80 km/h) with a low rumble under it, both rising 30 dB per
 * decade of speed as rolling noise does (CNOSSOS-EU's rail model), and a clack as each axle runs
 * over a gap in the rails (a switch), scheduled a little ahead from where the axles and the gaps
 * are (as the fire's crackle is): a train's eight axles give the "ta-tak, ta-tak" in bogie pairs.
 * The axles (`axleOffsets`) are here too, so the audition page rolls a train with no map. Its
 * disc brakes squeal in the last metres to a stand, under 3 m/s: three narrow bands of noise at 2.8–5.6 kHz,
 * juddering. Round a curve tighter than 300 m on dry rail its wheels grind and squeal (a loop
 * rendered once), coming and going. How loud a train rolls is the director's (`ROLLING`, a line
 * source); the voice peaks near 0.5 at `RAILS_TOP`.
 *
 * @module audio/synth/rail
 */
import { TRAINS, trainLength, type TrainModel } from "../../sim/rail/models.ts"
import { gainTo, loop, looped, overshoot, scale, smoothstep, type Steps } from "../buffers.ts"
import type { Continuous, VoiceFactory } from "../types.ts"
import { seeded } from "./crash/dsp.ts"
import { burst, fadeOut, glide, jitter, ping, unit } from "./graph.ts"
import { loopsOf } from "./loops.ts"

type RailsSound = Extract<Continuous, { readonly kind: "rails" }>
type BrakesSound = Extract<Continuous, { readonly kind: "brakes" }>
type CurveSquealSound = Extract<Continuous, { readonly kind: "curveSqueal" }>

/** The rolling voice's nominal speed, m/s: 130 km/h, the fastest a train runs (the ATR 220 Tr's top speed). */
export const RAILS_TOP = 130 / 3.6
/** The rails' roughness wavelength the roar's band follows, m (TUNED: rolling noise peaks where v / λ meets the wheel's and rail's resonances, λ 1–5 cm). */
const ROUGHNESS = 0.025
/** Below this speed, m/s, the axles run over the gaps unheard. */
const CLACK_FROM = 0.5
/** Clacks are scheduled this far ahead, s. */
export const LOOKAHEAD = 0.3
/**
 * Layer gains at `RAILS_TOP`, MEASURED with "Render all" so the loudest row (at the top speed, a gap under it) peaks near 0.5:
 * the roar's band, the rumble under it, and each clack's crack and thump (a clack rises 20 dB per decade of speed, slower than
 * the roar, so a slow train's clacks stand out of it).
 */
const ROAR = 0.425,
  RUMBLE = 0.51,
  CRACK = 1.1,
  THUMP = 0.21

/** Each bogie's two axles stand this far apart, m (TUNED: a regional unit's bogie wheelbase, 2.5–2.7 m). */
const WHEELBASE = 2.6

/** A `model` train's bogies, m back from its active cab's nose: the outer ones `bogie` m in from the noses and the Jacobs bogies at the joints. */
export const bogieOffsets = (model: TrainModel): ReadonlyArray<number> => {
  const { cars, bogie } = TRAINS[model]
  let joint = 0
  const joints = cars.slice(0, -1).map((car) => (joint += car))
  return [bogie, ...joints, trainLength(model) - bogie]
}

/** A `model` train's axles, m back from its active cab's nose: two per bogie (`bogieOffsets`). */
export const axleOffsets = (model: TrainModel): ReadonlyArray<number> =>
  bogieOffsets(model).flatMap((at) => [at - WHEELBASE / 2, at + WHEELBASE / 2])

/** How many dB the rolling voice plays under its nominal at `v` m/s: 30 per decade under `RAILS_TOP` (masking and the caps count it). */
export const railsQuiet = (v: number): number =>
  30 * Math.log10(RAILS_TOP / Math.max(0.1, Math.abs(v)))

/** Where the rolling voice's params head at `v` m/s: the roar's and rumble's gains and the roar's band, and a clack's peak. */
export const railsTargets = (v: number) => {
  const share = Math.min(1.2, Math.abs(v) / RAILS_TOP)
  return {
    roar: ROAR * share ** 1.5,
    rumble: RUMBLE * share ** 1.5,
    band: Math.min(2500, Math.max(200, Math.abs(v) / ROUGHNESS)),
    clack: share,
  }
}

/**
 * Each axle's clacks over the next `lookahead` s: for axles at s `axles` moving `v` m/s toward +s, the gaps in the rails at
 * `joints` (switches) each one runs over past `from` (its own s up to which clacks were scheduled, none the first time) and up to where it
 * will be, as seconds from now (0 for one just passed). Also each axle's new `from`. An axle that `from` lies behind (a stall, a
 * reversal) carries on from where it is, so each gap clacks once per pass; a train too slow to clack carries none.
 */
export const clacksAhead = (
  from: ReadonlyArray<number> | undefined,
  axles: ReadonlyArray<number>,
  joints: ReadonlyArray<number>,
  v: number,
  lookahead = LOOKAHEAD,
): { readonly times: ReadonlyArray<number>; readonly from: ReadonlyArray<number> } => {
  if (Math.abs(v) < CLACK_FROM) return { times: [], from: axles }
  const way = Math.sign(v),
    times: Array<number> = []
  const next = axles.map((axle, k) => {
    const was = from?.[k],
      start = was === undefined || (was - axle) * way < 0 ? axle : was,
      ahead = axle + v * lookahead
    for (const joint of joints)
      if ((joint - start) * way > 0 && (joint - ahead) * way <= 0)
        times.push(Math.max(0, (joint - axle) / v))
    return (ahead - start) * way > 0 ? ahead : start
  })
  return { times, from: next }
}

/** A train rolling: the roar and rumble from `io.cents`'s Doppler, and the clacks it schedules. */
export const rails: VoiceFactory<RailsSound> = (io) => {
  const { ctx, kit } = io,
    output = new GainNode(ctx, { gain: 1 })
  output.connect(io.out)
  const pink = loop(ctx, kit.pink),
    band = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 800, Q: 0.7 }),
    roar = new GainNode(ctx, { gain: 0 })
  pink.connect(band).connect(roar).connect(output)
  const brown = loop(ctx, kit.brown),
    rumble = new GainNode(ctx, { gain: 0 })
  brown
    .connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: 160 }))
    .connect(rumble)
    .connect(output)
  for (const source of [pink, brown]) io.cents.connect(source.detune)
  let from: ReadonlyArray<number> | undefined,
    first = true
  return {
    update: (sound, now) => {
      const t = railsTargets(sound.v),
        jump = first
      first = false
      glide(roar.gain, t.roar, now, false)
      glide(rumble.gain, t.rumble, now, false)
      glide(band.frequency, t.band, now, jump, 0.1)
      const ahead = clacksAhead(from, sound.axles, sound.joints, sound.v)
      from = ahead.from
      for (const dt of ahead.times) {
        // The wheel's crack off the rail end, and the thump of the axle dropping into the gap.
        const at = now + dt,
          peak = t.clack * jitter(0.2)
        burst(ctx, kit.white, output, at, 0.0005, 0.006, 1900 * jitter(0.15), 1.2, CRACK * peak)
        ping(ctx, output, at, 130 * jitter(0.1), THUMP * peak, 0.02)
      }
    },
    stop: (now) => fadeOut(output, [pink, brown], now),
  }
}

/** The squeal's bands, Hz: disc brakes squeal at 2–6 kHz, as the pads excite the disc's modes. */
const SQUEAL = [2850, 4100, 5600] as const
/** The squeal's gain at its loudest, MEASURED with "Render all" to peak near 0.5 (the narrow bands pass a little of the noise). */
const SQUEAL_GAIN = 5

/** How loud a train's brakes squeal (0…1): only braking harder than a tenth of the emergency rate, opening up from 3 m/s to full at 1, its last metres. */
export const brakesTargets = (sound: BrakesSound): number =>
  unit((sound.brake - 0.1) / 0.4) *
  (1 - smoothstep(1, 3, sound.speed)) *
  smoothstep(0.05, 0.6, sound.speed)

/** How many dB the brakes' voice plays under its nominal (masking counts it): 0 at its loudest; 60 when it is silent. */
export const brakesQuiet = (sound: BrakesSound): number =>
  -20 * Math.log10(Math.max(1e-3, brakesTargets(sound)))

/** A train's brakes squealing as it stops, juddering with the gust signal sped up. */
export const brakes: VoiceFactory<BrakesSound> = (io) => {
  const { ctx, kit } = io,
    output = new GainNode(ctx, { gain: 0 })
  output.connect(io.out)
  const white = loop(ctx, kit.white),
    judder = loop(ctx, kit.gust, 40),
    shake = new GainNode(ctx, { gain: 0.3 })
  const level = new GainNode(ctx, { gain: 1 })
  judder.connect(shake).connect(level.gain)
  for (const [i, frequency] of SQUEAL.entries()) {
    const peak = new BiquadFilterNode(ctx, { type: "bandpass", frequency, Q: 50 })
    io.cents.connect(peak.detune)
    white
      .connect(peak)
      .connect(new GainNode(ctx, { gain: 1 / (i + 1) }))
      .connect(level)
  }
  level.connect(output)
  io.cents.connect(white.detune)
  return {
    update: (sound, now) => glide(output.gain, SQUEAL_GAIN * brakesTargets(sound), now, false),
    stop: (now) => fadeOut(output, [white, judder], now),
  }
}

/**
 * A curve's radius, m, under which the wheels squeal (`onset`: the risk grows under 300 m) and at which they squeal whenever the
 * rail is dry (`full`: 100 bogie wheelbases, where the bogie's angle of attack passes 10 mrad). Vincent et al. 2006, "Curve squeal
 * of urban rolling stock, part 1", J. Sound Vib. 293; Kim, Yun and Noh 2019, Int. J. Precis. Eng. Manuf. 20.
 */
export const CURVE = { onset: 300, full: 100 * WHEELBASE } as const
/**
 * A wheel's flange grinding the rail's gauge face round a curve: a storm of micro-slips (`slips` a second, their heights drawn from
 * a power law) in bursts of `burst` s with gaps of `gap` s, each burst at a level of its own, ringing the wheel's radial modes
 * (2.2–4.5 kHz) and the flanging peaks (7.25 and 9.4 kHz) at quality `q`, ±1 %, over a hiss above 3 kHz; and now and then
 * (`catches` of the stretches) the inner wheel catches into a short stick-slip squeal at one of its (n,0) axial modes (`tones`,
 * as suburban trains' measured), each cycle's length drawn ±3 %. Thompson, Squicciarini, Ding and Baeza 2018 (the review: the
 * modes, and flanging's peaks and broadband noise). TUNED by ear: the user chose this grinding over squeals of steady partials,
 * which they heard as a whistle.
 */
const FLANGE = {
  rings: [2200, 2800, 3600, 4500, 7250, 9400],
  q: 120,
  slips: 3000,
  burst: [0.08, 0.6],
  gap: [0.02, 0.35],
  ring: 6,
  hiss: 0.5,
  tones: [2300, 3100, 4050],
  catches: 0.35,
  squeal: 0.6,
} as const
/** The squeal's loop: `seconds` at `rate` Hz, at RMS `rms`, from `seed`: the very loop the user chose by ear. */
export const SQUEAL_LOOP = { rate: 48000, seconds: 10, rms: 0.25, seed: 12 } as const
/**
 * The squeal comes and goes within a curve, as a wheel's contact does: the gust signal at `rate`× through a gate (`curve`), open
 * about 60 % of the time for about a second at a time (half of the stretches 0.3–6 s), shut for 0.3–3 s between. TUNED.
 */
export const SQUEAL_GATE = {
  rate: 2,
  curve: Float32Array.from({ length: 256 }, (_, i) => smoothstep(-0.35, 0.05, (i / 255) * 2 - 1)),
} as const
/**
 * The squeal's gain at its loudest, MEASURED: the A-weighted level of the tone it replaced, which peaked near the nominal 0.5
 * (−11.0 dB(A); the loop at gain 1 −11.9), so it peaks near 0.85. How loud it plays in the game is the director's, by ear
 * (`LEVELS.curveSqueal`).
 */
const CURVE_GAIN = 1.11

/**
 * How loud a train's wheels squeal round a curve (0…1): from none at `CURVE.onset` to all at `CURVE.full`, once they roll past
 * 0.5 m/s, and none on wet rail ("squeal often disappears during rain", Thompson et al. 2018).
 */
export const curveSquealTargets = (sound: CurveSquealSound): number =>
  unit((CURVE.onset - sound.radius) / (CURVE.onset - CURVE.full)) *
  smoothstep(0.5, 2, sound.speed) *
  unit(1 - sound.wet)

/** How many dB the squeal's voice plays under its nominal (masking counts it): 0 at its loudest; 60 when it is silent. */
export const curveSquealQuiet = (sound: CurveSquealSound): number =>
  -20 * Math.log10(Math.max(1e-3, curveSquealTargets(sound)))

/** A two-pole resonator at `hz` with quality `q`. */
const resonator = (hz: number, q: number, sampleRate: number) => {
  const r = Math.exp((-Math.PI * hz) / (q * sampleRate)),
    c = 2 * r * Math.cos((2 * Math.PI * hz) / sampleRate)
  let y1 = 0,
    y2 = 0
  return (x: number) => {
    const y = c * y1 - r * r * y2 + (1 - r) * x
    y2 = y1
    y1 = y
    return y
  }
}

/** The samples rendered between yields. */
const STEP = 4096

/**
 * `seconds` of a wheel's flange grinding round a curve (`FLANGE`) at `sampleRate`, in short steps, looping seamlessly at
 * `SQUEAL_LOOP.rms`.
 */
export function* squealSteps(
  sampleRate: number,
  seconds: number,
  random: () => number = seeded(SQUEAL_LOOP.seed),
): Steps {
  const n = Math.floor(sampleRate * seconds),
    raw = new Float32Array(n + overshoot(n, sampleRate)),
    bank = FLANGE.rings.map((hz) =>
      resonator(hz * (1 + (random() * 2 - 1) * 0.01), FLANGE.q, sampleRate),
    ),
    // The hiss: a one-pole highpass at 3 kHz.
    hp = Math.exp((-2 * Math.PI * 3000) / sampleRate),
    bursts = new Float32Array(raw.length)
  // Each burst at a level drawn toward the quiet, rising in 10 ms, held, and falling in 30 ms to a twentieth.
  let envelope = 0
  for (let i = 0; i < raw.length;) {
    const on = Math.floor(
        sampleRate * (FLANGE.burst[0] + random() * (FLANGE.burst[1] - FLANGE.burst[0])),
      ),
      off = Math.floor(sampleRate * (FLANGE.gap[0] + random() * (FLANGE.gap[1] - FLANGE.gap[0]))),
      level = 0.2 + 0.8 * random() ** 2
    for (let j = 0; j < on + off && i < raw.length; j++, i++) {
      envelope += ((j < on ? level : 0.05) - envelope) / (sampleRate * (j < on ? 0.01 : 0.03))
      bursts[i] = envelope
    }
    yield
  }
  // The catches: a sawtooth at one of the wheel's modes, each cycle's length drawn.
  let phase = 0,
    period = 0,
    tone = 0,
    left = 0,
    amp = 0,
    target = 0,
    last = 0,
    hiss = 0
  for (let i = 0; i < raw.length; i++) {
    if (left <= 0) {
      const catching = random() < FLANGE.catches
      left = Math.floor(sampleRate * (catching ? 0.3 + random() * 1.2 : 0.2 + random() * 0.8))
      target = catching ? 0.5 + 0.5 * random() : 0
      tone =
        FLANGE.tones[Math.floor(random() * FLANGE.tones.length)]! * (1 + (random() * 2 - 1) * 0.01)
    }
    left--
    amp += (target - amp) / (sampleRate * 0.04)
    phase += 1
    if (phase >= period) {
      phase -= period
      period = (sampleRate / tone) * (1 + (random() * 2 - 1) * 0.03)
    }
    const saw = (phase / period) * 2 - 1,
      grind = bursts[i]!,
      // A micro-slip now and then, its height from a power law, over a grit of noise.
      click =
        random() < FLANGE.slips / sampleRate
          ? (random() * 2 - 1) * Math.min(3, random() ** -0.6)
          : 0,
      grit = (random() * 2 - 1) * 0.5 + click
    let rung = 0
    for (const ring of bank) rung += ring(grit * grind)
    hiss = hp * (hiss + grit - last)
    last = grit
    raw[i] =
      FLANGE.ring * rung +
      FLANGE.hiss * grind * hiss +
      FLANGE.squeal * amp * saw * (0.8 + 0.4 * grind)
    if (i % STEP === STEP - 1) yield
  }
  const out = looped(raw, n)
  let mean = 0
  for (const v of out) mean += v / n
  yield
  for (let i = 0; i < n; i++) out[i]! -= mean
  scale(out, gainTo(SQUEAL_LOOP.rms, out))
  yield
  // The tips of its loudest clicks rounded off from 2.5 times its RMS (2 % of it, its spectrum as it was), so it peaks near 0.75,
  // not 2.5.
  const knee = 2.5 * SQUEAL_LOOP.rms
  for (let i = 0; i < n; i++) {
    out[i] = knee * Math.tanh(out[i]! / knee)
    if (i % STEP === STEP - 1) yield
  }
  scale(out, gainTo(SQUEAL_LOOP.rms, out))
  return out
}

/** The squeal's loop, made once per context. */
const squeals = loopsOf(
  ["wheels"],
  (_, sampleRate) => squealSteps(sampleRate, SQUEAL_LOOP.seconds),
  SQUEAL_LOOP.rate,
)

/** A train's wheels squealing round a curve: the squeal's loop from a random place, Doppler-shifted, coming and going. */
export const curveSqueal: VoiceFactory<CurveSquealSound> = (io) => {
  const { ctx, kit } = io,
    output = new GainNode(ctx, { gain: 0 }),
    gate = new GainNode(ctx, { gain: 0 })
  gate.connect(output).connect(io.out)
  const wheels = loop(ctx, squeals.get(ctx, "wheels")),
    sway = loop(ctx, kit.gust, SQUEAL_GATE.rate)
  io.cents.connect(wheels.detune)
  wheels.connect(gate)
  sway.connect(new WaveShaperNode(ctx, { curve: SQUEAL_GATE.curve })).connect(gate.gain)
  return {
    update: (sound, now) => glide(output.gain, CURVE_GAIN * curveSquealTargets(sound), now, false),
    stop: (now) => fadeOut(output, [wheels, sway], now),
  }
}
curveSqueal.prepare = squeals.prepare
