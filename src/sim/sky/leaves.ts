/**
 * The woods through the year: on each day, the heights (m a.s.l.) the season's fronts have reached,
 * from the climate's daily-mean normals at the map's latitude (`climate.ts`), so they hold on any
 * map. Spring's fronts climb the slopes and autumn's come down them: each deciduous kind's leaf-out,
 * the leaves' colouring and their fall, and the chestnut's and the robinia's flowering. A tree's look on a day is how
 * many days ago it met each front (`since`), from its height: the tree shader works it out for every
 * tree each frame from the fronts in its uniforms (`render/sky/season`), `leavesOf` here for the
 * sight lines and `leafShare` for the woods' sound. The game's day moves the fronts, and no chunk is
 * built again.
 *
 * - Leaf-out (half the leaves unfolded): the first day from the spring equinox when the daily-mean
 *   normal at the tree's height reaches `LEAF_OUT`, then each kind's `LAG`.
 * - Leaf fall (half the leaves down): on day of the year `FALL.day` + `FALL.perDegree` × the
 *   September–November mean normal at the tree's height, then each kind's `AUTUMN_LAG`; the
 *   colouring (half the leaves coloured) `COLOURING` days before it.
 * - A flowering kind's full flowering (half its flowers open) `FLOWERING` days after its leaf-out.
 *
 * Each tree meets each front up to `DRAW` days early or late (its seed's draw), and later in spring
 * and earlier in autumn on a north face (`ASPECT`). The constants rest on MeteoSwiss's phenology
 * network, 1991–2020 (CC BY 4.0), and the kinds' lags on others (docs/weather.md, "The woods' leaves").
 *
 * @module sim/sky/leaves
 */
import { civilFromDays, DAY, daysFromCivil, romeDay } from "./calendar.ts"
import { dailyMean, normalsAt } from "./climate.ts"
import { place } from "./place.ts"

/** What a crown wears: its leaves, none, or (a marcescent oak) last year's dead ones. */
export type Crown = "leafy" | "bare" | "dead"

/**
 * Leaf-out: the daily-mean normal (°C) a beech's crown greens at, `at` on the coast and `perKm` less
 * for each km up, not before day of the year `from` (the spring equinox, a floor that never binds at
 * Lunigiana's latitude).
 */
const LEAF_OUT = { at: 13.5, perKm: 2.8, from: 80 } as const
/**
 * Days each deciduous kind greens after the beech, each against the beech at the same station or site and year: the chestnut 6
 * (MeteoSwiss), and the rest of the broadleaf with it (ash, cherry, maple and hazel: a design value); the hop-hornbeam none,
 * taken to green with the beech; the oaks 16, between the downy oak's 9 (9 days after the hop-hornbeam on the Slovenian karst,
 * Gričar et al. 2020) and the Turkey oak's 23 (two weeks after the other oaks), taken as half each; the robinia 9 (MeteoSwiss,
 * the median of 1,297 station-years, 1991–2020).
 * The alder and the riparian kinds green before it: the alder 6 days (DWD's annual reporters, the median of 33,523 station-years, 1991–2020,
 * CC BY 4.0), the poplar 5 (the Lombardy poplar, the median of 297 site-years at 29 sites, France's forest phenology network of
 * 1880–1946 on TEMPO's portal, Etalab 2.0), the willow about 15 (10 days before the poplar at three sites in the Oise, 23
 * site-years: a weak figure). The order is the tree shader's (`render/sky/season`).
 */
const LAG = {
  beech: 0,
  chestnut: 6,
  broadleaf: 6,
  oak: 16,
  hornbeam: 0,
  robinia: 9,
  alder: -6,
  poplar: -5,
  willow: -15,
} as const
/** A kind that drops its leaves. */
export type Seasonal = keyof typeof LAG
/** The deciduous kinds, in the order the tree shader's leaf-out fronts hold them. */
export const SEASONAL = Object.keys(LAG) as ReadonlyArray<Seasonal>
/** Whether trees of `kind` drop their leaves. */
export const seasonal = (kind: string): kind is Seasonal => kind in LAG
/** The most days a kind greens before the beech: how far past the year's end its leaf-out is worked out. */
const EARLIEST = Math.max(0, ...Object.values(LAG).map((lag) => -lag))
/** Leaf fall: on day of the year `day` + `perDegree` × the September–November mean normal (°C) at the tree's height. */
const FALL = { day: 285, perDegree: 2.3 } as const
/**
 * Days a kind colours and drops its leaves after `FALL` and `COLOURING` say: the hop-hornbeam 13, its colouring 13 days after
 * the downy oak's on the Slovenian karst (Gričar et al. 2020, six trees of each in one year: a weak figure), the oak taken to
 * fall with the others. The robinia drops its leaves with the beech and the chestnut (MeteoSwiss, 1 day before the beech over
 * 1,157 station-years, inside the draw); no network holds the alder's fall, so it falls with the others, still green.
 */
const AUTUMN_LAG: Readonly<Partial<Record<Seasonal, number>>> = { hornbeam: 13 }
/** How many days after the autumn's fronts a tree of `kind` meets them (`AUTUMN_LAG`). */
export const autumnLag = (kind: Seasonal): number => AUTUMN_LAG[kind] ?? 0
/**
 * Days the colouring comes before the leaf fall, for every kind and at every height: Ticino's beech, 23.2 days on average over
 * 205 station-years (1991–2020; 21.9 over all 3,161 Swiss ones, and the chestnut's 17.2–20.6), with no height trend (−0.40 ±
 * 0.72 days a 100 m). The fall's rule carries it to the game's warmer autumn.
 */
const COLOURING = 23
/**
 * Days each flowering kind's full flowering comes after its leaf-out: the chestnut's, Ticino's median gap, 49 days over 198
 * station-years (1991–2020, mean 48.6, no height trend), its first flowers 9 days before (start of flowering 39–40 days after
 * leaf-out); the robinia's, the Swiss median gap, 21 days over 1,182 station-years (1991–2020), its first flowers 6 days before
 * (start of flowering 15 days after leaf-out, 1,172 station-years). The order is the tree shader's.
 */
const FLOWERING = { chestnut: 49, robinia: 21 } as const
/** A kind that flowers (`FLOWERING`). */
export type Flowering = keyof typeof FLOWERING
/** The flowering kinds, in the order the tree shader's flowering fronts hold them. */
export const FLOWERING_KINDS = Object.keys(FLOWERING) as ReadonlyArray<Flowering>
/** The most days a tree meets a front early or late, by its seed's draw (a design value, under the years' 7–10). */
export const DRAW = 6
/** How much higher a tree on a face turned full north meets the fronts, m: a colder face's (a design value). */
export const ASPECT = 150
/** The slowest a front moves, m a day, its way: one that has stopped still divides the trees it passed from the rest. */
const STILL = 1e-3

/** A front of the season on a day: the height (m a.s.l.) it has reached, and how far it moves a day, m (up as spring climbs the slopes, down as autumn comes down them). */
export interface Front {
  readonly z: number
  readonly rate: number
}

/** The season on a day: each deciduous kind's leaf-out, the colouring and the leaf fall, and each flowering kind's full flowering. */
export interface Season {
  readonly out: Readonly<Record<Seasonal, Front>>
  readonly colour: Front
  readonly fall: Front
  readonly flowering: Readonly<Record<Flowering, Front>>
}

/** Below every ground: where a spring front stands before it starts. */
const NOWHERE = -1e4

/** Noon (UTC) of day `day` (days since 1970-01-01). */
const noon = (day: number): number => day * DAY + DAY / 2

/** Year `year`'s fronts by day of the year, at latitude `lat`: the leaf-out's line (a kind's, `lag` days after the beech's) and the leaf fall's. */
const linesOf = (year: number, lat: number) => {
  const first = daysFromCivil(year, 1, 1)
  // The highest ground (m) green by each day of the year from the equinox: the most the normals had reached by then.
  const green: Array<number> = []
  for (let d = LEAF_OUT.from, most = Number.NEGATIVE_INFINITY; d <= 366 + DRAW + EARLIEST; d++) {
    const n = normalsAt(noon(first + d - 1), lat)
    // The mean at z, sea − lapse·z, against the threshold, at − perKm·z: they meet at this height.
    most = Math.max(most, (1000 * (dailyMean(n, 0) - LEAF_OUT.at)) / (n.lapse - LEAF_OUT.perKm))
    green.push(most)
  }
  // The September–November mean normal at z, sea − lapse·z/1000; the leaf fall reaches z as the day passes its.
  const autumn = [9, 10, 11].map((month) => normalsAt(noon(daysFromCivil(year, month, 15)), lat))
  const sea = autumn.reduce((sum, n) => sum + dailyMean(n, 0), 0) / 3,
    lapse = autumn.reduce((sum, n) => sum + n.lapse, 0) / 3
  return {
    out: (lag: number) => (d: number) =>
      d - lag < LEAF_OUT.from ? Number.NEGATIVE_INFINITY : green[d - lag - LEAF_OUT.from]!,
    fall: (d: number) => (1000 * (sea - (d - FALL.day) / FALL.perDegree)) / lapse,
  }
}

/**
 * `line`'s front on day of the year `d`, rising (`up`) or falling: where it stands (`NOWHERE` before
 * it starts), and its pace over the draws' span from its start, never stiller than `STILL`.
 */
const frontOf = (line: (d: number) => number, d: number, up: boolean): Front => {
  const z = line(d)
  if (!Number.isFinite(z)) return { z: NOWHERE, rate: STILL }
  const before = line(d - DRAW),
    after = line(d + DRAW)
  const pace = Number.isFinite(before) ? (after - before) / (2 * DRAW) : (after - z) / DRAW
  return { z, rate: up ? Math.max(STILL, pace) : Math.min(-STILL, pace) }
}

let year:
    | { readonly civil: number; readonly lat: number; readonly lines: ReturnType<typeof linesOf> }
    | undefined,
  day: { readonly today: number; readonly lat: number; readonly season: Season } | undefined
/**
 * The season on the Rome day UTC second `t` falls on, at latitude `lat`: each deciduous kind's
 * leaf-out, the colouring and the leaf fall, and each flowering kind's flowering. Worked out once a day,
 * from the lines worked out once a year.
 */
export const seasonOn = (t: number, lat: number = place().lat): Season => {
  const today = romeDay(t).day
  if (day?.today === today && day.lat === lat) return day.season
  const civil = civilFromDays(today).year,
    d = today - daysFromCivil(civil, 1, 1) + 1
  if (year?.civil !== civil || year.lat !== lat) year = { civil, lat, lines: linesOf(civil, lat) }
  const { lines } = year
  const out = {} as Record<Seasonal, Front>
  for (const kind of SEASONAL) out[kind] = frontOf(lines.out(LAG[kind]), d, true)
  const flowering = {} as Record<Flowering, Front>
  for (const kind of FLOWERING_KINDS)
    flowering[kind] = frontOf(lines.out(LAG[kind] + FLOWERING[kind]), d, true)
  const season = {
    out,
    colour: frontOf((day) => lines.fall(day + COLOURING), d, false),
    fall: frontOf(lines.fall, d, false),
    flowering,
  }
  day = { today, lat, season }
  return season
}

/**
 * How many days ago a tree at phase height `z` (m: its ground's, `ASPECT` higher on a face turned
 * north) met `front`, meeting the fronts `draw` days late: negative before it does. The tree
 * shader's rule (`render/sky/season`).
 */
export const since = (front: Front, z: number, draw: number): number =>
  (front.z - z) / front.rate - draw

/**
 * What a crown of `kind` wears in `season`, its tree at phase height `z` (m) meeting the fronts
 * `draw` days late: its leaves from its kind's leaf-out to its leaf fall (`autumnLag`), else none,
 * or its dead leaves when it is a `marcescent` oak. An evergreen's are always on.
 */
export const leavesOf = (
  season: Season,
  kind: string,
  z: number,
  draw: number,
  marcescent: boolean,
): Crown => {
  if (!seasonal(kind)) return "leafy"
  if (since(season.out[kind], z, draw) >= 0 && since(season.fall, z, draw + autumnLag(kind)) < 0)
    return "leafy"
  return marcescent ? "dead" : "bare"
}

/** The share of the trees of deciduous `kind` at height `z` (m, on level ground) in leaf in `season`, over their draws. */
export const leafShare = (season: Season, kind: Seasonal, z: number): number => {
  // A tree is in leaf when its draw is at most the days since its kind's leaf-out and more than those since the leaf fall.
  const from = Math.max(-DRAW, since(season.fall, z, autumnLag(kind))),
    to = Math.min(DRAW, since(season.out[kind], z, 0))
  return Math.max(0, Math.min(1, (to - from) / (2 * DRAW)))
}
