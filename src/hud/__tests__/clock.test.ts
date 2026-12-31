import assert from "node:assert/strict"
import { test } from "node:test"

import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { airAt, celsiusAt } from "../../sim/sky/climate.ts"
import { conditionsAt } from "../../sim/sky/local.ts"
import { describeWeather } from "../../sim/sky/readout.ts"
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

// The readout reads as the HUD's other labels do, Italian with the English in small type beside it
// (the user's choice of 2026-12-31): it was English alone.
test("the weather readout gives the Italian word for the sim's weather where the player stands, the sim's English word beside it, and the air's temperature there, to the whole degree", () => {
  const weather = setWeather(initialWeather(JANUARY, 1), { regime: "rain", settle: true }, JANUARY)!
  const sky = { seconds: JANUARY, weather }
  for (const { x, y, z } of [SPAWN, SAGRO]) {
    const word = describeWeather(weather, conditionsAt(JANUARY, weather, x, y, z))
    const readout = weatherReadout(sky, x, y, z)
    assert.equal(readout.english, word.toLowerCase())
    assert.equal(readout.temperature, `${Math.round(celsiusAt(airAt(JANUARY, weather), z))} °C`)
  }
  const valley = weatherReadout(sky, SPAWN.x, SPAWN.y, SPAWN.z)
  assert.deepEqual([valley.word, valley.english], ["Pioggia", "rain"], "rain on the valley floor")
  assert.match(valley.temperature, /^\d+ °C$/)
  const crest = weatherReadout(sky, SAGRO.x, SAGRO.y, SAGRO.z)
  assert.deepEqual([crest.word, crest.english], ["Neve", "snow"], "snow on the crest")
  assert.match(crest.temperature, /^(0|-?[1-9]\d*) °C$/, "at 0 °C, never a negative zero")
})
