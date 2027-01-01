/**
 * Birds (the graphics settings' Ambient life): swifts racing in bands over the old centres from
 * mid-April to late July, and a few gulls gliding along the coast all year, all by day. `flight.ts`
 * says how they fly; here is which, where and when.
 *
 * - Swifts, 5–20 to a band, fly where at least `CENTRE.homes` old homes stand round the player, the more the
 *   bigger the bands; one band by day, three in the hour before sunset, in the dry and in a wind up
 *   to 10 m/s. Screaming flights last from May to mid-July in the Tuscan towns, mostly at sunset
 *   (Museo di Storia Naturale, Livorno), and most swifts had left Fano between 19 and 25 July (La
 *   Valle del Metauro); they fly them at 21 m/s on average, 12 to 31 (Henningsson et al. 2010).
 * - Gulls, one by one, in any weather: `GULLS` where the sea is near, fewer inland, none from 5 km. That range
 *   is a design choice, as no source gives one: real gulls follow the rivers and the fields farther in
 *   (LIPU 2007: 18–25 km from the colony to feed).
 *
 * @module render/ambient-life/birds
 */
import type { InstancedMesh } from "three"

import type { WeatherValue } from "../../sim/index.ts"
import { familyOf } from "../../sim/map/building-types.ts"
import { coarseCoverAt } from "../../sim/map/coarse.ts"
import { MAP } from "../../sim/map/index.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { civilFromDays, daysFromCivil, romeDay } from "../../sim/sky/calendar.ts"
import { orographic } from "../../sim/sky/climate.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { gullShape, swiftShape } from "./bird-shapes.ts"
import { sunOfDay } from "./daylight.ts"
import { type Flight, Flock } from "./flight.ts"

/** The swifts' season, its first and last day (month, day). */
const SEASON = { from: { month: 4, day: 15 }, to: { month: 7, day: 25 } } as const
/** The swifts' weather: rain under `trace` mm/h where they fly and a wind up to `wind` m/s. */
const FAIR = { trace: 0.01, wind: 10 } as const
/** The swifts' bands by day and over the last `hour` s before sunset. */
const BANDS = { day: 1, evening: 3, hour: 3600 } as const
/**
 * An old centre: at least `homes` old homes (`borgo`, `tower-house` or `palazzo`) within the view's reach of the
 * player. 234 of the map's 283 traced stone cores have that many at their middle, Sarzana's streets 42–83, a modern
 * centre (Aulla) 17; over `many` of them a band has its most birds.
 */
export const CENTRE = { homes: 20, many: 80 } as const
/** The birds in a swifts' band, from the smallest old centre to the largest. */
const BAND = { least: 5, most: 20, spread: 5 } as const
/** The gulls at the sea, and how far from it the last one flies, m (a design choice). */
export const GULLS = 5
export const INLAND = 5000

/** How the swifts fly (TUNED but the speed): fast, dipping to the roofs, leaning hard into their turns. */
const SWIFT: Flight = {
  birds: BAND.most,
  bands: 4,
  speed: [15, 21],
  turn: 1.2,
  from: [240, 290],
  circle: [32, 55],
  stray: 15,
  over: [2, 20],
  dips: 11,
  behind: 0.6,
  lane: 0.6,
  up: 0.3,
  wings: { set: 0.25, swing: 0.9, beats: 1.5, share: 0.6 },
}
/** How the gulls fly (TUNED): slow wide rounds on set wings, a few beats now and then. */
const GULL: Flight = {
  birds: 1,
  bands: GULLS + 2,
  speed: [8, 11],
  turn: 0.5,
  from: [210, 250],
  circle: [18, 45],
  stray: 15,
  over: [6, 24],
  dips: 31,
  behind: 0,
  lane: 0,
  up: 0,
  wings: { set: 0.5, swing: 0.8, beats: 1.2, share: 0.3 },
}

/** Whether UTC second `t` falls in the swifts' season. */
export const swiftSeason = (t: number): boolean => {
  const { day } = romeDay(t),
    { year } = civilFromDays(day)
  return (
    day >= daysFromCivil(year, SEASON.from.month, SEASON.from.day) &&
    day <= daysFromCivil(year, SEASON.to.month, SEASON.to.day)
  )
}

/** How many bands of swifts fly over an old centre at UTC second `t` at `z` m a.s.l. in `weather`, the wind there `wind` (m/s). */
export const swiftBands = (
  t: number,
  weather: Pick<WeatherValue, "precip">,
  wind: { readonly x: number; readonly y: number },
  z: number,
): number => {
  const sun = sunOfDay(t)
  if (sun === undefined || t < sun.sunrise || t >= sun.sunset || !swiftSeason(t)) return 0
  if (weather.precip * orographic(z) >= FAIR.trace || Math.hypot(wind.x, wind.y) > FAIR.wind)
    return 0
  return t >= sun.sunset - BANDS.hour ? BANDS.evening : BANDS.day
}

/** How many gulls fly `sea` m from the sea at UTC second `t`: `GULLS` by it, fewer inland, none from `INLAND` or by night. */
export const gullsAt = (t: number, sea: number): number => {
  const sun = sunOfDay(t)
  if (sun === undefined || t < sun.sunrise || t >= sun.sunset || sea >= INLAND) return 0
  return Math.ceil(GULLS * (1 - sea / INLAND) ** 2)
}

/** The old homes within the view's reach of (x, y) (their tiles in memory): how many, and their middle. */
export const oldHomes = (
  x: number,
  y: number,
): { readonly homes: number; readonly x: number; readonly y: number } => {
  const r = VIEW_REACH
  let homes = 0,
    sx = 0,
    sy = 0
  buildingsIn(x - r, y - r, x + r, y + r, (_, b, [x0, y0, x1, y1]) => {
    if (familyOf(b.type) !== "historic" || b.type === "villa") return
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2
    if (Math.hypot(cx - x, cy - y) > r) return
    homes++
    sx += cx
    sy += cy
  })
  return homes === 0 ? { homes, x, y } : { homes, x: sx / homes, y: sy / homes }
}

/** The middles of the coarse grid's sea cells that border land, (x, y) each: found on first use. */
let coast: ReadonlyArray<number> | undefined
const coastCells = (): ReadonlyArray<number> => {
  const { cell, cols, rows, x0, y0 } = MAP.coarse,
    found: Array<number> = [],
    sea = (i: number, j: number) =>
      coarseCoverAt(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell) === "sea"
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < cols; i++)
      if (sea(i, j) && !(sea(i - 1, j) && sea(i + 1, j) && sea(i, j - 1) && sea(i, j + 1)))
        found.push(x0 + (i + 0.5) * cell, y0 + (j + 0.5) * cell)
  return found
}

/** How far (x, y) lies from the sea, m, to within a coarse cell: 0 on it, Infinity on a map with none. */
export const seaAway = (x: number, y: number): number => {
  if (coarseCoverAt(x, y) === "sea") return 0
  coast ??= coastCells()
  let best = Number.POSITIVE_INFINITY
  for (let k = 0; k < coast.length; k += 2)
    best = Math.min(best, Math.hypot(coast[k]! - x, coast[k + 1]! - y))
  return best
}

/** The swifts and the gulls round the player. */
export class Birds {
  readonly swifts: Flock
  readonly gulls: Flock
  /** What was gathered last: the old homes round the player, and how far the sea is. */
  private near = { homes: 0, x: 0, y: 0, sea: Number.POSITIVE_INFINITY }
  /** The last frame's player, the bands it wants and whether the wings are held still: what `update` flies for. */
  private wanted:
    | {
        readonly player: { readonly x: number; readonly y: number }
        readonly swifts: number
        readonly gulls: number
        readonly still: boolean
      }
    | undefined

  constructor(random: () => number = Math.random) {
    this.swifts = new Flock(SWIFT, swiftShape(), random)
    this.gulls = new Flock(GULL, gullShape(), random)
  }

  /** Both kinds' meshes, for the scene. */
  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.swifts.mesh, this.gulls.mesh]
  }

  /** Shows or hides both kinds. */
  show(on: boolean): void {
    for (const mesh of this.meshes) mesh.visible = on
  }

  /** Gathers the old homes round the player at map (x, y) (their tiles in memory) and how far the sea is. */
  gather(x: number, y: number): void {
    this.near = { ...oldHomes(x, y), sea: seaAway(x, y) }
  }

  /** What flies round the player at `player` at game time `seconds` (UTC s), `z` m a.s.l. in `weather` and the wind there; `still`: the wings are held set (less motion). */
  frame(
    player: { readonly x: number; readonly y: number },
    seconds: number,
    weather: Pick<WeatherValue, "precip">,
    wind: { readonly x: number; readonly y: number },
    z: number,
    still: boolean,
  ): void {
    this.wanted = {
      player,
      swifts: this.near.homes < CENTRE.homes ? 0 : swiftBands(seconds, weather, wind, z),
      gulls: gullsAt(seconds, this.near.sea),
      still,
    }
  }

  /** Flies every bird to sim time `now` (s). */
  update(now: number): void {
    if (this.wanted === undefined) return
    const { player, swifts, gulls, still } = this.wanted,
      { homes } = this.near,
      full = Math.min(1, Math.max(0, homes - CENTRE.homes) / (CENTRE.many - CENTRE.homes)),
      least = BAND.least + (BAND.most - BAND.spread - BAND.least) * full
    this.swifts.fly(
      player,
      this.near,
      { bands: swifts, size: [least, least + BAND.spread] },
      now,
      still,
    )
    this.gulls.fly(player, player, { bands: gulls, size: [1, 1] }, now, still)
  }

  /** Lets every bird go, as the switch turns off. */
  clear(): void {
    this.swifts.clear()
    this.gulls.clear()
    this.wanted = undefined
  }
}
