import assert from "node:assert/strict"
import { test } from "node:test"

import { civilFromDays, DAY, daysFromCivil, romeDay, utcFromRome } from "../../sky/calendar.ts"
import { orographic } from "../../sky/climate.ts"
import { advanceWeather, initialWeather } from "../../sky/weather.ts"
import {
  DISCHARGE,
  DROUGHT,
  drynessOf,
  FLOW,
  initialRivers,
  petAt,
  riversAfter,
  specificDischarge,
} from "../flow.ts"

// Calibration: 30 years of the game's weather at the shipped map's place, an hour a step, through the catchment model, against the
// Torrente Aulella at Soliera (208 km², ARPAL Annali Idrologici 2017, part II: the 1956–2012 years it was gauged). Its December and
// January run 21 % and 42 % low: the gauge's winters carry the autumn's water over (January's runoff is 1.45 times its rain), which
// two reservoirs fitted to the whole year do not.

/** Soliera's monthly mean flows, January to December, m³/s, and the flows exceeded on so many days a year (its duration curve). */
const SOLIERA = {
  area: 208,
  mean: 8.51,
  months: [15.49, 11.81, 9.0, 10.99, 7.69, 4.74, 2.53, 2.94, 4.39, 7.02, 12.01, 13.86],
  duration: [
    [10, 44.2],
    [30, 20.25],
    [60, 12.49],
    [91, 8.95],
    [135, 6.56],
    [182, 4.78],
    [274, 2.47],
    [355, 1.07],
  ],
} as const
const YEARS = 30,
  STEP = 3600

/**
 * Hourly flows at Soliera over YEARS years from 2001 (after a year's run-in), with each hour's month, each whole year's
 * highest, the year's evapotranspiration, and the soil store's share of its capacity each June–September hour and its low
 * each summer.
 */
const run = (() => {
  const from = utcFromRome(daysFromCivil(2000, 1, 1) * DAY),
    start = from + 365 * DAY
  let weather = initialWeather(from, 12345),
    rivers = { snow: 0, soil: FLOW.capacity / 2, low: FLOW.capacity / 2, quick: 0, slow: 0 }
  const flows: Array<number> = [],
    months: Array<number> = [],
    summer: Array<number> = [],
    lows = new Map<number, number>(),
    dryest = new Map<number, number>(),
    peaks = new Map<number, number>()
  let pet = 0
  for (let t = from + STEP; t < start + YEARS * 365.25 * DAY; t += STEP) {
    const before = weather.precip
    weather = advanceWeather(weather, t, STEP)
    rivers = riversAfter(
      rivers,
      { precip: (before + weather.precip) / 2, anomaly: weather.anomaly },
      t,
      STEP,
    )
    if (t < start) continue
    const { year, month } = civilFromDays(romeDay(t).day),
      share = rivers.soil / FLOW.capacity
    flows.push(specificDischarge(rivers, FLOW) * SOLIERA.area)
    months.push(month - 1)
    // The run starts on 31 December 2000: only whole years have a highest.
    if (year > 2000) peaks.set(year, Math.max(peaks.get(year) ?? 0, flows.at(-1)!))
    pet += petAt(t)
    dryest.set(year, Math.max(dryest.get(year) ?? 0, drynessOf(rivers, t)))
    if (month < 6 || month > 9) continue
    summer.push(share)
    lows.set(year, Math.min(lows.get(year) ?? 1, share))
  }
  return {
    flows,
    months,
    pet: pet / YEARS,
    summer,
    peaks: [...peaks.values()].sort((a, b) => a - b),
    lows: [...lows.values()].sort((a, b) => a - b),
    dryest: [...dryest.values()].sort((a, b) => a - b),
  }
})()

test("the rivers' mean and their seasons: the Aulella at Soliera within 10 % over the year, wet winters, low summers", () => {
  const mean = run.flows.reduce((a, b) => a + b, 0) / run.flows.length
  assert.ok(
    Math.abs(mean / SOLIERA.mean - 1) < 0.1,
    `${mean.toFixed(2)} m³/s against ${SOLIERA.mean}`,
  )
  const monthly = SOLIERA.months.map((_, m) => {
    let sum = 0,
      n = 0
    run.months.forEach((month, k) => {
      if (month === m) [sum, n] = [sum + run.flows[k]!, n + 1]
    })
    return sum / n
  })
  monthly.forEach((q, m) =>
    // Within half again either way, three quarters below: the winters run low (above).
    assert.ok(
      q / SOLIERA.months[m]! < 1.5 && SOLIERA.months[m]! / q < 1.75,
      `month ${m + 1}: ${q.toFixed(2)} m³/s against ${SOLIERA.months[m]}`,
    ),
  )
  const winter = (monthly[10]! + monthly[11]! + monthly[0]! + monthly[1]!) / 4,
    summer = (monthly[6]! + monthly[7]!) / 2
  assert.ok(
    winter > 3 * summer,
    `November–February ${winter.toFixed(2)}, July–August ${summer.toFixed(2)}`,
  )
})

test("the rivers' flow-duration curve: each flow exceeded on so many days a year within a quarter of Soliera's", () => {
  const sorted = [...run.flows].sort((a, b) => b - a)
  for (const [days, flow] of SOLIERA.duration) {
    const q = sorted[Math.floor((days / 365) * sorted.length)]!
    assert.ok(
      Math.abs(q / flow - 1) < 0.25,
      `exceeded ${days} days a year: ${q.toFixed(2)} against ${flow}`,
    )
  }
})

test("the usual flow and the yearly flood: DISCHARGE holds the median hour's flow and the median year's highest within 2 %", () => {
  const sorted = [...run.flows].sort((a, b) => a - b),
    median = (values: ReadonlyArray<number>) =>
      (values[(values.length - 1) >> 1]! + values[values.length >> 1]!) / 2
  assert.equal(run.peaks.length, YEARS)
  for (const [name, flow] of [
    ["usual", median(sorted)],
    ["yearly", median(run.peaks)],
  ] as const) {
    const q = DISCHARGE[name] * SOLIERA.area
    assert.ok(
      Math.abs(q / flow - 1) < 0.02,
      `${name}: ${q.toFixed(2)} m³/s against ${flow.toFixed(2)}`,
    )
  }
})

test("evapotranspiration: Thornthwaite's from the climate's normals at the catchments' mean height is 685 mm a year", () => {
  assert.ok(Math.abs(run.pet - 685) < 5, `${run.pet.toFixed(0)} mm`)
})

/** The rivers with `share` of the soil store's capacity in the soil, and `low` the season's lowest so far (the soil's by default). */
const store = (share: number, low = share) => ({
  snow: 0,
  soil: share * FLOW.capacity,
  low: low * FLOW.capacity,
  quick: 0,
  slow: 0,
})
/** UTC second of Rome's `hour`:00 on a civil date. */
const at = (year: number, month: number, day: number, hour = 12) =>
  utcFromRome(daysFromCivil(year, month, day) * DAY + hour * 3600)

test("the woods' drought: the soil store's June–September low stays above DROUGHT.from nine summers in ten, DROUGHT.full is the lowest, and the summers' median is no drought", () => {
  assert.equal(run.lows.length, YEARS)
  // Above it in 27 of the 30 summers: the third lowest of their lows.
  assert.ok(Math.abs(run.lows[2]! - DROUGHT.from) < 5e-4, `${run.lows[2]}`)
  assert.ok(Math.abs(run.lows[0]! - DROUGHT.full) < 5e-4, `${run.lows[0]}`)
  const median = [...run.summer].sort((a, b) => a - b)[run.summer.length >> 1]!
  const july = at(2027, 7, 15)
  assert.equal(drynessOf(store(median), july), 0, `median ${median}`)
  assert.equal(drynessOf(store(DROUGHT.from), july), 0)
  assert.equal(drynessOf(store(DROUGHT.full), july), 1)
  assert.equal(drynessOf(store(0), july), 1)
  // Halfway between the two, halfway dry.
  assert.ok(Math.abs(drynessOf(store((DROUGHT.from + DROUGHT.full) / 2), july) - 0.5) < 1e-9)
})

test("the woods' drought over the 30 years: a usual summer browns nothing, the driest browns an exposed crown fully", () => {
  const { dryest } = run
  // Nine summers in ten brown nothing; the May–November low (wider than the June–September one the threshold is set on) leaves a hair of browning in one more.
  assert.ok(dryest.filter((dry) => dry === 0).length >= 28, dryest.join(", "))
  assert.ok(dryest[28]! < 0.01, dryest.join(", "))
  assert.equal(dryest.at(-1), 1, "the driest year's browning")
  assert.equal(dryest[dryest.length >> 1], 0, "the median year's")
})

test("a drought holds through a shower: 2 mm of rain on the driest store leaves the browning where it was, where the store as it stands would green it", () => {
  const july = at(2027, 7, 15),
    dry = store(DROUGHT.full)
  const wet = riversAfter(
    dry,
    { precip: 2 / (orographic(667) * FLOW.gain), anomaly: 0 },
    july,
    3600,
  )
  assert.ok(wet.soil - dry.soil > 1, `${wet.soil - dry.soil} mm soaked in`)
  assert.equal(drynessOf(wet, july), 1)
  assert.equal(drynessOf({ ...wet, low: wet.soil }, july), 0, "the soil as it stands reads green")
})

test("the season's low: it follows the soil down from May to 1 December, and starts again from the soil while no browning shows", () => {
  const rain = { precip: 0, anomaly: 0 }
  assert.equal(riversAfter(store(0.2, 0.1), rain, at(2027, 7, 15), 3600).low, 0.1 * FLOW.capacity)
  assert.ok(riversAfter(store(0.05, 0.1), rain, at(2027, 7, 15), 3600).low < 0.05 * FLOW.capacity)
  for (const [month, day] of [
    [1, 15],
    [4, 20],
    [12, 2],
  ] as const) {
    const after = riversAfter(store(0.2, 0.1), rain, at(2027, month, day), 3600)
    assert.equal(after.low, after.soil, `${month}/${day}`)
  }
})

test("the woods' drought eases in over May, holds through the autumn's colouring to 10 November and eases out over three weeks: no step from one hour to the next", () => {
  const low = store(0)
  const hours = (from: number, to: number) => {
    const out: Array<number> = []
    for (let t = from; t <= to; t += 3600) out.push(drynessOf(low, t))
    return out
  }
  const bound = 0.002
  for (const walk of [
    hours(at(2027, 4, 20, 0), at(2027, 6, 5, 0)),
    hours(at(2027, 9, 20, 0), at(2027, 12, 5, 0)),
  ])
    walk.forEach(
      (dry, k) =>
        k > 0 && assert.ok(Math.abs(dry - walk[k - 1]!) < bound, `${walk[k - 1]} to ${dry}`),
    )
  assert.equal(drynessOf(low, at(2027, 4, 30, 23)), 0)
  assert.equal(drynessOf(low, at(2027, 4, 30)), 0)
  assert.equal(drynessOf(low, at(2027, 6, 15)), 1)
  assert.equal(drynessOf(low, at(2027, 9, 30, 23)), 1)
  // Held through the plain's colouring (its crowns' faces turn by 10 November), fading after it.
  assert.equal(drynessOf(low, at(2027, 11, 9)), 1)
  const fading = drynessOf(low, at(2027, 11, 20))
  assert.ok(fading > 0.3 && fading < 0.7, `${fading}`)
  assert.equal(drynessOf(low, at(2027, 12, 2)), 0)
  assert.equal(drynessOf(low, at(2027, 1, 15)), 0)
})

test("a new game's rivers: the year before its start under the same weather, the same for the same start and seed", () => {
  const start = utcFromRome(daysFromCivil(2026, 10, 22) * DAY + 8 * 3600)
  assert.deepEqual(initialRivers(start, 7), initialRivers(start, 7))
  const spread = [1, 2, 3, 4, 5, 6].map(
    (seed) => specificDischarge(initialRivers(start, seed), FLOW) * SOLIERA.area,
  )
  // Late October: from a dry autumn's trickle to a spate after a wet week, around the month's 7 m³/s, under the flow the 30
  // years pass on two days a year.
  const spate = [...run.flows].sort((a, b) => b - a)[Math.floor((2 / 365) * run.flows.length)]!
  assert.ok(
    Math.min(...spread) > 0.5 && Math.max(...spread) < spate,
    `${spread.join(", ")} against ${spate}`,
  )
  assert.ok(new Set(spread).size > 1, "the weather before differs by seed")
})
