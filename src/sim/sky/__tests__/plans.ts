/**
 * The weather plan tests' days: Rome's midnights from 2001-01-01, the lowland places at the
 * calibration latitudes, the plans drawn day after day, and a month's odds as its days come out.
 * Shared by `odds.test.ts`, `plan.test.ts`, `plan.long-test.ts` and `calibration.long-test.ts`.
 *
 * @module sim/sky/__tests__/plans
 */
import type { PlanValue } from "../../schema.ts"
import { DAY, daysFromCivil, utcFromRome } from "../calendar.ts"
import { type DayOdds, oddsAt } from "../odds.ts"
import type { Place } from "../place.ts"
import { calmPlan, planFor } from "../plan.ts"

/** An hour, s. */
export const HOUR = 3600
/** Rome's midnight starting day `day` (days since 1970-01-01). */
export const midnight = (day: number) => utcFromRome(day * DAY)
/** 2001-01-01, the day the plans start, in days since 1970-01-01. */
const FIRST = daysFromCivil(2001, 1, 1)
/** Lowland places at the calibration latitudes: Sicily, Lazio, the Po plain. */
export const PLACES: ReadonlyArray<Place> = [
  { lat: 38, lon: 15, floor: 0, downslope: 0 },
  { lat: 42, lon: 12.5, floor: 0, downslope: 0 },
  { lat: 45.5, lon: 9.2, floor: 0, downslope: 0 },
]

/** `days` plans from 2001-01-01, each drawn at its Rome midnight under the weather seed `seed`, starting from a new game's. */
export const plans = (days: number, seed: number): Array<PlanValue> => {
  const list: Array<PlanValue> = []
  let plan = calmPlan(midnight(FIRST))
  for (let d = 0; d < days; d++) list.push((plan = planFor(plan, midnight(FIRST + d), seed)))
  return list
}

/** Every row of the odds. */
export const ODDS = [
  "rain",
  "heavy",
  "rainstorm",
  "thunder",
  "snow",
  "fog",
  "clear",
  "overcast",
  "windy",
] as const satisfies ReadonlyArray<keyof DayOdds>

/**
 * The mean of each day's odds (at its Rome noon) over month `month` (1–12) of `year` at `lat`, snowfall at `z`: the chances a month's
 * days come out at, which the odds keep at the national tables' as they move day by day.
 */
export const monthOdds = (year: number, month: number, lat: number, z = 0): DayOdds => {
  const first = daysFromCivil(year, month, 1),
    length = daysFromCivil(month === 12 ? year + 1 : year, (month % 12) + 1, 1) - first
  const sum: Record<keyof DayOdds, number> = {
    rain: 0,
    heavy: 0,
    rainstorm: 0,
    thunder: 0,
    snow: 0,
    fog: 0,
    clear: 0,
    overcast: 0,
    windy: 0,
  }
  for (let day = first; day < first + length; day++) {
    const odds = oddsAt(utcFromRome(day * DAY + 12 * HOUR), lat, z)
    for (const key of ODDS) sum[key] += odds[key] / length
  }
  return sum
}
