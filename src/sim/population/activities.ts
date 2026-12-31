/**
 * Activities: what a party comes out for at the Rome hour and the kind of day (GLOSSARY: Activity): a
 * walk, an errand at a shop in the shops' hours, or an evening out at a bar or in a square; and the
 * late night, when the kids and the elders are in. The hours are estimates of a Lunigiana village's;
 * the errands' share is ISFORT's *Audimob* count of trips by purpose (docs/gameplay.md, What people
 * do by the hour).
 *
 * @module population/activities
 */
import type { Random } from "@typeonce/ritmo-math"

import { kindOfDay } from "../sky/holidays.ts"
import { between, type When } from "./traffic-demand.ts"

/** What a party comes out for: a walk, an errand at a shop, or an evening out at a bar or in a square. */
export type Activity = "walk" | "errand" | "evening"

/**
 * The shops' hours, Rome time, on working days and Saturdays (an estimate of a village shop's: open the morning and the late
 * afternoon, shut for lunch and on holidays).
 */
const SHOP_HOURS = [
  [8.5, 12.5],
  [16, 19.5],
] as const
/**
 * The share of the parties out in the shops' hours that are out on an errand: ISFORT's *Audimob* (22nd report, 2025) counts a
 * third of Italians' trips (31.4 % in 2024) as for the household's errands: shopping, the bank, the post.
 */
const ERRAND = 0.3
/** How long an errand-goer stands at a shop's door, s (an estimate: at its window, or waiting its turn). */
export const ERRAND_WAIT = [30, 120] as const
/** The bars' and squares' evening, Rome time, every day (an estimate: the aperitivo from 18:00, the bar after dinner to midnight). */
const EVENING_HOURS = [18, 24] as const
/** The share of the parties out in the evening that are out at a bar or in a square (an estimate). */
const EVENING = 0.5
/** The late night, Rome time, when the kids and the elders are in and nobody stops on a doorstep (an estimate). */
const LATE = [22, 6] as const

/** Whether `when` is late at night (`LATE`): only adults are out, alone, in pairs or walking a dog. */
export const lateAt = ({ second }: When): boolean => !between(second, LATE[1], LATE[0])

/** The shares of the parties coming out `when` that are out on an errand and for an evening out; the rest walk. */
export const activityShares = (
  when: When,
): { readonly errand: number; readonly evening: number } => {
  const shopping =
    kindOfDay(when.day) !== "holiday" &&
    SHOP_HOURS.some(([from, to]) => between(when.second, from, to))
  return {
    errand: shopping ? ERRAND : 0,
    evening: between(when.second, EVENING_HOURS[0], EVENING_HOURS[1]) ? EVENING : 0,
  }
}

/** What a party coming out `when` is out for, by `activityShares`: one draw, none at an hour when everyone walks. */
export const drawActivity = (random: Random.Random, when: When): Activity => {
  const { errand, evening } = activityShares(when)
  if (errand + evening === 0) return "walk"
  const draw = random.next()
  return draw < errand ? "errand" : draw < errand + evening ? "evening" : "walk"
}
