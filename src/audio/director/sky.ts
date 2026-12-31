/**
 * How the time of day and the weather at the ears move the valley's sounds, as plain laws the
 * world part applies: the masking floor falls from the rural day's to the night's as dusk ends;
 * songbirds sing by the sun (a dawn chorus before sunrise, a last round at dusk, nothing at night)
 * and fall quiet in rain; the tawny owl calls once it is dark; the ash cicadas sing on hot, sunny,
 * still summer days on low ground, and the tree crickets take over from them at dusk, until dawn,
 * from July into autumn; the wind blows as much harder as the weather's does, in its gusts; and rain
 * is heard as a bed outside and as the roof's drumming inside a car, both kept out deep in a road
 * tunnel and the bed fainter under a wide deck. Under the defaults the director's tests use (a 10:10
 * sun 22° up, dry, the usual wind) each law but the insects' is the identity, so the day sounds as it
 * did before the weather.
 *
 * @module audio/director/sky
 */
import type { WeatherValue } from "../../sim/schema.ts"
import { civilFromDays, daysFromCivil } from "../../sim/sky/calendar.ts"
import { AMBIENT_DB, CABIN, dbToGain, gainToDb, mixGain, NIGHT_DB, sumDb } from "../acoustics.ts"
import { smoothstep } from "../buffers.ts"
import { unit } from "../synth/graph.ts"
import { rainQuiet } from "../synth/rain.ts"
import type { CabinModel } from "../types.ts"
import type { Hearing } from "./hearing.ts"
import { rainDb, roofDb, SHELTER } from "./levels.ts"

/** The masking floor at its stillest, dB(A), with the sun `sun`° up: the rural day's, down to the night's as dusk ends (0° … −10°). */
export const floorDb = (sun: number): number =>
  NIGHT_DB + (AMBIENT_DB - NIGHT_DB) * smoothstep(-10, 0, sun)

/** The dawn chorus at its fullest (from just before sunrise to 5° up) is this many times the day's song; dusk's last round, `DUSK`. */
const DAWN = 1.5,
  DUSK = 0.3

/**
 * How busy the songbirds are, × the day's: with the sun `sun`° up in the `morning` (or the afternoon), in `rain` mm/h. Robins
 * start at −7°, the rest by −3°, all at their loudest from −1° to +5° and back to the day's by +15° (Thomas et al. 2002); at dusk a
 * last round of calls, all roosting under −6°; heavy rain silences them.
 */
export const birdActivity = (sun: number, morning: boolean, rain: number): number => {
  const awake = morning ? smoothstep(-8, -3, sun) : smoothstep(-6, -1, sun)
  const chorus = morning
    ? DAWN * smoothstep(-5, -1, sun) * (1 - smoothstep(5, 15, sun))
    : DUSK * smoothstep(-3, 1, sun) * (1 - smoothstep(3, 8, sun))
  return awake * (1 + chorus) * (1 - smoothstep(0.5, 8, rain))
}

/** How busy the tawny owls are, 0…1: from 10–20 minutes after sunset (the sun 2–6° under) until as long before sunrise, silent in heavy rain. */
export const owlActivity = (sun: number, rain: number): number =>
  (1 - smoothstep(-6, -2, sun)) * (1 - smoothstep(0.5, 4, rain))

/** A season's course, each a month and day: singing starts after `first`, is at its fullest from `full` to `fading`, and is over by `last`. */
interface Season {
  readonly first: readonly [number, number]
  readonly full: readonly [number, number]
  readonly fading: readonly [number, number]
  readonly last: readonly [number, number]
}

/** How far into `season` the Rome calendar day `day` (days since 1 January 1970) is, 0…1: 0 out of it, 1 at its fullest. */
const inSeason = (season: Season, day: number): number => {
  const { year } = civilFromDays(day),
    on = ([month, date]: readonly [number, number]) => daysFromCivil(year, month, date)
  return (
    smoothstep(on(season.first), on(season.full), day) *
    (1 - smoothstep(on(season.fading), on(season.last), day))
  )
}

/**
 * When the tree crickets (*Oecanthus pellucens*) sing: adults from late June, most of them in August and September, the last to
 * the end of October and a few later (France's and Switzerland's records; Thuringia's to mid-October, one in late November).
 */
const CRICKET_SEASON = {
  first: [6, 25],
  full: [8, 1],
  fading: [10, 1],
  last: [11, 10],
} as const satisfies Season

/**
 * How full the tree crickets' chorus is, 0…1, on the Rome calendar day `day` with the sun `sun`° up: in their season, by the
 * light alone (Pfeifer 2001), so none by day, the first as the sun nears the horizon (2° up; first songs were noted from 7° up to
 * 2° under), all of them once it is 5° under and all night, and at dawn the same way back.
 */
export const cricketActivity = (day: number, sun: number): number =>
  inSeason(CRICKET_SEASON, day) * (1 - smoothstep(-5, 2, sun))

/**
 * When the ash cicadas sing in Tuscany: from the first songs (5 June) to a full chorus (1 July), and from 20 August thinning to
 * the last (15 September), month and day (the Maremma's first and last song over ten years, 5–10 June and 8–15 September).
 */
const CICADA_SEASON = {
  first: [6, 5],
  full: [7, 1],
  fading: [8, 20],
  last: [9, 15],
} as const satisfies Season
/**
 * The air they start singing in, °C: by day from `day`, with the sun down from `dusk` (Madrid, 2018–2024: 24.8 on average,
 * 20.2–27.2), the chorus full `full` °C warmer; the sun under `night`° stills them. A wind from `calm` to `gale` m/s quiets them (none
 * sang in a wind over 30 km/h), as the ground from `low` to `high` m a.s.l. (a lowland species, in Lunigiana's olives and oaks), as
 * rain does past a drizzle, and a full cloud cover thins them to `overcast` of the clear sky's chorus.
 */
const CICADA_AIR = {
  day: 23,
  dusk: 25,
  full: 4,
  night: -6,
  calm: 5,
  gale: 8,
  low: 500,
  high: 700,
  overcast: 0.25,
} as const

/** What the cicadas' chorus answers to at the ears. */
export interface CicadaWeather {
  /** The Rome calendar day (days since 1 January 1970 there) and the sun's elevation, degrees. */
  readonly day: number
  readonly sun: number
  readonly celsius: number
  /** The sky's cloud cover 0…1, the rain falling, mm/h, and the wind, m/s. */
  readonly cloud: number
  readonly rain: number
  readonly wind: number
  /** The ground's height, m a.s.l. */
  readonly altitude: number
}

/**
 * How full the ash cicadas' chorus is, 0…1, where trees stand: in their season, in hot sunny air, still and dry, on low ground.
 * Each condition thins it smoothly, so a cloud or a cooling evening thins the chorus rather than stopping it at once.
 */
export const cicadaActivity = (at: CicadaWeather): number => {
  const { day, dusk, full, night, calm, gale, low, high, overcast } = CICADA_AIR,
    onset = dusk - (dusk - day) * smoothstep(0, 10, at.sun)
  return (
    inSeason(CICADA_SEASON, at.day) *
    smoothstep(onset, onset + full, at.celsius) *
    smoothstep(night, 0, at.sun) *
    (1 - (1 - overcast) * smoothstep(0.3, 1, at.cloud)) *
    (1 - smoothstep(0, RAINING, at.rain)) *
    (1 - smoothstep(calm, gale, at.wind)) *
    (1 - smoothstep(low, high, at.altitude))
  )
}

/** The low-ground wind the wind's law was tuned for, m/s at 10 m: a cloudy day's, a little over the weather's mean (2.5 m/s in October on the shipped map, 2.4–2.8 by month). */
export const USUAL_WIND = 3

/** How much harder than usual `weather` blows: its low-ground wind over `USUAL_WIND` (the wind's strength scales with speed, level with its square). */
export const windFactor = (weather: Pick<WeatherValue, "wind">): number =>
  Math.max(0, weather.wind) / USUAL_WIND

/** The wind voice's gustiness from the weather's gust factor (peak over mean): 1.5, open ground's, is the valley's usual (`VALLEY_GUSTS`), 2 and over squalls. */
export const gustsOf = (weather: Pick<WeatherValue, "gust">): number => unit(weather.gust - 1)

/** Rain lighter than this (mm/h) is a drizzle too fine to hear: no bed. */
export const RAINING = 0.1

/**
 * What keeps the weather off the ears: `open`, the share of the weather outside a road tunnel's bore lets in (1 out of one, 0 deep
 * in it), and `cover`, how far under a wide bridge deck they stand (0 in the open, 1 where the ground round them is dry).
 */
export interface Shelter {
  readonly open: number
  readonly cover: number
}

/** How many dB `shelter` takes off the rain bed (a deck's `SHELTER.rain` at full cover), and off the roof's drumming (none under a deck). */
export const rainLoss = ({ open, cover }: Shelter): number => -gainToDb(open) + SHELTER.rain * cover
const roofLoss = ({ open, cover }: Shelter): number => -gainToDb(open * (1 - cover))

/** The rain at `rate` mm/h as heard at the ears under `shelter`, dB(A): the bed outside, or the bed through `inside`'s cabin and the drumming on its roof. */
export const rainHeard = (
  rate: number,
  inside: CabinModel | undefined,
  shelter: Shelter,
): number =>
  rate < RAINING
    ? -Infinity
    : inside === undefined
      ? rainDb(rate) - rainLoss(shelter)
      : sumDb([
          rainDb(rate) - CABIN[inside].loss - rainLoss(shelter),
          roofDb(rate) - roofLoss(shelter),
        ])

/** Rain at `rate` mm/h drumming on the roof of the car the listener sits in under `shelter`: at the seat, centred, through no cabin (the roof radiates inside), like the own engine. */
export const roofHearing = (rate: number, shelter: Shelter): Hearing => ({
  placement: {
    gain: mixGain(roofDb(rate), roofLoss(shelter)) * dbToGain(rainQuiet(rate)),
    pan: 0,
    cutoff: 20000,
    cents: 0,
    wet: 0,
  },
  level: roofDb(rate) - roofLoss(shelter),
  audible: true,
  r: 0,
  delay: 0,
})
