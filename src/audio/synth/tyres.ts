/**
 * Tyre voices (synthesis.md §3): rolling noise rising 30 dB per decade of speed, (v / 70 km/h)^1.5
 * as in CNOSSOS-EU; on stone setts an amplitude rumble at v / 0.14 m (one sett per 14 cm); a tonal
 * squeal from two very narrow bandpasses (980 and 1460 Hz) on asphalt and stone when the tyres skid
 * (the sim's `Skid`: sliding sideways, spinning or locked); a gravel crunch from noise grains on loose
 * ground that sprays instead of squealing, in sand a low hiss of grains too dense to tell apart. A film
 * of water on asphalt and setts adds a hiss over 2 kHz, and snow lying on the ground dulls the roll and
 * crunches under it, with no squeal. Heavy tyres (the truck and the bus) are darker and 6 dB louder, though
 * they hiss no louder on a wet road; a full slide at the Giulia's top speed peaks near 0.5.
 *
 * @module audio/synth/tyres
 */
import { loop, smoothstep } from "../buffers.ts"
import type { Continuous, Surface, VoiceFactory } from "../types.ts"
import { fadeOut, glide, shuffled, unit } from "./graph.ts"

type TyreSound = Extract<Continuous, { readonly kind: "tyres" }>

/** How a surface sounds under a tyre. */
interface Ground {
  /** Rolling level and lowpass factor. */
  readonly roll: number
  readonly tone: number
  /** Sett rumble depth (share of the rolling level). */
  readonly setts: number
  /** Grain crunch level, the centre of its band and the lowpass over it (Hz), and how densely its grains fall (× the kit's). */
  readonly crunch: number
  /** The share of the crunch a tyre rolling at 40 km/h or more makes without sliding. */
  readonly rolling: number
  /** The crunch the tread throws up rolling at 70 km/h (a full slide's is 0.8), growing with speed by `SPRAY`. */
  readonly spray: number
  readonly grainHz: number
  readonly grainTop: number
  readonly density: number
  /** Squeal level when sliding (only on hard, smooth-enough ground). */
  readonly squeal: number
  /** The hiss of a film of water on it (only on sealed ground, which holds one; loose ground soaks it up). */
  readonly hiss: number
}

/**
 * The crunch of stones: the kit's grains as they are, in a band at 1800 Hz, nothing over it (a lowpass at Nyquist passes all),
 * 15 % of it rolling; no water film on loose ground.
 */
const STONES = {
  grainHz: 1800,
  grainTop: 24000,
  density: 1,
  rolling: 0.15,
  spray: 0,
  hiss: 0,
} as const

const GROUND = {
  asphalt: { roll: 1, tone: 1, setts: 0, crunch: 0, squeal: 1, ...STONES, hiss: 1 },
  stone: { roll: 1.2, tone: 1, setts: 0.8, crunch: 0.05, squeal: 0.8, ...STONES, hiss: 1 },
  gravel: { roll: 0.8, tone: 0.8, setts: 0, crunch: 1, squeal: 0, ...STONES },
  dirt: { roll: 0.7, tone: 0.6, setts: 0, crunch: 0.5, squeal: 0, ...STONES },
  grass: { roll: 0.4, tone: 0.4, setts: 0, crunch: 0.15, squeal: 0, ...STONES },
  leaves: { roll: 0.45, tone: 0.5, setts: 0, crunch: 0.35, squeal: 0, ...STONES },
  // Loose, porous sand gives way under the tread and soaks up its noise: a soft, dark roll and no squeal. What a sliding or
  // spinning tyre throws up is a spray of fine grains, three times as dense as the kit's and so too many to tell apart, in
  // a band an octave under gravel's with its top cut: a low hiss, not a crunch. TUNED by rendering, no recording measured.
  sand: {
    roll: 0.5,
    tone: 0.35,
    setts: 0,
    crunch: 0.7,
    squeal: 0,
    grainHz: 900,
    grainTop: 1600,
    density: 3,
    rolling: 0.15,
    spray: 0,
    hiss: 0,
  },
} as const satisfies Record<Surface, Ground>

/**
 * Snow lying over any ground: it buries the setts and soaks up the tread's noise, a dull, dark roll (as in sand), and crunches as
 * the tread packs it and throws it up, in a soft band at 1500 Hz with nothing over 4 kHz (the footsteps' snow). A slide on it does
 * not squeal. Tuned by rendering to cars passing on dry snow-covered asphalt, 4.5 dB(A) under dry asphalt at 50 km/h and 1.7 at
 * 90 (Danilevičius et al. 2023, Transport 38:1, whole cars at 7.5 m): a Panda's tyres play 4.1 under at 50 km/h, 3.5 at 70, 2.3 at
 * 90 and 2.6 at 130 (three medians of five renders, ±0.4 dB).
 */
const SNOW: Ground = {
  roll: 0.42,
  tone: 0.4,
  setts: 0,
  crunch: 0.6,
  rolling: 0.15,
  spray: 0.46,
  squeal: 0,
  hiss: 0,
  grainHz: 1500,
  grainTop: 4000,
  density: 2,
}

/** `surface` under a snow cover `snow` (0…1): its own sound blended toward the snow's; exactly its own with none. */
const groundOf = (surface: Surface, snow: number): Ground => {
  const bare: Ground = GROUND[surface]
  if (snow === 0) return bare
  const mix = (key: keyof Ground) => bare[key] + (SNOW[key] - bare[key]) * snow
  return Object.fromEntries(Object.keys(SNOW).map((key) => [key, mix(key as keyof Ground)])) as {
    [K in keyof Ground]: number
  }
}

/** The squeal's two tones, Hz. */
const SQUEAL = [980, 1460] as const
/**
 * Layer gains, calibrated by offline renders (the narrow squeal bands pass about 1/9 of the noise):
 * the loudest intended case, a full slide at the Giulia's top speed (40 m/s, skid 1 at 12 m/s, asphalt),
 * peaks near 0.5 (the director's tyres level). Louder by nature, the truck sliding at its top
 * speed (20 m/s) and cobbles at 40 m/s (the setts' rumble adds crest) peak up to 4 dB higher.
 */
const ROLL = 0.37,
  SQUEAL_GAIN = 6.75,
  CRUNCH = 1.15
/**
 * How the snow a rolling tread throws up grows with speed: as its cube up to 90 km/h, steeper than the roll's 1.5 power, so a fast
 * car nears dry asphalt as measured (Danilevičius et al. 2023, cars at 50–91 km/h); past it as the roll does, no nearer.
 */
const SPRAY = { power: 3, top: 90 } as const
/** Light tyres relative to heavy ones (−6 dB). */
const LIGHT = 0.5
/**
 * The water film's hiss: white noise between `from` and `to` Hz, at `gain` × the rolling layer's level at the same speed on a
 * fully wet road. It falls against the roll as a car speeds up, as on real roads (Harmonoise D09 §5.5 and §6.10.6: up to about
 * 4 dB(A), most over 2 kHz, for a car most at low speed), because the roll grows brighter as it speeds up and the hiss does not.
 * Calibrated by the layers' A-weighted spectra (tyres.test.ts): a Panda on a fully wet road measures 4.3 dB(A) over dry at 30 km/h,
 * 3.4 at 50 and 2.6 at 100, 95 % of it over 2 kHz; Freitas et al. (2009) measured 4 on a motorway. A heavy tyre hisses as loud as
 * a light one, over a roll 6 dB louder, so a truck gains 2.6 dB(A) at 30 km/h, 1.7 at 50 and 1.1 at 100, 40–60 % of a car's:
 * Freitas et al. measured trucks passing on a wet road gain 7–67 % of what cars did (tyres.test.ts).
 */
export const HISS = { from: 2000, to: 10000, gain: 0.45 } as const

/** Where every param of a tyre graph heads. */
interface TyreTargets {
  readonly roll: number
  readonly rollHz: number
  /** Sett rumble rate, Hz, and depth (gain units). */
  readonly settHz: number
  readonly setts: number
  readonly squeal: number
  /** Squeal pitch factor on the two tones. */
  readonly pitch: number
  readonly crunch: number
  /** The crunch's band centre and lowpass, Hz, and its grain playback rate: grain density follows speed. */
  readonly grainHz: number
  readonly grainTop: number
  readonly grains: number
  /** The water film's hiss (gain units). */
  readonly hiss: number
}

/**
 * The tyre law. Rolling follows the speed over the ground; the slide is the sim's skid, how far past
 * their grip the tyres are, faded in as they slide from 0.5 to 2.5 m/s (TUNED: a creep barely past
 * grip does not squeal), so wheelspin standing still and a locked wheel in a straight line squeal too. The ground's wetness
 * hisses (`HISS`) and its snow cover blends the surface's sound toward the snow's.
 */
export const tyreTargets = (sound: TyreSound): TyreTargets => {
  const ground = groundOf(sound.surface, unit(sound.snow)),
    speed = Math.max(0, sound.speed),
    kmh = speed * 3.6,
    size = sound.heavy ? 1 : LIGHT
  const slide = unit(sound.skid) * smoothstep(0.5, 2.5, sound.slip)
  // Multiplied in this order: another changes the last bit, and the dry tyres are pinned sample for sample (tyres.test.ts).
  const roll = ROLL * size * ground.roll * (kmh / 70) ** 1.5
  return {
    roll,
    rollHz: Math.min(3000, 250 + 25 * kmh) * ground.tone * (sound.heavy ? 0.6 : 1),
    settHz: Math.max(1, speed / 0.14),
    setts: ground.setts * roll,
    squeal: SQUEAL_GAIN * size * ground.squeal * slide,
    pitch: (1 + 0.15 * (slide - 0.2)) * (sound.heavy ? 0.8 : 1),
    crunch:
      CRUNCH *
      size *
      ground.crunch *
      (ground.rolling * Math.min(1, kmh / 40) +
        ground.spray *
          (Math.min(kmh, SPRAY.top) / 70) ** SPRAY.power *
          Math.max(1, kmh / SPRAY.top) ** 1.5 +
        0.8 * slide),
    grainHz: ground.grainHz,
    grainTop: ground.grainTop,
    grains: ground.density * (0.5 + Math.min(1.5, kmh / 50) + 0.5 * slide),
    hiss: HISS.gain * ground.hiss * unit(sound.wet) * ROLL * LIGHT * (kmh / 70) ** 1.5,
  }
}

/** Tyres on the ground under one vehicle. */
export const tyres: VoiceFactory<TyreSound> = (io) => {
  const { ctx, kit } = io,
    output = new GainNode(ctx, { gain: 1 })
  output.connect(io.out)
  const pink = loop(ctx, kit.pink),
    rollLp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 400 }),
    roll = new GainNode(ctx, { gain: 0 })
  pink.connect(rollLp).connect(roll).connect(output)
  const setts = new OscillatorNode(ctx, { type: "triangle", frequency: 50 }),
    settDepth = new GainNode(ctx, { gain: 0 })
  setts.connect(settDepth).connect(roll.gain)
  const white = loop(ctx, kit.white),
    squeal = new GainNode(ctx, { gain: 0 })
  const bands = SQUEAL.map((frequency, i) => {
    const band = new BiquadFilterNode(ctx, { type: "bandpass", frequency, Q: i === 0 ? 45 : 35 })
    io.cents.connect(band.detune)
    white.connect(band).connect(squeal)
    return band
  })
  squeal.connect(output)
  // The water film's hiss, from the squeal's white noise: a new loop would draw its start, shifting every draw after it.
  const hissHp = new BiquadFilterNode(ctx, { type: "highpass", frequency: HISS.from }),
    hissLp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: HISS.to }),
    hiss = new GainNode(ctx, { gain: 0 })
  white.connect(hissHp).connect(hissLp).connect(hiss).connect(output)
  const grainBand = new BiquadFilterNode(ctx, { type: "bandpass", frequency: 1800, Q: 0.7 }),
    nyquist = ctx.sampleRate / 2,
    grainLp = new BiquadFilterNode(ctx, { type: "lowpass", frequency: nyquist }),
    grains = shuffled(ctx, kit.crackle, grainBand, 1, io.cents),
    crunch = new GainNode(ctx, { gain: 0 })
  grainBand.connect(grainLp).connect(crunch).connect(output)
  for (const source of [pink, white]) io.cents.connect(source.detune)
  setts.start()

  let first = true
  return {
    update: (sound, now) => {
      const t = tyreTargets(sound),
        jump = first
      first = false
      glide(roll.gain, t.roll, now, false)
      glide(rollLp.frequency, t.rollHz, now, jump)
      glide(setts.frequency, t.settHz, now, jump)
      glide(settDepth.gain, t.setts, now, false)
      glide(squeal.gain, t.squeal, now, false, 0.03)
      bands.forEach((band, i) => glide(band.frequency, SQUEAL[i]! * t.pitch, now, jump, 0.1))
      glide(crunch.gain, t.crunch, now, false)
      glide(grainBand.frequency, t.grainHz, now, jump)
      glide(grainLp.frequency, Math.min(t.grainTop, nyquist), now, jump)
      glide(grains.rate, t.grains, now, jump)
      glide(hiss.gain, t.hiss, now, false)
      grains.update(now)
    },
    stop: (now) => fadeOut(output, [pink, white, grains.control, setts], now),
  }
}
