/**
 * A train on its rails: the wheels' roar, pink noise in a band that follows the speed over the
 * rails' roughness (2.5 cm: 890 Hz at 80 km/h) with a low rumble under it, both rising 30 dB per
 * decade of speed as rolling noise does (CNOSSOS-EU's rail model), and a clack as each axle runs
 * over a rail joint or a switch, scheduled a little ahead from where the axles and the joints are
 * (as the fire's crackle is): a train's eight axles give the joints' "ta-tak, ta-tak" in bogie
 * pairs. The axles and the joints (`axleOffsets`, `JOINT`) are here too, so the audition page
 * rolls a train with no map. Its disc brakes squeal in the last metres to a stand: three narrow
 * bands of noise at 2.8–5.6 kHz, juddering. Its wheels squeal round a curve tighter than 300 m on
 * dry rail: two wheels, each pulled by falling friction at one of its axial modes for a stretch and then another, rough with the
 * rail's roughness, over the flange's hiss (a loop rendered once). How loud a train rolls is the
 * director's (`ROLLING`, a line source); the voice peaks near 0.5 at `RAILS_TOP`.
 *
 * @module audio/synth/rail
 */
import { TRAINS, trainLength, type TrainModel } from "../../sim/rail/models.ts"
import { gainTo, loop, looped, overshoot, scale, smoothstep, type Steps } from "../buffers.ts"
import type { Continuous, VoiceFactory } from "../types.ts"
import { burst, fadeOut, glide, jitter, ping, unit } from "./graph.ts"
import { loopsOf } from "./loops.ts"

type RailsSound = Extract<Continuous, { readonly kind: "rails" }>
type BrakesSound = Extract<Continuous, { readonly kind: "brakes" }>
type CurveSquealSound = Extract<Continuous, { readonly kind: "curveSqueal" }>

/** The rolling voice's nominal speed, m/s: 130 km/h, the fastest a train runs (the ATR 220 Tr's top speed). */
export const RAILS_TOP = 130 / 3.6
/** The rails' roughness wavelength the roar's band follows, m (TUNED: rolling noise peaks where v / λ meets the wheel's and rail's resonances, λ 1–5 cm). */
const ROUGHNESS = 0.025
/** Below this speed, m/s, the axles run over the joints unheard. */
const CLACK_FROM = 0.5
/** Clacks are scheduled this far ahead, s. */
export const LOOKAHEAD = 0.3
/**
 * Layer gains at `RAILS_TOP`, MEASURED with "Render all" so the loudest row (at the top speed, a joint under it) peaks near 0.5:
 * the roar's band, the rumble under it, and each clack's crack and thump (a clack rises 20 dB per decade of speed, slower than
 * the roar, so a slow train's clacks stand out of it).
 */
const ROAR = 0.425,
  RUMBLE = 0.51,
  CRACK = 1.1,
  THUMP = 0.21

/**
 * The rails' joints are this far apart, m: 36 m bars, the longest of the FS standard rail lengths (12, 18, 36 m). TUNED: the
 * line's own track is unverified, and long welded rail would clack only at its insulated joints and its switches.
 */
export const JOINT = 36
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
 * Each axle's clacks over the next `lookahead` s: for axles at s `axles` moving `v` m/s toward +s, the joints and switches at
 * `joints` each one runs over past `from` (its own s up to which clacks were scheduled, none the first time) and up to where it
 * will be, as seconds from now (0 for one just passed). Also each axle's new `from`. An axle that `from` lies behind (a stall, a
 * reversal) carries on from where it is, so each joint clacks once per pass; a train too slow to clack carries none.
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

/** How loud a train's brakes squeal (0…1): only braking harder than a tenth of the emergency rate, opening up from 6 m/s to a stand. */
export const brakesTargets = (sound: BrakesSound): number =>
  unit((sound.brake - 0.1) / 0.4) *
  (1 - smoothstep(1.5, 6, sound.speed)) *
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
 * The (n,0) axial modes a wheel squeals at, Hz, n = 2 to 6, as suburban trains' measured (Thompson et al. 2018's review: 450–463 Hz
 * for n = 2, 1.1–1.2 kHz for n = 3, 2.3 kHz for n = 4 round a 180 m curve, 4.0–4.1 kHz for n = 6 round 180 m and 200 m ones), and
 * n = 5 between n = 4 and 6 where a tram wheel's lies (Castellini et al. 2024: 2479, 3736 and 5112 Hz).
 */
const CURVE_MODES = [460, 1150, 2300, 3100, 4050] as const
/** How often a wheel locks onto each of `CURVE_MODES`, as shares: n = 2 seldom (Vincent et al. 2006 heard it round 75 m), the rest about alike. TUNED. */
const MODE_SHARES = [0.2, 1, 1, 0.7, 0.8] as const
/**
 * A wheel squealing on the rail, as Liu and Meehan's single-mode model has it (Thompson et al. 2018's review): its mode at the
 * contact (damping ratio `zeta`) is pulled by friction against the lateral creep, which slides at 1 and wanders `creep` × a
 * noise with time constant `tau` s, as the load does (`load`): the rail's roughness. The friction, `grip` strong, falls `fall`
 * per unit of sliding speed to `floor`, so the mode grows until the fall flattens out, and flutters with the roughness. Its other
 * modes ring under it (`ring`, quality `q`), and its flange hisses at 3–10 kHz as hard as it slides (`hiss`: flanging is
 * broadband at 5–10 kHz, the review says). A wheel holds a mode for `hold` s, faded in and out over `fade` s, and `free` of the
 * stretches slips free for 0.1–0.4 s; the second wheel's modes lie up to `spread` off the first's. TUNED against squeals recorded
 * round curves (trains' and trams', Freesound): 3–7 partials within 12 dB, their harmonics about 30 dB under (−5 to −43 recorded),
 * the level fluttering about 0.2 at 20–200 Hz (0.11–0.32 recorded).
 */
const STICK = {
  zeta: 0.003,
  grip: 4000,
  fall: 0.4,
  floor: 0.3,
  creep: 0.3,
  load: 0.3,
  tau: 0.003,
  ring: 0.5,
  q: 400,
  hiss: 0.5,
  hold: [0.5, 2.5],
  fade: 0.08,
  free: 0.15,
  spread: 0.015,
} as const
/** The squeal's loop: `seconds` at `rate` Hz (the rate `STICK` was tuned at), at RMS `rms`. */
export const SQUEAL_LOOP = { rate: 48000, seconds: 10, rms: 0.25 } as const
/**
 * The squeal's gain at its loudest, MEASURED: the A-weighted level of the tone it replaced, which peaked near the nominal 0.5
 * (−10.9 dB(A) on its own, its three tones' mean; the loop −11.4 at its RMS over eight seeds), so it peaks near 0.75.
 */
const CURVE_GAIN = 1.05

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

/** White noise through a one-pole lowpass with time constant `tau` s, at unit RMS: the rail's roughness under the contact. */
const roughness = (sampleRate: number, tau: number, random: () => number) => {
  const a = 1 - Math.exp(-1 / (sampleRate * tau)),
    gain = Math.sqrt((3 * (2 - a)) / a)
  let y = 0
  return () => (y += a * ((random() * 2 - 1) * gain - y))
}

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

/**
 * `seconds` of two wheels squealing round a curve at `sampleRate`, in short steps (`STICK`): each locks onto one of its modes for a
 * stretch, then another (different modes squeal at different stages of a curve: Vincent et al. 2006), so the two sound inharmonic
 * partials together, rough with the rail's roughness, over the flange's hiss; looping seamlessly at `SQUEAL_LOOP.rms`, its rare
 * peaks rounded off.
 */
export function* squealSteps(
  sampleRate: number,
  seconds: number,
  random: () => number = Math.random,
): Steps {
  const n = Math.floor(sampleRate * seconds),
    raw = new Float32Array(n + overshoot(n, sampleRate)),
    dt = 1 / sampleRate,
    shares = MODE_SHARES.reduce((a: number, b) => a + b, 0),
    // The flange's hiss in its band, 3–10 kHz: a one-pole highpass and lowpass.
    hp = Math.exp((-2 * Math.PI * 3000) / sampleRate),
    lp = 1 - Math.exp((-2 * Math.PI * 10000) / sampleRate),
    // The friction's stiff stick, wide enough for one explicit step a sample.
    stick = Math.max(0.02, (dt * STICK.grip * (1 + 3 * STICK.load)) / 1.5)
  for (let wheel = 0; wheel < 2; wheel++) {
    const spread = wheel === 0 ? 1 : 1 + (random() * 2 - 1) * STICK.spread,
      modes = CURVE_MODES.map((hz) => hz * spread * (1 + (random() * 2 - 1) * 0.004)),
      rings = modes.map((hz) => resonator(hz, STICK.q, sampleRate)),
      load = roughness(sampleRate, STICK.tau, random),
      creep = roughness(sampleRate, STICK.tau, random)
    let x = 0,
      v = 0,
      was = 2 * Math.PI * CURVE_MODES[0],
      hiss = 0,
      white = 0,
      band = 0,
      i = Math.floor(random() * sampleRate * 0.2)
    while (i < raw.length) {
      const free = random() < STICK.free,
        [lo, hi] = STICK.hold,
        from = i,
        to = Math.min(
          raw.length,
          i + Math.floor(sampleRate * (free ? 0.1 + 0.3 * random() : lo + random() * (hi - lo))),
        )
      let pick = random() * shares,
        m = 0
      while (m < MODE_SHARES.length - 1 && (pick -= MODE_SHARES[m]!) >= 0) m++
      const omega = 2 * Math.PI * modes[m]!,
        // Pre-warped, so the step rings at exactly `omega`.
        warped = ((2 / dt) * Math.sin((omega * dt) / 2)) ** 2,
        grip = free ? 0 : 0.6 + 0.4 * random()
      // What still rings of the last mode keeps its energy in the new one: no burst at the switch.
      x *= was / omega
      was = omega
      for (; i < to; i++) {
        const edge = Math.min(
            1,
            (i - from) / (sampleRate * STICK.fade),
            (to - i) / (sampleRate * STICK.fade),
          ),
          pressed = grip * edge * Math.max(0, 1 + STICK.load * load()),
          sliding = 1 + STICK.creep * creep() + v,
          friction =
            -STICK.grip *
            pressed *
            Math.tanh(sliding / stick) *
            Math.max(STICK.floor, 1 - STICK.fall * Math.abs(sliding))
        v += dt * (friction - warped * x - 2 * STICK.zeta * omega * v)
        x += dt * v
        let y = v
        for (const [j, ring] of rings.entries())
          if (j !== m) y += STICK.ring * ring(friction / STICK.grip)
        const w = random() * 2 - 1
        hiss = hp * (hiss + w - white)
        white = w
        band += lp * (hiss - band)
        raw[i]! += y + STICK.hiss * band * pressed * Math.abs(v)
      }
      yield
    }
  }
  const out = looped(raw, n)
  let mean = 0
  for (const v of out) mean += v / n
  for (let i = 0; i < n; i++) out[i]! -= mean
  // Its rare peaks rounded off from three times its RMS, so it peaks near 0.7.
  scale(out, gainTo(SQUEAL_LOOP.rms, out))
  const knee = 3 * SQUEAL_LOOP.rms
  for (let i = 0; i < n; i++) out[i] = knee * Math.tanh(out[i]! / knee)
  scale(out, gainTo(SQUEAL_LOOP.rms, out))
  return out
}

/** The squeal's loop, made once per context. */
const squeals = loopsOf(
  ["wheels"],
  (_, sampleRate) => squealSteps(sampleRate, SQUEAL_LOOP.seconds),
  SQUEAL_LOOP.rate,
)

/** A train's wheels squealing round a curve: the squeal's loop from a random place, Doppler-shifted. */
export const curveSqueal: VoiceFactory<CurveSquealSound> = (io) => {
  const { ctx } = io,
    output = new GainNode(ctx, { gain: 0 })
  output.connect(io.out)
  const wheels = loop(ctx, squeals.get(ctx, "wheels"))
  io.cents.connect(wheels.detune)
  wheels.connect(output)
  return {
    update: (sound, now) => glide(output.gain, CURVE_GAIN * curveSquealTargets(sound), now, false),
    stop: (now) => fadeOut(output, [wheels], now),
  }
}
curveSqueal.prepare = squeals.prepare
