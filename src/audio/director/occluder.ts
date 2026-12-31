/**
 * What stands between the listener and each source, cached per source key: what the worst edge over
 * buildings and ridges (`pathDifference`) and the forest on the way (`forestAlong`) take. A new key
 * is measured at once; a known one is re-measured by `refresh` (at most every 150 ms, at most 12 a
 * frame, oldest first, and only if it was asked for since), so a crowd of sources costs a bounded
 * slice of each frame, and eases to each new measure over the 150 ms after it, its loss in dB and
 * its cutoff in octaves, so a source passing behind a house or a hill fades rather than steps. Keys
 * nobody asked for in 2 s are forgotten.
 *
 * @module audio/director/occluder
 */
import { DEEPEST, THICKEST } from "../acoustics.ts"
import { pathDifference, type Point3 } from "../occlusion.ts"
import { forestAlong } from "../places.ts"
import { type Between, betweenOf } from "./hearing.ts"

/** A key is eased to a new measure over this long, s. */
export const EASE = 0.15
/** A key is re-measured this often at most (s), its last ease over, this many a frame, and forgotten this long after its last ask (s). */
const REFRESH = EASE,
  PER_FRAME = 12,
  FORGET = 2

interface Entry {
  /** What it eases from, since `measured`, to its last measure, `between`. */
  was: Between
  between: Between
  measured: number
  asked: number
  from: Point3
  to: Point3
}

/** Each measured only up to where it takes no more (`DEEPEST`, `THICKEST`). */
const measure = (from: Point3, to: Point3): Between =>
  betweenOf(pathDifference(from, to, DEEPEST), forestAlong(from.x, from.y, to.x, to.y, THICKEST))

/** What stands in the way of `entry` at `now`: on the way from `was` to its last measure, `EASE` after which it is there. */
const easedAt = (entry: Entry, now: number): Between => {
  const t = (now - entry.measured) / EASE,
    { was, between } = entry
  if (t >= 1) return between
  return {
    loss: was.loss + (between.loss - was.loss) * t,
    cutoff: was.cutoff * (between.cutoff / was.cutoff) ** t,
  }
}

/** A fresh cache. */
export const makeOccluder = () => {
  const entries = new Map<string, Entry>()
  return {
    /** What stands from `from` to `to` for source `key` at time `now`: measured now if the key is new, else eased toward its last measure. */
    between: (key: string, from: Point3, to: Point3, now: number): Between => {
      const entry = entries.get(key)
      if (entry === undefined) {
        const between = measure(from, to)
        entries.set(key, { was: between, between, measured: now, asked: now, from, to })
        return between
      }
      entry.asked = now
      entry.from = from
      entry.to = to
      return easedAt(entry, now)
    },
    /** Once a frame: re-measures the stalest keys asked for since (with the endpoints last asked for), each eased from its last measure, and forgets the abandoned ones. */
    refresh: (now: number): void => {
      const stale: Array<Entry> = []
      for (const [key, entry] of entries) {
        if (now - entry.asked > FORGET) entries.delete(key)
        // A one-off (a bell stroke, a bird) is not measured again for nobody.
        else if (entry.asked > entry.measured && now - entry.measured >= REFRESH) stale.push(entry)
      }
      stale.sort((a, b) => a.measured - b.measured)
      for (const entry of stale.slice(0, PER_FRAME)) {
        // Its ease is over: it took `EASE`, and a key is due again no sooner.
        entry.was = entry.between
        entry.between = measure(entry.from, entry.to)
        entry.measured = now
      }
    },
  }
}

/** A cache of path obstacles. */
export type Occluder = ReturnType<typeof makeOccluder>
