import assert from "node:assert/strict"
import { test } from "node:test"

import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { airAt, celsiusAt } from "../../sim/sky/climate.ts"
import type { REGIMES } from "../../sim/sky/regimes.ts"
import { initialWeather, setWeather } from "../../sim/sky/weather.ts"
import { clockText, weatherReadout } from "../clock.ts"

/** The Monzone spawn, on the valley floor (x east, y north, z m a.s.l.), and the top of Monte Sagro. */
const SPAWN = { x: -412.9, y: 438.1, z: 209 } as const
const SAGRO = { x: 2364, y: -5129, z: 1748 } as const
/** 15 January 2027, 13:00 in Rome. */
const JANUARY = utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 13 * 3600)

test("the clock reads a 24-hour HH:MM, the minutes cut as a clock cuts them", () => {
  assert.equal(clockText(0), "00:00")
  assert.equal(clockText(23400), "06:30")
  assert.equal(clockText(86399), "23:59")
  assert.equal(clockText(12 * 3600 + 30 * 60 + 59), "12:30", "a second before 12:31")
})

test("the weather readout gives an icon and the Italian word for the sim's weather where the player stands, and the air's temperature there, to the whole degree", () => {
  const weather = setWeather(initialWeather(JANUARY, 1), { regime: "rain", settle: true }, JANUARY)!
  const sky = { seconds: JANUARY, weather }
  const valley = weatherReadout(sky, SPAWN.x, SPAWN.y, SPAWN.z)
  assert.deepEqual([valley.icon, valley.word], ["rain", "Pioggia"], "rain on the valley floor")
  const crest = weatherReadout(sky, SAGRO.x, SAGRO.y, SAGRO.z)
  assert.deepEqual([crest.icon, crest.word], ["snow", "Neve"], "snow on the crest")
  for (const [readout, { z }] of [
    [valley, SPAWN],
    [crest, SAGRO],
  ] as const) {
    assert.equal(readout.temperature, `${Math.round(celsiusAt(airAt(JANUARY, weather), z))}°`)
    assert.match(readout.temperature, /^(0|-?[1-9]\d*)°$/, "at 0°, never a negative zero")
  }
})

test("the weather icon is the sun by day and the moon by night under a clear sky, windy or not, and a cloud under cover or in fog", () => {
  const icon = (regime: (typeof REGIMES)[number], seconds: number) => {
    const weather = setWeather(initialWeather(seconds, 1), { regime, settle: true }, seconds)!
    return weatherReadout({ seconds, weather }, SPAWN.x, SPAWN.y, SPAWN.z).icon
  }
  const night = JANUARY + 10 * 3600
  for (const regime of ["clear", "fair", "windy"] as const)
    assert.deepEqual([icon(regime, JANUARY), icon(regime, night)], ["sun", "moon"], regime)
  for (const regime of ["cloudy", "fog"] as const)
    assert.deepEqual([icon(regime, JANUARY), icon(regime, night)], ["cloud", "cloud"], regime)
  assert.equal(icon("storm", JANUARY), "rain")
})
