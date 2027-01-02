/**
 * One frame of the director, shared by its vehicle, people, talk, animal, world and thunder parts:
 * the listener's ears and surroundings (the weather there too), where things stand (`groundAt`), the way from any
 * source to them (`path`, with the ground under it, its snow, and its obstacles, cached per key), and
 * the frame's requests. One-shots play at once (one-shot.ts: under their `MOST_DB` cap, the loud ones
 * with their echoes off rock faces), and can be cut short (`stop`); continuous
 * voices are offered (`hold`, a horn, siren or curve's squeal no louder than its `MOST_DB` either) and `commit`
 * keeps the loudest of each kind up to its cap.
 *
 * @module audio/director/frame
 */
import type { Conditions } from "../../sim/sky/local.ts"
import { audibility, CABIN, spreading } from "../acoustics.ts"
import { terrainAt } from "../ground.ts"
import type { Echo } from "../places.ts"
import { type Buried, buriedAt } from "../places/bores.ts"
import type { CabinModel, Continuous, Heard, OneShot, Speaker } from "../types.ts"
import { type Ears, hear, type Hearing, SILENT, type Source } from "./hearing.ts"
import { CAPS, KEEP_DB, type Level } from "./levels.ts"
import type { Occluder } from "./occluder.ts"
import { capped, finite, playOneShot } from "./one-shot.ts"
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

/** This frame's view and requests. */
export const makeFrame = (setup: Setup): Frame => {
  const { ears, air, inside, ambient, street, speaker, occluder, passing, now } = setup
  const cabin = inside === undefined ? undefined : CABIN[inside],
    // The bore the ears are in.
    within = setup.buried ?? buriedAt(ears),
    ways = makeWays(ears, within, occluder, passing, now)
  const round = { speaker, ears, street, ambient, echoes: setup.echoes }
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
    play: (sound, at, after = 0) => playOneShot(sound, at, after, round),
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
