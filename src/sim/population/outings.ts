/**
 * Outings: how many of the residents round the player are out at the Rome hour and the kind of day
 * (`peopleOut` multiplies its share), and the hours the farms' cows and pigs are out of the barn.
 * The rows are estimates shaped by ISTAT's *I tempi della vita quotidiana* (2014, fig. 5.19: who is
 * on the move by time of day) and Eurostat's HETUS 2010 for Italy (who is asleep by the hour, and
 * the weekend's walks and visits against a working day's), normalised so the busiest hour of a
 * Saturday is 1 (docs/gameplay.md, How many people are out).
 *
 * @module population/outings
 */
import { type KindOfDay, kindOfDay } from "../sky/holidays.ts"
import { between, shareAt, type When } from "./traffic-demand.ts"

/** The share of the most people out at hh:00, hour 0 to 23, for each kind of day. */
const OUT_BY_HOUR = {
  working: [
    0.08, 0.03, 0.02, 0.02, 0.02, 0.05, 0.15, 0.4, 0.6, 0.7, 0.8, 0.85, 0.7, 0.4, 0.35, 0.5, 0.65,
    0.8, 0.9, 0.8, 0.45, 0.35, 0.2, 0.12,
  ],
  saturday: [
    0.12, 0.06, 0.03, 0.02, 0.02, 0.03, 0.08, 0.25, 0.55, 0.8, 0.95, 1, 0.85, 0.45, 0.4, 0.6, 0.8,
    0.95, 1, 0.9, 0.55, 0.45, 0.3, 0.2,
  ],
  holiday: [
    0.15, 0.08, 0.04, 0.02, 0.02, 0.02, 0.05, 0.12, 0.3, 0.55, 0.8, 0.95, 0.85, 0.4, 0.35, 0.6,
    0.85, 1, 1, 0.85, 0.5, 0.4, 0.25, 0.15,
  ],
} as const satisfies Record<KindOfDay, ReadonlyArray<number>>

/** The share of the most people out `when`: its kind of day's row, read between whole hours. */
export const outShare = (when: When): number =>
  shareAt(OUT_BY_HOUR[kindOfDay(when.day)], when.second)

/** Farm hours, Rome time, every day: an estimate. */
const FARM_HOURS = [7, 19] as const

/** Whether the farms' cows and pigs are out at `second` of the Rome day (`FARM_HOURS`). */
export const farmAnimalsOut = (second: number): boolean =>
  between(second, FARM_HOURS[0], FARM_HOURS[1])
