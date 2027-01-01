/**
 * The sun's day as the ambient life reads it every frame: sunrise and sunset on the Rome day, worked
 * out once a day.
 *
 * @module render/ambient-life/daylight
 */
import { romeDay } from "../../sim/sky/calendar.ts"
import { type SunTimes, sunTimes } from "../../sim/sky/day.ts"

/** The Rome day last asked for and its sun. */
let last: { readonly day: number; readonly sun: SunTimes | undefined } | undefined

/** `sunTimes` of UTC second `t`, kept for the rest of its Rome day. */
export const sunOfDay = (t: number): SunTimes | undefined => {
  const { day } = romeDay(t)
  if (last?.day !== day) last = { day, sun: sunTimes(t) }
  return last.sun
}
