// The saved form of a day's weather plan (`Weather.plan` in schema.ts), which plan.ts draws.
import * as v from "valibot"

import { EVENTS, FOGS, INTENSITIES, SKIES } from "./regimes.ts"

const finite = v.pipe(v.number(), v.finite())
const integer = v.pipe(v.number(), v.safeInteger())

/**
 * A day of weather as the weather plans it at Rome's midnight (plan.ts), times as seconds since that
 * Rome day's midnight (a day the clocks change lasts 23 or 25 hours): the `day` (Rome's calendar day, days
 * since 1970-01-01), whether it has been `drawn` (not yet in a new game before its first step) and `from`
 * when it holds (before it, a new game's calm, clear start; 0 on any other day).
 * Whether the day is `wet` (at least 1 mm at sea level); a wet day's `event` regime between `start` and
 * `end` at `precip` mm/h at sea level, its `intensity` class; the day's `sky` (a dry day's regime, a wet
 * day's around its rain); a dry day's `fog` until `lift`, and its strong wind from `windyFrom` to
 * `windyTo`; and the day's `airMass`, its departure from the normal temperature (°C).
 */
export const Plan = v.object({
  day: integer,
  drawn: v.boolean(),
  from: integer,
  wet: v.boolean(),
  event: v.picklist(EVENTS),
  intensity: v.picklist(INTENSITIES),
  start: integer,
  end: integer,
  precip: finite,
  sky: v.picklist(SKIES),
  fog: v.picklist(FOGS),
  lift: integer,
  windyFrom: integer,
  windyTo: integer,
  airMass: finite,
})
