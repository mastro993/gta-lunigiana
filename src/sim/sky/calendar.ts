/**
 * The Gregorian calendar and Italy's civil time as exact integer arithmetic (no `Date`, no `Intl`): the
 * game clock counts whole Unix UTC seconds (`GameClock`), and these turn it into the date and the
 * Europe/Rome wall clock the HUD shows and the bells strike. Day numbers count from 1970-01-01. The
 * calendar is Howard Hinnant's `days_from_civil` / `civil_from_days`
 * (https://howardhinnant.github.io/date_algorithms.html); Rome keeps CET (UTC+1), and CEST (UTC+2) from
 * 01:00 UTC on the last Sunday of March to 01:00 UTC on the last Sunday of October, the EU rule Italy has
 * followed since 1996.
 *
 * @module calendar
 */

/** Seconds in a day. */
export const DAY = 86400

/** Days since 1970-01-01 of the Gregorian date `year`-`month`-`day` (month 1–12). */
export const daysFromCivil = (year: number, month: number, day: number): number => {
  const y = month <= 2 ? year - 1 : year
  const era = Math.floor(y / 400),
    yoe = y - era * 400
  const doy = Math.floor((153 * (month > 2 ? month - 3 : month + 9) + 2) / 5) + day - 1
  const doe = yoe * 365 + Math.floor(yoe / 4) - Math.floor(yoe / 100) + doy
  return era * 146097 + doe - 719468
}

/** A Gregorian date. */
export interface CivilDate {
  readonly year: number
  /** 1–12. */
  readonly month: number
  /** 1–31. */
  readonly day: number
}

/** The Gregorian date of day `days` since 1970-01-01. */
export const civilFromDays = (days: number): CivilDate => {
  const z = days + 719468
  const era = Math.floor(z / 146097),
    doe = z - era * 146097
  const yoe = Math.floor(
    (doe - Math.floor(doe / 1460) + Math.floor(doe / 36524) - Math.floor(doe / 146096)) / 365,
  )
  const doy = doe - (365 * yoe + Math.floor(yoe / 4) - Math.floor(yoe / 100))
  const mp = Math.floor((5 * doy + 2) / 153)
  const month = mp < 10 ? mp + 3 : mp - 9
  return {
    year: yoe + era * 400 + (month <= 2 ? 1 : 0),
    month,
    day: doy - Math.floor((153 * mp + 2) / 5) + 1,
  }
}

/** The weekday of day `days` since 1970-01-01 (a Thursday): 0 Sunday … 6 Saturday. */
export const weekday = (days: number): number => ((days % 7) + 11) % 7

/** UTC second of 01:00 UTC on the last Sunday of March (3) or October (10) of `year`: both months have 31 days. */
const euSwitch = (year: number, month: 3 | 10): number => {
  const last = daysFromCivil(year, month, 31)
  return (last - weekday(last)) * DAY + 3600
}

/** Europe/Rome's offset from UTC at UTC second `t`: 7200 in summer time, else 3600. */
export const romeOffset = (t: number): number => {
  const { year } = civilFromDays(Math.floor(t / DAY))
  return t >= euSwitch(year, 3) && t < euSwitch(year, 10) ? 7200 : 3600
}

/**
 * The UTC second of a Rome wall-clock reading, given as local seconds since 1970-01-01 local
 * (`daysFromCivil(y, m, d) * DAY + hour * 3600 + minute * 60`): the hour skipped in March reads an hour
 * later, the hour repeated in October as its first (summer-time) pass.
 */
export const utcFromRome = (local: number): number =>
  romeOffset(local - 7200) === 7200 ? local - 7200 : local - 3600

/** A Europe/Rome wall-clock reading: the date and the time of day. */
export interface RomeTime extends CivilDate {
  readonly hour: number
  readonly minute: number
  /** Whole seconds for a whole `t`; a fractional `t` (the host's `seconds + alpha · rate`) keeps its fraction here. */
  readonly second: number
}

/** The Europe/Rome wall clock at UTC second `t`. */
export const romeTime = (t: number): RomeTime => {
  const local = t + romeOffset(t),
    days = Math.floor(local / DAY),
    into = local - days * DAY
  return {
    ...civilFromDays(days),
    hour: Math.floor(into / 3600),
    minute: Math.floor((into % 3600) / 60),
    second: into % 60,
  }
}

/** Rome's calendar day at UTC second `t` (days since 1970-01-01) and how far into it the wall clock reads, seconds (0 at midnight). */
export const romeDay = (t: number): { readonly day: number; readonly second: number } => {
  const local = t + romeOffset(t),
    day = Math.floor(local / DAY)
  return { day, second: local - day * DAY }
}

/** Working day (Monday–Friday), Saturday, or holiday: which day profile the traffic follows and whether the truck ban holds. */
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
