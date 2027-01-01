/**
 * One frame of the director, shared by its vehicle, people, talk, animal, world and thunder parts:
 * the listener's ears and surroundings (the weather there too), where things stand (`groundAt`), the way from any
 * source to them (`path`, with the ground under it, its snow, and its obstacles, cached per key), and
 * the frame's requests. One-shots play at once (a crash, an explosion or thunder no louder than its
 * `MOST_DB`), loud ones with their echoes off rock faces, and can be cut short (`stop`); continuous
 * voices are offered (`hold`, a horn, siren or curve's squeal no louder than its `MOST_DB` either) and `commit`
 * keeps the loudest of each kind up to its cap.
 *
 * @module audio/director/frame
 */
import type { Conditions } from "../../sim/sky/local.ts"
import {
  airCutoff,
  airLoss,
  audibility,
  CABIN,
  dbToGain,
  gainToDb,
  panOf,
  SPEED_OF_SOUND,
  spreading,
} from "../acoustics.ts"
import { terrainAt } from "../ground.ts"
import type { Echo } from "../places.ts"
import { type Buried, buriedAt } from "../places/bores.ts"
import type { CabinModel, Continuous, Heard, OneShot, Placement, Speaker } from "../types.ts"
import { type Ears, hear, type Hearing, SILENT, type Source } from "./hearing.ts"
import { CAPS, ECHO_MIN_DB, echoes, KEEP_DB, LEVELS, type Level, MOST_DB } from "./levels.ts"
import type { Occluder } from "./occluder.ts"
import type { Passing } from "./passing.ts"
import { makeWays } from "./ways.ts"

export { groundAt } from "../ground.ts"

/**
 * How a path is heard: Doppler-shifted (vehicles), through the listener's `cabin` (unless false: their own car's crash, scrape,
 * doors), `quiet` dB under the nominal peak, `loss` dB more lost on the way (the crickets, out of a tunnel), and out of the
 * railway's tunnel the source is `buried` in (a train's; a road tunnel is found from where the source is).
 */
interface Way {
  readonly doppler?: boolean
  readonly cabin?: boolean
  readonly quiet?: number
  readonly loss?: number
  readonly buried?: Buried | undefined
}

/** What the director's parts see and do this frame. */
export interface Frame {
  readonly heard: Heard
  /** Speaker time, s, and the time since the last frame (0 while the audio is off or paused). */
  readonly now: number
  readonly dt: number
  /** The audio context exists: before it (behind the title card) every path is silent and nothing is played. */
  readonly live: boolean
  readonly ears: Ears
  /** The weather at the ears: the air's temperature, the rain and snow falling, the ground's wetness and snow cover. */
  readonly air: Conditions
  /** The model of the vehicle (or the train's cab) the listener sits in. */
  readonly inside: CabinModel | undefined
  /** The masking floor at the ears, dB(A). */
  readonly ambient: number
  /** How far the ears are into a tunnel's bore, by its reverb: 0 (outside) … 1. */
  readonly bore: number
  readonly random: () => number
  /** How `source` reaches the ears; `key` caches its obstacles (none for sounds of the listener's own car or body). */
  readonly path: (key: string | undefined, source: Source, level: Level, way?: Way) => Hearing
  /** Offers continuous voice `key` this frame (ignored when inaudible), no louder than its kind's `MOST_DB` over its `quiet`. */
  readonly hold: (key: string, sound: Continuous, at: Hearing) => void
  /** Renders a one-shot ahead of its play, at once when that comes `soon` (`Speaker.render`). */
  readonly render: (sound: OneShot, soon: boolean) => void
  /** Plays a one-shot `after` s past its travel time (ignored when inaudible). */
  readonly play: (sound: OneShot, at: Hearing, after?: number) => boolean
  /** Fades out what is left of one-shot `sound`, played earlier, and of its echoes. */
  readonly stop: (sound: OneShot) => void
}

/** A continuous voice offered this frame. */
export interface Offer {
  readonly key: string
  readonly sound: Continuous
  readonly at: Hearing
}

/** Everything a frame is made from. */
export interface Setup {
  readonly heard: Heard
  readonly now: number
  readonly dt: number
  /** The audio context exists: before, nothing is measured or played (state is still tracked). */
  readonly live: boolean
  readonly ears: Ears
  /** The railway tunnel the ears are in, in a train's cab. */
  readonly buried?: Buried | undefined
  readonly air: Conditions
  readonly inside: CabinModel | undefined
  readonly ambient: number
  readonly street: number
  readonly bore: number
  readonly random: () => number
  readonly occluder: Occluder
  readonly passing: Passing
  readonly echoes: ReadonlyArray<Echo>
  readonly speaker: Speaker
  /** Filled by `hold`, for `commit`. */
  readonly offers: Array<Offer>
}

/** Each capped kind's most over gain 1, dB. */
const MOST: Partial<Record<OneShot["kind"] | Continuous["kind"], number>> = MOST_DB

/**
 * `at` no louder than `kind`'s cap, over the `quiet` dB its voice plays under its nominal: a held voice that scales itself (a
 * curve's squeal) puts out its gain less that, so a gentle one keeps its level.
 */
const capped = (
  kind: OneShot["kind"] | Continuous["kind"],
  at: Placement,
  quiet = 0,
): Placement => {
  const most = MOST[kind]
  return most === undefined ? at : { ...at, gain: Math.min(at.gain, dbToGain(most + quiet)) }
}

/** A placement Web Audio accepts: a non-finite one would mute its kind for the session. */
const finite = (p: Placement): boolean =>
  Number.isFinite(p.gain + p.pan + p.cutoff + p.cents + p.wet)

/** This frame's view and requests. */
export const makeFrame = (setup: Setup): Frame => {
  const { ears, air, inside, ambient, street, speaker, occluder, passing, now } = setup
  const cabin = inside === undefined ? undefined : CABIN[inside],
    // The bore the ears are in.
    within = setup.buried ?? buriedAt(ears),
    ways = makeWays(ears, within, occluder, passing, now)
  const play = (sound: OneShot, at: Hearing, after = 0) => {
    const delay = at.delay + after
    if (!at.audible || !finite(at.placement) || !Number.isFinite(delay)) return false
    // The direct sound only: its echoes, far under it, keep the way's own level.
    speaker.play(sound, capped(sound.kind, at.placement), delay)
    if (!echoes(sound)) return true
    for (const echo of setup.echoes) {
      // The echo's extra way past the direct sound, the air taking its 1 kHz share on the way out and back, never closer
      // than `ECHO_MIN_DB` under it; in a street the facades hide all but the open share of the faces. It comes back from
      // outside, through the cabin a sound of the own car skipped.
      const shell = at.shell?.loss ?? 0,
        way = echo.delay * SPEED_OF_SOUND
      const extra =
        Math.max(
          ECHO_MIN_DB,
          echo.loss +
            airLoss(ears.absorption, 1000) * way -
            spreading(at.r, LEVELS[sound.kind].rMin),
        ) -
        gainToDb(1 - street) +
        shell
      if (audibility(at.level - extra, ambient) === 0) continue
      const placement = {
        gain: at.placement.gain * dbToGain(-extra),
        pan: panOf(echo.dx, echo.dy, ears.right),
        cutoff: Math.min(
          at.placement.cutoff,
          airCutoff(way, ears.absorption),
          at.shell?.cutoff ?? 20000,
        ),
        cents: 0,
        // The send is post-gain, and the cabin's loss is in the gain now.
        wet: at.placement.wet * dbToGain(shell),
      }
      if (finite(placement)) speaker.play(sound, placement, delay + echo.delay)
    }
    return true
  }
  return {
    heard: setup.heard,
    now,
    dt: setup.dt,
    live: setup.live,
    ears,
    air,
    inside,
    ambient,
    bore: setup.bore,
    random: setup.random,
    path: (key, source, level, way = {}) => {
      if (!setup.live) return SILENT
      const bare = way.cabin === false,
        through = bare ? undefined : cabin
      // Obstacles only take away: a source masked even in the clear is not worth measuring.
      const r = Math.hypot(source.x - ears.x, source.y - ears.y, source.z - ears.z)
      if (
        audibility(
          level.db -
            (way.quiet ?? 0) -
            (way.loss ?? 0) -
            spreading(r, level.rMin) -
            (through?.loss ?? 0),
          ambient,
        ) === 0
      )
        return SILENT
      const buried = way.buried ?? buriedAt(source),
        { from, length, outdoors, loss, between } = ways.take(key, source, buried)
      // ISO 9613-2's mean path height: both ends over the ground under them (a bridge deck lifts the path), in a bore over its floor.
      const height = Math.max(
        0,
        (ears.z -
          (within?.floor ?? terrainAt(ears.x, ears.y)) +
          source.z -
          (buried?.floor ?? terrainAt(source.x, source.y))) /
          2,
      )
      return hear({
        ears,
        source: { ...source, ...from },
        length,
        outdoors: outdoors / Math.max(length, 1e-9),
        db: level.db,
        rMin: level.rMin,
        height,
        aloft: level.aloft,
        snow: air.snowCover,
        quiet: way.quiet,
        loss: loss + (way.loss ?? 0),
        between,
        ambient,
        street,
        cabin,
        bare,
        doppler: way.doppler,
      })
    },
    hold: (key, sound, at) => {
      if (at.audible && finite(at.placement))
        setup.offers.push({
          key,
          sound,
          at: { ...at, placement: capped(sound.kind, at.placement, at.quiet) },
        })
    },
    render: (sound, soon) => speaker.render(sound, soon),
    play,
    stop: (sound) => speaker.stop(sound),
  }
}

/** Holds the loudest offers of each kind up to its cap, those `kept` from last frame counting `KEEP_DB` louder; returns the keys held. */
export const commit = (
  offers: ReadonlyArray<Offer>,
  speaker: Speaker,
  kept: ReadonlySet<string>,
): Set<string> => {
  const rank = (offer: Offer) => offer.at.level + (kept.has(offer.key) ? KEEP_DB : 0)
  const counts = new Map<Continuous["kind"], number>(),
    held = new Set<string>()
  for (const { key, sound, at } of [...offers].sort((a, b) => rank(b) - rank(a))) {
    const n = (counts.get(sound.kind) ?? 0) + 1
    counts.set(sound.kind, n)
    if (n > CAPS[sound.kind]) continue
    speaker.hold(key, sound, at.placement)
    held.add(key)
  }
  return held
}
