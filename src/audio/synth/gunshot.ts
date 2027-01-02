import type { Gun } from "../../sim/guns.ts"
/**
 * Gunshots: recorded dry takes (audio/samples/), a gun's takes levelled against each other, played
 * once each with a little variation in pitch and level so that a burst does not sound like one file
 * looped. An automatic gun has one take, so that it sounds like one gun from round to round, whose
 * rounds differ a little in pitch, level and the balance of lows and highs. Distance, travel delay, echoes and reverb are the director's and the mixer's, as for every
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

/** How many takes each gun has (`GUN_TAKES`); an automatic one with a single take plays it every round. */
export const TAKES = {
  basco92: 4,
  pitone: 3,
  basco12: 1,
  schietti12: 4,
  kalinka47: 1,
  dragone: 3,
  barile50: 4,
  motosega42: 4,
  razzo7: 4,
} as const satisfies Record<Gun, number>

/**
 * How far a round strays from its take, either way: the share of the playback rate (`pitch`), dB of level (`db`), and dB between
 * the highs and the lows (`tilt`). TUNED. A single take's rounds stray less in pitch and level, and in their balance too.
 */
const STRAY = {
  several: { pitch: 0.03, db: 1.5, tilt: 0 },
  one: { pitch: 0.01, db: 0.7, tilt: 1.5 },
} as const
/** The frequency the balance tilts round, Hz. */
const TILTS_AT = 1500
/** A gun's takes are matched by their RMS over this long from their start, s: the blast, not the tail. */
const MATCHED = 0.1
/** The loudest of a gun's levelled takes peaks here: the nominal peak the level table counts from. */
const NOMINAL = 0.5

/** Picks gunshots: a take other than the gun's last one where it has another, and how the round strays from it, drawn from `random`. */
export const makeGunshots = () => {
  const last = new Map<Gun, number>()
  return (gun: Gun, random: () => number): Gunshot => {
    const takes = TAKES[gun],
      before = last.get(gun),
      take =
        before === undefined
          ? Math.floor(random() * takes)
          : (before + 1 + Math.floor(random() * (takes - 1))) % takes,
      stray = takes === 1 ? STRAY.one : STRAY.several,
      either = (most: number) => most * (2 * random() - 1)
    last.set(gun, take)
    return {
      kind: "gunshot",
      gun,
      take,
      pitch: 1 + either(stray.pitch),
      db: either(stray.db),
      tilt: stray.tilt === 0 ? 0 : either(stray.tilt),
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
    play: ({ ctx, out }, { gun, take, pitch, db, tilt }, when) => {
      const found = loaded.get(gun)?.[take]
      if (found === undefined) return when
      const source = new AudioBufferSourceNode(ctx, {
        buffer: found.buffer,
        playbackRate: pitch,
      })
      const level = new GainNode(ctx, { gain: found.gain * dbToGain(db) })
      // A shelf over `TILTS_AT`: the highs up or down against the lows.
      const shelf =
        tilt === 0
          ? undefined
          : new BiquadFilterNode(ctx, { type: "highshelf", frequency: TILTS_AT, gain: tilt })
      if (shelf === undefined) source.connect(level)
      else source.connect(shelf).connect(level)
      level.connect(out)
      source.start(when)
      return when + found.buffer.duration / pitch
    },
  }
}
