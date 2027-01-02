import type { Gun } from "../../sim/guns.ts"
/**
 * Gunshots: recorded dry takes (audio/samples/), a gun's takes levelled against each other, played
 * once each with a little variation in pitch and level so that a burst does not sound like one file
 * looped. Distance, travel delay, echoes and reverb are the director's and the mixer's, as for every
 * one-shot. The takes load when the speaker starts (`prepare`); a shot before they have is silent, as
 * a late one would be worse.
 *
 * @module audio/synth/gunshot
 */
import { dbToGain } from "../acoustics.ts"
import type { OneShot, Shot } from "../types.ts"

type Gunshot = Extract<OneShot, { readonly kind: "gunshot" }>

/** Each gun's takes, as URLs: none for a gun (or a build) without them, which stays silent. */
export type GunTakes = Partial<Record<Gun, ReadonlyArray<string>>>

/** Takes of every gun. */
export const TAKES = 4
/** A shot's pitch and level stray this far from its take's, either way: a share of the playback rate, and dB (TUNED). */
const STRAY = { pitch: 0.03, db: 1.5 } as const
/** Less for the two automatic guns whose rounds would else sound like several: what their bursts were chosen at, by ear. */
const NARROW: Partial<Record<Gun, { readonly pitch: number; readonly db: number }>> = {
  basco12: { pitch: 0.015, db: 1 },
  kalinka47: { pitch: 0.015, db: 1 },
}
/** A gun's takes are matched by their RMS over this long from their start, s: the blast, not the tail. */
const MATCHED = 0.1
/** The loudest of a gun's levelled takes peaks here: the nominal peak the level table counts from. */
const NOMINAL = 0.5

/** Picks gunshots: a take other than the gun's last one, and its pitch and level, drawn from `random`. */
export const makeGunshots = () => {
  const last = new Map<Gun, number>()
  return (gun: Gun, random: () => number): Gunshot => {
    const before = last.get(gun),
      take =
        before === undefined
          ? Math.floor(random() * TAKES)
          : (before + 1 + Math.floor(random() * (TAKES - 1))) % TAKES,
      stray = NARROW[gun] ?? STRAY
    last.set(gun, take)
    return {
      kind: "gunshot",
      gun,
      take,
      pitch: 1 + stray.pitch * (2 * random() - 1),
      db: stray.db * (2 * random() - 1),
    }
  }
}

/** The gain of each of one gun's `takes` at `rate` Hz: their starts as loud as each other, the loudest peak `NOMINAL`. */
export const takeGains = (
  takes: ReadonlyArray<Float32Array>,
  rate: number,
): ReadonlyArray<number> => {
  const measured = takes.map((samples) => {
    const start = Math.min(samples.length, Math.round(MATCHED * rate))
    let energy = 0,
      peak = 0
    for (let i = 0; i < samples.length; i++) {
      const v = samples[i]!
      if (i < start) energy += v * v
      peak = Math.max(peak, Math.abs(v))
    }
    return { rms: Math.sqrt(energy / start), peak }
  })
  // Each matched to the same RMS, then all scaled by one factor.
  const scale = NOMINAL / Math.max(...measured.map(({ rms, peak }) => peak / rms))
  return measured.map(({ rms }) => scale / rms)
}

/** The gunshot synth playing `takes`. */
export const gunshot = (takes: GunTakes): Shot<Gunshot> => {
  const loaded = new Map<
    Gun,
    ReadonlyArray<{ readonly buffer: AudioBuffer; readonly gain: number }>
  >()
  const load = async (ctx: BaseAudioContext, url: string): Promise<AudioBuffer> => {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`)
    return ctx.decodeAudioData(await response.arrayBuffer())
  }
  return {
    // A gun whose files fail to load is silent, and the others still sound.
    prepare: async (ctx) => {
      await Promise.all(
        (Object.entries(takes) as Array<[Gun, ReadonlyArray<string>]>).map(async ([gun, urls]) => {
          try {
            const buffers = await Promise.all(urls.map((url) => load(ctx, url)))
            const gains = takeGains(
              buffers.map((buffer) => buffer.getChannelData(0)),
              ctx.sampleRate,
            )
            loaded.set(
              gun,
              buffers.map((buffer, i) => ({ buffer, gain: gains[i]! })),
            )
          } catch (error) {
            console.error(`audio: the ${gun}'s takes failed to load`, error)
          }
        }),
      )
    },
    play: ({ ctx, out }, { gun, take, pitch, db }, when) => {
      const found = loaded.get(gun)?.[take]
      if (found === undefined) return when
      const source = new AudioBufferSourceNode(ctx, {
        buffer: found.buffer,
        playbackRate: pitch,
      })
      source.connect(new GainNode(ctx, { gain: found.gain * dbToGain(db) })).connect(out)
      source.start(when)
      return when + found.buffer.duration / pitch
    },
  }
}
