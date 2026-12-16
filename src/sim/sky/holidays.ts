/**
 * The kind of day the traffic and the people out follow: a working day, a Saturday, or a holiday, which is a Sunday,
 * Easter Monday (the Gregorian computus) or one of Italy's national holidays. Beside the calendar,
 * apart from it: the map build reads the calendar, never the holidays.
 *
 * @module holidays
 */
import { civilFromDays, daysFromCivil, weekday } from "./calendar.ts"

/** Working day (Monday–Friday), Saturday, or holiday: which day profile the traffic and the people out follow and whether the truck ban holds. */
export type KindOfDay = "working" | "saturday" | "holiday"

/**
 * Italy's national holidays on a fixed date, as month × 100 + day: New Year, Epiphany, Liberation Day, Labour Day, Republic Day,
 * Ferragosto, All Saints, the Immaculate Conception, Christmas and Santo Stefano. San Francesco (4 October) joins them from 2026
 * (law 151 of 8 October 2025).
 */
const HOLIDAYS: ReadonlySet<number> = new Set([
  101, 106, 425, 501, 602, 815, 1101, 1208, 1225, 1226,
])
const SAN_FRANCESCO = { date: 1004, from: 2026 } as const

/** Easter Sunday of `year`, days since 1970-01-01: the anonymous Gregorian computus (Meeus, *Astronomical Algorithms*, ch. 8). */
const easterSunday = (year: number): number => {
  const a = year % 19,
    b = Math.floor(year / 100),
    c = year % 100
  const d = Math.floor(b / 4),
    e = b % 4,
    f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3)
  const h = (19 * a + b - d - g + 15) % 30,
    i = Math.floor(c / 4),
    k = c % 4
  const l = (32 + 2 * e + 2 * i - h - k) % 7,
    m = Math.floor((a + 11 * h + 22 * l) / 451)
  const month = Math.floor((h + l - 7 * m + 114) / 31)
  return daysFromCivil(year, month, ((h + l - 7 * m + 114) % 31) + 1)
}

/** The kind of day `days` since 1970-01-01: a holiday on Sundays, Easter Monday and the national holidays. */
export const kindOfDay = (days: number): KindOfDay => {
  const { year, month, day } = civilFromDays(days),
    date = month * 100 + day,
    w = weekday(days)
  const holiday =
    w === 0 ||
    HOLIDAYS.has(date) ||
    (date === SAN_FRANCESCO.date && year >= SAN_FRANCESCO.from) ||
    days === easterSunday(year) + 1
  return holiday ? "holiday" : w === 6 ? "saturday" : "working"
}
