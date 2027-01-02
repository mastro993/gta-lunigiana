/**
 * How the audition page (lab.ts) hears a sound: its calibration (director/levels.ts) through the
 * director's acoustic chain (director/hearing.ts), over flat ground with nothing in the way, in the
 * place picked (`PLACES`), where a tunnel's bore takes what it takes in the game.
 *
 * @module audio/lab-heard
 */
import { TRAIN_MODELS, trainLength } from "../sim/rail/models.ts"
import { screenAxes } from "../sim/view.ts"
import {
  absorptionAt,
  AMBIENT_DB,
  type Cabin,
  dbToGain,
  EAR_HEIGHT,
  spreading,
} from "./acoustics.ts"
import { CLEAR, hear, type Hearing } from "./director/hearing.ts"
import {
  BEDS,
  ENGINE,
  GUNSHOT,
  type Level,
  LEVELS,
  OWL,
  OWN_ENGINE_DB,
  rainDb,
  ROLLING,
  roofDb,
  speechLevel,
  WATER_R_MIN,
  windDb,
} from "./director/levels.ts"
import { BORE_DB } from "./director/ways.ts"
import { type PlaceName, PLACES } from "./lab-forms.ts"
import type { Sound } from "./lab-render.ts"
import { animalQuiet } from "./synth/animals.ts"
import { breakQuiet } from "./synth/breaks.ts"
import { cicadasQuiet } from "./synth/cicadas.ts"
import { crashQuiet } from "./synth/crash/index.ts"
import { engineQuiet } from "./synth/engine.ts"
import { clunkQuiet } from "./synth/impacts.ts"
import { brakesQuiet, curveSquealQuiet, railsQuiet } from "./synth/rail.ts"
import { rainQuiet } from "./synth/rain.ts"
import { IN_CLOUD, thunderQuiet } from "./synth/thunder.ts"
import type { Continuous, OneShot } from "./types.ts"

type WaterBody = Extract<Continuous, { readonly kind: "water" }>["body"]

/** The screen axes on the ground, with the view in its home seat. */
const { right: SCREEN_RIGHT, up: SCREEN_UP } = screenAxes(0)

// ponytail: water as a point source: the river (the Lucido) and the stream (a 4 m one) at their 2 m bank level + 6 dB, the fountain at
// its 1 m level; the director takes each body's line-source level at the listener from places.
const WATER_DB = { fountain: 65, stream: 61, river: 76 } as const satisfies Record<
  WaterBody,
  number
>

/**
 * A source's calibration; `wet` marks one heard at the ears, with the director's reverb send for it (none); `under`, a bed
 * whose voice plays that many dB under its nominal by itself, which its gain gives back (world.ts); `quiet`, an engine, crash
 * or clunk that plays that many dB under its nominal, which masking counts (vehicles.ts).
 */
type Calibration = Level & {
  readonly wet?: number
  readonly under?: number
  readonly quiet?: number
}

/** How far a thunder is heard from, m: its strike point, or an in-cloud flash's start, by ears `ears` m over the ground under it. */
const rangeOf = (sound: Extract<OneShot, { readonly kind: "thunder" }>): number =>
  Math.hypot(sound.distance, (sound.bolt ? 0 : IN_CLOUD) - sound.ears)

/** A train's wheels heard broadside from `r` m: the line source of its whole length, as a point source's level re 1 m. */
const rollingAt = (r: number): number => {
  const d = Math.max(1, r),
    theta = 2 * Math.atan(trainLength(TRAIN_MODELS[0]) / 2 / d)
  return ROLLING.lw + 10 * Math.log10(theta / (4 * Math.PI * d)) + spreading(r, ROLLING.rMin)
}

/** `sound`'s calibration from `r` m: the beds and the own engine and the roof's drumming (from the driver's seat, through no cabin) sound at the ears. */
const sourceOf = (sound: Sound, r: number): Calibration =>
  sound.kind === "engine"
    ? sound.inside
      ? { db: OWN_ENGINE_DB, rMin: 1, wet: 0 }
      : {
          ...ENGINE[sound.model],
          quiet: engineQuiet(sound.model, sound.rpm, sound.load, sound.damage),
        }
    : sound.kind === "crash"
      ? { ...LEVELS.crash, quiet: crashQuiet(sound) }
      : sound.kind === "clunk"
        ? { ...LEVELS.clunk, quiet: clunkQuiet(sound.speed) }
        : sound.kind === "break"
          ? { ...LEVELS.break, quiet: breakQuiet(sound.speed) }
          : sound.kind === "talk" || sound.kind === "yell"
            ? speechLevel(sound.kind, sound.speaker)
            : sound.kind === "meow"
              ? { ...LEVELS.meow, quiet: animalQuiet(sound) }
              : sound.kind === "water"
                ? { db: WATER_DB[sound.body], rMin: WATER_R_MIN }
                : sound.kind === "wind"
                  ? {
                      db: windDb(sound.strength),
                      rMin: 1,
                      wet: 0,
                      under: BEDS.wind - windDb(sound.strength),
                    }
                  : sound.kind === "crickets"
                    ? { db: BEDS.crickets, rMin: 1, wet: 0 }
                    : sound.kind === "cicadas"
                      ? {
                          db: BEDS.cicadas - cicadasQuiet(sound.density),
                          rMin: 1,
                          wet: 0,
                          under: cicadasQuiet(sound.density),
                        }
                      : sound.kind === "rain"
                        ? { db: rainDb(sound.rate), rMin: 1, wet: 0, under: rainQuiet(sound.rate) }
                        : sound.kind === "roof"
                          ? {
                              db: roofDb(sound.rate),
                              rMin: 1,
                              wet: 0,
                              under: rainQuiet(sound.rate),
                            }
                          : sound.kind === "thunder"
                            ? { ...LEVELS.thunder, quiet: thunderQuiet(rangeOf(sound)) }
                            : sound.kind === "rails"
                              ? { db: rollingAt(r), rMin: ROLLING.rMin, quiet: railsQuiet(sound.v) }
                              : sound.kind === "brakes"
                                ? { ...LEVELS.brakes, quiet: brakesQuiet(sound) }
                                : sound.kind === "curveSqueal"
                                  ? { ...LEVELS.curveSqueal, quiet: curveSquealQuiet(sound) }
                                  : sound.kind === "gunshot"
                                    ? GUNSHOT[sound.gun]
                                    : sound.kind === "bird" && sound.species === "owl"
                                      ? OWL
                                      : LEVELS[sound.kind]

/** The listener's side of the page's controls: the source `r` m away towards `side` (−1 screen-left … 1 screen-right), their cabin and place. */
export interface Where {
  readonly r: number
  readonly side: number
  readonly cabin: Cabin | undefined
  readonly place: PlaceName
}

/** Still ears over open, flat ground in air at 15 °C; sources stand at the same height, so `r` is the distance. */
export const EARS = {
  x: 0,
  y: 0,
  z: EAR_HEIGHT,
  vx: 0,
  vy: 0,
  right: SCREEN_RIGHT,
  absorption: absorptionAt(15),
} as const

/** How `sound` reaches the listener at `where`, and its calibration: uncapped, as a one-shot's echoes are worked out from it. */
export const heard = (
  sound: Sound,
  where: Where,
): { readonly hearing: Hearing; readonly source: Calibration } => {
  const source = sourceOf(sound, where.r),
    thunder = sound.kind === "thunder" ? rangeOf(sound) : undefined
  const r = thunder ?? (source.wet === undefined ? where.r : 0),
    ahead = Math.sqrt(1 - where.side * where.side)
  const at = {
    x: r * (where.side * SCREEN_RIGHT.x + ahead * SCREEN_UP.x),
    y: r * (where.side * SCREEN_RIGHT.y + ahead * SCREEN_UP.y),
    z: EAR_HEIGHT,
  }
  // The game plays the listener's own engine and the roof's drumming through no cabin (the synths make their own).
  const own = (sound.kind === "engine" && sound.inside) || sound.kind === "roof"
  const hearing = hear({
    ears: EARS,
    source: at,
    db: source.db,
    rMin: source.rMin,
    height: EAR_HEIGHT,
    aloft: source.aloft,
    quiet: source.quiet,
    between: CLEAR,
    ambient: AMBIENT_DB,
    street: PLACES[where.place].street,
    // A bore takes its share of every metre (director/ways.ts); thunder does not come along it.
    loss: thunder === undefined ? BORE_DB * r * PLACES[where.place].bore : 0,
    cabin: own ? undefined : where.cabin,
  })
  // Uncapped: the echoes keep the way's own level, and `capped` holds the direct sound down as the director does. Thunder's air
  // is in its render, so only the cabin closes it.
  const placement = {
    ...hearing.placement,
    gain: hearing.placement.gain * dbToGain(source.under ?? 0),
    cutoff: thunder === undefined ? hearing.placement.cutoff : (where.cabin?.cutoff ?? 20000),
    wet: source.wet ?? hearing.placement.wet,
  }
  return {
    hearing: { ...hearing, placement, delay: thunder === undefined ? hearing.delay : 0 },
    source,
  }
}
