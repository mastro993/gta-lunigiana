import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Random } from "@typeonce/ritmo-math"

import { inPlay, MAP, outlineDistance } from "../../map/index.ts"
import type { LightningValue, WeatherValue } from "../../schema.ts"
import { screenAxes } from "../../view.ts"
import { DAY, daysFromCivil, romeDay, utcFromRome } from "../calendar.ts"
import {
  airAt,
  celsiusAt,
  freezingLevel,
  NO_SNOW,
  rainCooling,
  seasonSnowLine,
} from "../climate.ts"
import { MAX_RATE, SECONDS_RANGE, setClock } from "../clock.ts"
import {
  conditionsAt,
  DRY,
  fogAt,
  fogLayers,
  groundAt,
  HIGHEST_SNOW,
  SNOW_ASPECT,
  SNOW_REACH,
  snowCoverAt,
  windAt,
} from "../local.ts"
import { place, providePlace } from "../place.ts"
import { calmPlan, dayWarmth, planFor, rainingAt, regimeAt } from "../plan.ts"
import { describeWeather } from "../readout.ts"
import { EVENTS, isRegime, REGIME_SPECS, REGIMES, SKIES } from "../regimes.ts"
import { advanceWeather, initialWeather, setWeather, stormStep } from "../weather.ts"

/** UTC second of `year`-`month`-`day` `hour`:`minute` UTC. */
const utc = (year: number, month: number, day: number, hour = 0, minute = 0) =>
  daysFromCivil(year, month, day) * DAY + hour * 3600 + minute * 60
const OCTOBER = 1792648800
const JANUARY = utc(2027, 1, 15, 13)
/** Draws that fail the test: a step that should draw nothing. */
const never: Random.Random = { ...Random.make(0), next: () => assert.fail("drew a number") }
/** The map's low ground, m a.s.l. */
const FLOOR = place().floor
/** A new game at `t` whose day is already drawn, dry and clear: nothing is drawn until the next midnight. */
const fresh = (t: number): WeatherValue => {
  const weather = initialWeather(t, 1)
  return { ...weather, plan: { ...weather.plan, drawn: true, from: 0 } }
}
/** `weather` forced to `regime` and settled at `t`. */
const settledAt = (weather: WeatherValue, regime: (typeof REGIMES)[number], t: number) =>
  setWeather(weather, { regime, settle: true }, t)!
/** `weather` run `seconds` game seconds from `t` in steps of `rate`. */
const run = (weather: WeatherValue, t: number, seconds: number, rate: number) => {
  let w = weather
  for (let s = rate; s <= seconds; s += rate) w = advanceWeather(w, t + s, rate)
  return w
}

test("regimes: each has a name, a description and targets in range, in words that fit any map; a plan's events and skies are regimes", () => {
  for (const id of REGIMES) {
    const spec = REGIME_SPECS[id]
    assert.ok(
      spec.label.length > 0 && spec.description.length >= 60 && spec.description.endsWith("."),
      id,
    )
    assert.ok(
      spec.cloud >= 0 &&
        spec.cloud <= 1 &&
        spec.fog >= 0 &&
        spec.fog <= 1 &&
        spec.storm >= 0 &&
        spec.storm <= 1 &&
        spec.gust >= 1,
      id,
    )
    assert.ok(
      !/Libeccio|Tramontana|\bBora\b|Lucido|Lunigiana|Apuan|valley|ridge/i.test(
        spec.label + spec.description,
      ),
      `${id}: no place's names`,
    )
  }
  assert.ok([...EVENTS, ...SKIES].every(isRegime))
})

test("a new game: clear and calm at the clear regime's targets with its weather seed, dry, the season's snow line, a calm plan the first step draws", () => {
  const october = initialWeather(OCTOBER, 0x1a2b3c4d)
  assert.deepEqual(
    [
      october.seed,
      october.regime,
      october.forced,
      october.cloud,
      october.precip,
      october.storm,
      october.wet,
      october.anomaly,
    ],
    [0x1a2b3c4d, "clear", false, REGIME_SPECS.clear.cloud, 0, 0, 0, 0],
  )
  assert.deepEqual(october.plan, calmPlan(OCTOBER))
  // The season's line, none where it stands SNOW_REACH or more over the map's top: no face of the map holds snow there. On
  // 1 October it stands far over any; on 22 October (2222 m) it stands within reach of the top since Fivizzano's crest (1856 m)
  // joined lucido's (1799 m), and the top is now the Alpe di Succiso's 2018.3 m, beyond the play area in Emilia (Comano's
  // part, issue #23), whose steepest north faces hold some.
  const top = Math.max(...MAP.tiles.map((t) => t.zmax)) / 10,
    season = (t: number) => (seasonSnowLine(t) >= top + SNOW_REACH ? NO_SNOW : seasonSnowLine(t))
  const first = utc(2026, 10, 1, 6)
  assert.ok(seasonSnowLine(first) > top + SNOW_REACH, `${seasonSnowLine(first)} m`)
  assert.equal(initialWeather(first, 1).snowLine, NO_SNOW)
  assert.equal(october.snowLine, season(OCTOBER))
  // Mid-January: snow on level ground from MODIS's 926 m over Lunigiana, 28 m higher at the map's latitude (9 km south of its
  // window's middle); mid-July none.
  const line = initialWeather(JANUARY, 1).snowLine
  assert.ok(
    line === seasonSnowLine(JANUARY) && line > 900 && line < 1000,
    `January starts with snow on the high ground from ${line} m`,
  )
  assert.equal(initialWeather(utc(2027, 7, 15, 12), 1).snowLine, NO_SNOW)
  assert.ok(Ops.hypot(october.cellX, october.cellY) > 50000, "no storm near")
})

test("setClock: seconds rounded and kept in range, the rate a whole number from 0 to an hour a step; a request with no number in it is dropped", () => {
  const clock = { seconds: OCTOBER, rate: 1 }
  /** A request with both numbers, whatever they are. */
  const both = (seconds: number, rate: number) => ({ seconds, rate })
  assert.deepEqual(setClock(clock, { rate: 60.4 }), { seconds: OCTOBER, rate: 60 })
  assert.deepEqual(setClock(clock, { seconds: OCTOBER + 0.6 }), { seconds: OCTOBER + 1, rate: 1 })
  assert.deepEqual(setClock(clock, { seconds: 0, rate: -3 }), {
    seconds: SECONDS_RANGE.min,
    rate: 0,
  })
  assert.deepEqual(setClock(clock, { seconds: 1e12, rate: 1e9 }), {
    seconds: SECONDS_RANGE.max,
    rate: MAX_RATE,
  })
  assert.deepEqual(
    setClock(clock, both(Number.NaN, 10)),
    { seconds: OCTOBER, rate: 10 },
    "the number in it still applies",
  )
  assert.equal(setClock(clock, {}), undefined)
  assert.equal(setClock(clock, both(Infinity, Number.NaN)), undefined)
})

test("setWeather: forces a regime, settles it at once when asked, hands the weather back to its day's plan; a regime that is none is dropped", () => {
  const start = fresh(OCTOBER)
  const forced = setWeather(start, { regime: "rain" }, OCTOBER)!
  assert.deepEqual(
    [forced.regime, forced.forced, forced.cloud, forced.precip],
    ["rain", true, start.cloud, 0],
    "forced: the values still ease",
  )
  const rain = settledAt(start, "rain", OCTOBER),
    { precip } = REGIME_SPECS.rain
  // Its air: the day's air mass, the dry day's warmth, cooled by the rain falling.
  assert.deepEqual(
    [rain.cloud, rain.precip, rain.wet, rain.anomaly],
    [1, precip, 1, start.plan.airMass + dayWarmth(start.plan) - rainCooling(precip)],
  )
  assert.deepEqual(
    setWeather(rain, { regime: null }, OCTOBER),
    { ...rain, forced: false, regime: "clear" },
    "back to the plan's regime now",
  )
  const back = setWeather(rain, { regime: null, settle: true }, OCTOBER)!
  assert.deepEqual(
    [back.forced, back.regime, back.cloud, back.precip],
    [false, "clear", REGIME_SPECS.clear.cloud, 0],
    "and settled on it",
  )
  // @ts-expect-error -- the dev console can send anything
  assert.equal(setWeather(start, { regime: "hail" }, OCTOBER), undefined)
  const snow = settledAt(fresh(JANUARY), "snow", JANUARY)
  assert.ok(
    Math.abs(snow.snowLine - freezingLevel(airAt(JANUARY, snow))) < 1e-6 &&
      snow.snowLine < initialWeather(JANUARY, 1).snowLine,
    `settled snow lies down to the freezing level: ${snow.snowLine} m`,
  )
})

test("setWeather: settling the plan's own rain takes the plan's rate; forcing another regime its usual one", () => {
  // A day drawn wet, in the middle of its rain.
  let plan = calmPlan(OCTOBER),
    seed = 0
  while (!plan.wet || plan.event !== "rain") plan = planFor(calmPlan(OCTOBER), OCTOBER + 1, ++seed)
  const t = utcFromRome(plan.day * DAY) + (plan.start + plan.end) / 2,
    weather = { ...initialWeather(OCTOBER, 1), plan }
  assert.equal(regimeAt(plan, t), "rain")
  assert.equal(settledAt(weather, "rain", t).precip, plan.precip)
  assert.equal(settledAt(weather, "storm", t).precip, REGIME_SPECS.storm.precip)
})

test("setWeather: settling lays the season's snow line for the clock's date, or the snow down to the freezing level where it falls", () => {
  // A deep January snowfall, then the clock moved to 1 March and to mid-July (the dev menu's date) and the weather settled.
  const deep = { ...fresh(JANUARY), snowLine: 400 },
    march = utc(2027, 3, 1, 11)
  const clear = setWeather(deep, { regime: "clear", settle: true }, march)!
  assert.ok(
    clear.snowLine === seasonSnowLine(march) && clear.snowLine > 1300 && clear.snowLine < 1450,
    `March's season: ${clear.snowLine} m`,
  )
  assert.equal(
    setWeather(deep, { regime: "clear", settle: true }, utc(2027, 7, 15, 12))!.snowLine,
    NO_SNOW,
  )
  const snowing = setWeather(deep, { regime: "snow", settle: true }, march)!
  const level = freezingLevel(airAt(march, snowing))
  assert.ok(
    level < clear.snowLine && Math.abs(snowing.snowLine - level) < 1e-6,
    `a March snowfall settles down to ${level} m`,
  )
  // Unsettled, a forced regime leaves the snow where it lay.
  assert.equal(setWeather(deep, { regime: "clear" }, march)!.snowLine, 400)
})

test("advance: the clock standing still changes nothing while its day lasts; a forced regime keeps its day's plan; a new game's first step draws its day", () => {
  const start = fresh(OCTOBER)
  assert.equal(advanceWeather(start, OCTOBER + 3600, 0), start)
  const forced = settledAt(start, "storm", OCTOBER)
  const later = advanceWeather(forced, OCTOBER + 600, 600)
  assert.deepEqual([later.regime, later.forced, later.plan], ["storm", true, forced.plan])
  const first = advanceWeather(initialWeather(OCTOBER, 1), OCTOBER + 1, 1)
  assert.ok(first.plan.drawn && first.regime === "clear", "drawn, still in the calm start")
})

// Regression: with the clock stopped, a time set later the same day kept the regime of the hour it left, so the dev menu read "Clear"
// while the day's plan said "Overcast", until the clock ran again.
test("advance: with the clock stopped, a clock moved within its day takes the plan's regime at the new hour, easing nothing", () => {
  let moved = 0
  for (let seed = 1; seed <= 40; seed++) {
    const plan = planFor(calmPlan(OCTOBER), OCTOBER + 1, seed),
      midnight = utcFromRome(plan.day * DAY)
    const morning = midnight + 6 * 3600,
      evening = midnight + 21 * 3600
    const before = { ...fresh(OCTOBER), seed, plan, regime: regimeAt(plan, morning) }
    const after = advanceWeather(before, evening, 0)
    assert.deepEqual(
      [after.plan, after.regime, after.cloud],
      [plan, regimeAt(plan, evening), before.cloud],
      `seed ${seed}: the evening's regime, nothing eased`,
    )
    if (after.regime !== before.regime) moved++
    assert.equal(
      advanceWeather({ ...before, forced: true }, evening, 0).regime,
      before.regime,
      `seed ${seed}: a forced regime stays`,
    )
  }
  assert.ok(moved > 0, "some days change regime between 06:00 and 21:00")
})

// Regression: with the clock stopped, a date set in the dev menu kept the old day's plan, so Auto and Settle settled on what it held at
// that hour (its rain rate included), and the menu counted down to its changes, until the clock ran again.
test("advance and setWeather: with the clock stopped, a clock moved to another day takes that day's plan, easing nothing; Auto and Settle settle on it", () => {
  for (let seed = 1; seed <= 40; seed++) {
    // A rainy day, in the middle of its rain, then the clock stopped and set nine days on at the same hour.
    let plan = calmPlan(OCTOBER),
      tries = seed * 1000
    while (!plan.wet || plan.event !== "rain")
      plan = planFor(calmPlan(OCTOBER), OCTOBER + 1, ++tries)
    const t = utcFromRome(plan.day * DAY) + (plan.start + plan.end) / 2,
      rainy = settledAt({ ...fresh(OCTOBER), seed: tries, plan }, "rain", t)
    const later = t + 9 * DAY,
      today = planFor(plan, later, tries)
    const stopped = advanceWeather({ ...rainy, forced: false }, later, 0)
    assert.deepEqual(
      [stopped.plan, stopped.regime, stopped.cloud, stopped.precip],
      [today, regimeAt(today, later), rainy.cloud, rainy.precip],
      `seed ${tries}: the new day's plan, nothing eased`,
    )
    assert.equal(advanceWeather(stopped, later, 0), stopped, "and nothing more while the day lasts")
    const auto = setWeather(rainy, { regime: null, settle: true }, later)!,
      rain = settledAt(rainy, "rain", later)
    assert.deepEqual(
      [auto.plan, auto.regime, auto.cloud],
      [today, regimeAt(today, later), REGIME_SPECS[regimeAt(today, later)].cloud],
      `seed ${tries}: Auto settles on the new day`,
    )
    assert.deepEqual(
      [rain.plan, rain.precip],
      [
        today,
        today.event === "rain" && rainingAt(today, later) ? today.precip : REGIME_SPECS.rain.precip,
      ],
      `seed ${tries}: forced rain at the new day's rate`,
    )
  }
})

test("advance: every value eases toward its regime's targets over game time, in one long step as in many short ones; rain waits for the clouds", () => {
  const rain = { ...fresh(OCTOBER), regime: "rain" as const, forced: true }
  const once = advanceWeather(rain, OCTOBER + 1800, 1800),
    steps = run(rain, OCTOBER, 1800, 1)
  for (const key of ["cloud", "wind", "fog", "anomaly"] as const)
    assert.ok(Math.abs(once[key] - steps[key]) < 1e-9, key)
  // Cloud eases with a 30-minute time constant: 63% of the way in half an hour.
  assert.ok(Math.abs((once.cloud - rain.cloud) / (1 - rain.cloud) - (1 - Ops.exp(-1))) < 1e-9)
  const early = run(rain, OCTOBER, 600, 60)
  assert.ok(early.cloud < 0.7 && early.precip === 0, "no rain from a clear sky in ten minutes")
  const hour = run(rain, OCTOBER, 7200, 60)
  assert.ok(
    hour.precip > 0.75 * REGIME_SPECS.rain.precip && hour.wet > 0.5,
    `after two hours: ${hour.precip} mm/h, wet ${hour.wet}`,
  )
})

test("ground: rain soaks the road within half an hour, and it dries over hours in the sun", () => {
  const rain = settledAt({ ...fresh(OCTOBER), wet: 0 }, "rain", OCTOBER)
  const soaked = run({ ...rain, wet: 0 }, OCTOBER, 1800, 60)
  assert.ok(soaked.wet > 0.9, `${soaked.wet}`)
  const sun = settledAt({ ...fresh(OCTOBER), wet: 1 }, "clear", OCTOBER)
  const hour = run({ ...sun, wet: 1 }, utc(2026, 10, 22, 9), 3600, 60)
  assert.ok(hour.wet > 0.6 && hour.wet < 0.85, `an hour of October sun: ${hour.wet}`)
  assert.ok(run({ ...sun, wet: 1 }, utc(2026, 10, 22, 9), 6 * 3600, 60).wet < 0.2, "six hours")
})

test("ground: overcast drizzle damps a dry road slowly, over hours, and never soaks it", () => {
  for (const t of [OCTOBER, JANUARY]) {
    const drizzle = { ...settledAt(fresh(t), "overcast", t), wet: 0 }
    const hour = run(drizzle, t, 3600, 60).wet,
      six = run(drizzle, t, 6 * 3600, 60).wet
    assert.ok(
      hour > 0.03 && hour < 0.15 && six > 0.2 && six < 0.5,
      `${t}: an hour ${hour}, six hours ${six}`,
    )
    assert.ok(
      settledAt(fresh(t), "overcast", t).wet > six && settledAt(fresh(t), "overcast", t).wet < 0.6,
      "settled: the balance",
    )
  }
})

// Regression: snowmelt on the ridges wet the whole map in the share of its ground under the snow, sunny valley roads 1000 m below
// it too.
test("ground: snow melting on a mild day wets only the band under its edge, the low ground below stays dry; in a frost nothing gets wet", () => {
  // A new game on 15 January (the season's snow line, about 1490 m), clear all day: it thaws from 08:00 to 14:00.
  const morning = utc(2027, 1, 15, 7),
    afternoon = morning + 6 * 3600,
    start = fresh(morning).snowLine
  const january = run(settledAt(fresh(morning), "clear", morning), morning, 6 * 3600, 60),
    air = airAt(afternoon, january)
  assert.ok(
    january.snowLine > start && january.wet === 0,
    `a thaw from ${start} m: line ${january.snowLine} m, wet ${january.wet}`,
  )
  const band = Array.from({ length: 200 }, (_, k) =>
    groundAt(january, k * 7, 0, january.snowLine - 40, air),
  )
  assert.ok(
    celsiusAt(air, january.snowLine) > 1 && band.some((g) => g.wet > 0.5),
    "meltwater just under the snow",
  )
  assert.deepEqual(groundAt(january, 0, 0, FLOOR + 100, air), DRY, "the low ground 1000 m below")
  // Snow down to 400 m: the band runs just above the low ground, which stays dry.
  const low = run(
    { ...settledAt(fresh(morning), "clear", morning), snowLine: 400 },
    morning,
    4 * 3600,
    60,
  )
  assert.ok(
    low.snowLine > 400 && low.wet === 0,
    `four hours of a thaw from 400 m: line ${low.snowLine} m, wet ${low.wet}`,
  )
  assert.deepEqual(groundAt(low, 0, 0, FLOOR, airAt(morning + 4 * 3600, low)), DRY)
  const evening = utc(2027, 1, 16, 17),
    windy = settledAt(fresh(evening), "windy", evening)
  const frost = run(
    { ...windy, anomaly: -12, wet: 0, snowLine: 400, plan: { ...windy.plan, airMass: -12 } },
    evening,
    4 * 3600,
    60,
  )
  assert.ok(
    frost.snowLine === 400 && frost.wet === 0,
    `a hard frost at night: line ${frost.snowLine} m, wet ${frost.wet}`,
  )
})

test("ground: in January snow covers the mountains down toward the freezing level and thaws again slowly, never below the map", () => {
  const morning = utc(2027, 1, 15, 9),
    snowing = { ...settledAt(fresh(morning), "snow", morning), snowLine: NO_SNOW }
  const after = run(snowing, morning, 4 * 3600, 60)
  const level = freezingLevel(airAt(morning + 4 * 3600, after))
  // It follows the freezing level down as it falls; the day's warming has barely begun on it.
  assert.ok(
    after.snowLine < 1600 && Math.abs(after.snowLine - level) < 100,
    `four hours of snow: line at ${after.snowLine} m, freezing level ${level} m`,
  )
  const sixteenth = utc(2027, 1, 16, 8),
    thaw = run(
      { ...settledAt(fresh(sixteenth), "clear", sixteenth), snowLine: 900 },
      sixteenth,
      8 * 3600,
      60,
    )
  assert.ok(
    thaw.snowLine > 900 && thaw.snowLine < 1300,
    `a sunny January day: snow line ${thaw.snowLine} m`,
  )
  // Each tile's lowest node (tiles.map-test.ts checks them against the tiles' heights).
  const lowest = Math.min(...MAP.tiles.map((t) => t.zmin)) / 10
  const deep = run({ ...snowing, anomaly: -20, snowLine: 200 }, JANUARY, 3600, 60)
  assert.ok(
    deep.snowLine >= lowest - 50 - 1e-9 && deep.snowLine < 200,
    "bounded just under the lowest ground",
  )
})

test("local: snow lies above the snow line's ragged edge only, and wet ground under it is snow, not water", () => {
  assert.equal(snowCoverAt(NO_SNOW, 0, 0, 1700), 0)
  assert.equal(snowCoverAt(1000, 0, 0, 900), 0)
  assert.equal(snowCoverAt(1000, 0, 0, 1100), 1)
  // Along the 1000 m contour the edge wanders by tens of metres: some points white, some bare.
  const along = Array.from({ length: 200 }, (_, k) => snowCoverAt(1000, k * 7, 0, 1000))
  assert.ok(along.some((c) => c === 0) && along.some((c) => c === 1), "a ragged edge")
  // Meltwater: dry weather, but where the air thaws the road just below the snow is wet, drier further down; in a frost it is dry.
  const mild = airAt(JANUARY, { cloud: 0, wind: 2, anomaly: 4 }),
    frost = airAt(JANUARY, { cloud: 0, wind: 2, anomaly: -8 })
  assert.ok(celsiusAt(mild, 920) > 1 && celsiusAt(frost, 1000) < 0)
  assert.deepEqual(groundAt({ wet: 0, snowLine: NO_SNOW }, 0, 0, 300, mild), DRY)
  assert.deepEqual(groundAt({ wet: 0.8, snowLine: 1000 }, 0, 0, 1100, mild), { wet: 0, snow: 1 })
  assert.deepEqual(groundAt({ wet: 0.8, snowLine: 1000 }, 0, 0, 300, mild), { wet: 0.8, snow: 0 })
  const slush = Array.from({ length: 200 }, (_, k) =>
    groundAt({ wet: 0, snowLine: 1000 }, k * 7, 0, 920, mild),
  )
  assert.ok(
    slush.every((g) => g.wet <= 1 && g.snow === 0) &&
      slush.some((g) => g.wet > 0.5) &&
      slush.some((g) => g.wet < 0.5),
    "a wet band below the snow",
  )
  assert.ok(
    Array.from({ length: 200 }, (_, k) =>
      groundAt({ wet: 0, snowLine: 1000 }, k * 7, 0, 920, frost),
    ).every((g) => g.wet === 0),
    "frozen: no meltwater",
  )
  assert.deepEqual(groundAt({ wet: 0, snowLine: 1000 }, 0, 0, 700, mild), DRY)
})

test("local: snow lies lower on north faces and higher on south ones, and none on faces steep toward bare rock", () => {
  // 30° faces, their normal half north or half south, and a 55° one: bare rock, as the terrain paints it.
  const north = () => ({ north: 0.5, up: Math.sqrt(0.75) }),
    south = () => ({ north: -0.5, up: Math.sqrt(0.75) }),
    steep = () => ({ north: 0.82, up: 0.57 })
  const mild = airAt(JANUARY, { cloud: 0, wind: 2, anomaly: 4 })
  // 150 m under a 1000 m line: past the ragged edge's 60 m reach, but within the 220 m a 30° north face holds snow lower.
  for (let k = 0; k < 200; k++) {
    assert.equal(snowCoverAt(1000, k * 7, 0, 850, north), 1, "snowy above the north face's line")
    assert.equal(
      snowCoverAt(1000, k * 7, 0, 850, south),
      0,
      "bare on a south face at the same height",
    )
    assert.equal(snowCoverAt(1000, k * 7, 0, 850), 0, "bare on level ground there")
    assert.equal(
      snowCoverAt(1000, k * 7, 0, 1300, steep),
      0,
      "bare when steep, 300 m over the line",
    )
    assert.deepEqual(groundAt({ wet: 0, snowLine: 1000 }, k * 7, 0, 850, mild, north), {
      wet: 0,
      snow: 1,
    })
    assert.equal(groundAt({ wet: 0, snowLine: 1000 }, k * 7, 0, 1300, mild, steep).snow, 0)
  }
  // A south face's line stands 220 m higher: 1150 m on it is bare, and wet with meltwater from the snow above in a thaw.
  const slush = Array.from({ length: 200 }, (_, k) =>
    groundAt({ wet: 0, snowLine: 1000 }, k * 7, 0, 1150, mild, south),
  )
  assert.ok(
    slush.every((g) => g.snow === 0) && slush.some((g) => g.wet > 0.5),
    "the meltwater band under a south face's snow",
  )
  assert.equal(SNOW_ASPECT * 0.5, 220)
  // A face too steep to hold snow takes the rain where it shows bare, above the snow line as below it.
  for (let k = 0; k < 200; k++)
    assert.deepEqual(groundAt({ wet: 1, snowLine: 1000 }, k * 7, 0, 1300, mild, steep), {
      wet: 1,
      snow: 0,
    })
})

test("ground: the season's snow on the map's highest north faces lasts while its line stands within SNOW_REACH over the top, and goes past it", () => {
  // The last morning of the autumn the season's line stands over the map's top, and so still within reach of its steepest snowy
  // north faces: 1 November over 1856 m until Bagnone's part, whose strip beyond the border gave the top Monte La Nuda's 1894.9 m
  // (at (8588, 13284), in tile 4_6) and put that morning on 31 October; Comano's part's tiles beyond the border give it the Alpe
  // di Succiso's 2018.3 m (at (5244, 19000)) and put it on 28 October (2019.6 m that morning). The line falls 34 m a day then.
  const top = Math.max(...MAP.tiles.map((t) => t.zmax)) / 10
  let t = utc(2026, 10, 1, 7)
  while (fresh(t + DAY).snowLine > top) t += DAY
  const start = fresh(t).snowLine
  assert.ok(start > top && start < top + SNOW_REACH, `${start} m`)
  assert.ok(SNOW_REACH < HIGHEST_SNOW)
  // A clear day's thaw lifts it, and the snow lasts.
  const day = run(fresh(t), t, 6 * 3600, 60)
  assert.ok(
    day.snowLine > start && day.snowLine < top + SNOW_REACH,
    `six hours on: ${day.snowLine} m`,
  )
  // A snowfall brings such a line down from where it stands, not from the map's top in one step.
  const january = utc(2027, 1, 15, 12),
    snowing = { ...settledAt(fresh(january), "snow", january), snowLine: top + 300 },
    minute = advanceWeather(snowing, january + 60, 60)
  assert.ok(
    minute.snowLine < top + 300 && minute.snowLine > top + 250,
    `a minute of snow from ${top + 300} m: ${minute.snowLine} m`,
  )
  // Past the reach no face holds any: the line is gone.
  assert.equal(
    advanceWeather({ ...fresh(t), snowLine: top + SNOW_REACH - 0.001 }, t + 5 * 3600, 3600)
      .snowLine,
    NO_SNOW,
  )
})

test("local: a January front rains on the low ground and snows on the high ground; the wind grows from 98 m a.s.l. to 2.5 times the low ground's 1550 m higher, whatever the map's floor", () => {
  const weather = settledAt(fresh(JANUARY), "rain", JANUARY)
  const low = conditionsAt(JANUARY, weather, 0, 0, FLOOR),
    high = conditionsAt(JANUARY, weather, 0, 0, 1700)
  assert.ok(
    low.rain > low.snow && high.snow > 0 && high.rain === 0,
    `${JSON.stringify(low)} ${JSON.stringify(high)}`,
  )
  assert.ok(high.snow > low.rain, "more falls on the mountains")
  assert.ok(Math.abs(celsiusAt(airAt(JANUARY, weather), FLOOR) - low.celsius) < 1e-12)
  const speed = (z: number) => Ops.hypot(windAt(weather, z).x, windAt(weather, z).y) / weather.wind
  // Counted from the sea, so that a part moving the map's floor moves no wind (the user's choice, issue #20): from 98 m, about
  // the floor before Sarzana's part (98.4 m), as the earlier parts blew then.
  const shipped = place()
  for (const floor of [shipped.floor, 0, 1000]) {
    providePlace({ ...shipped, floor })
    try {
      assert.deepEqual(
        [speed(0), speed(98), speed(98 + 1550), speed(3000)].map((v) => Math.round(v * 1e9) / 1e9),
        [1, 1, 2.5, 2.5],
        `under a floor of ${floor} m`,
      )
      assert.ok(
        Math.abs(speed(98 + 790) - (1 + (1.5 * 790) / 1550)) < 1e-9,
        `${speed(98 + 790)} 790 m up under a floor of ${floor} m`,
      )
    } finally {
      providePlace(shipped)
    }
  }
})

test("local: radiation fog fills the low ground on the mornings the day's plan brings it, clear and calm, and is gone by the afternoon; a clear sky keeps the hills free", () => {
  const clear = settledAt(fresh(JANUARY), "clear", JANUARY),
    day = romeDay(JANUARY).day
  const at = (hour: number, fog: "none" | "morning") =>
    fogLayers(utc(2027, 1, 15, hour), { ...clear, plan: { ...clear.plan, day, fog } })
  assert.ok(
    fogAt(at(7, "morning"), FLOOR) > 0.5 && fogAt(at(7, "morning"), FLOOR + 400) === 0,
    "on the low ground, not above it",
  )
  assert.equal(at(7, "morning").valleyTop, FLOOR + 150)
  assert.equal(at(13, "morning").valleyDensity, 0, "burnt off by the afternoon")
  assert.equal(at(7, "none").valleyDensity, 0, "a morning the plan brings none")
  assert.equal(
    fogLayers(utc(2027, 1, 15, 7), {
      ...clear,
      wind: 5,
      plan: { ...clear.plan, day, fog: "morning" },
    }).valleyDensity,
    0,
    "a wind keeps it off",
  )
  assert.equal(
    fogLayers(utc(2027, 1, 16, 7), { ...clear, plan: { ...clear.plan, day, fog: "morning" } })
      .valleyDensity,
    0,
    "another day's plan",
  )
  assert.ok(fogLayers(JANUARY, clear).cloudBase > FLOOR + 2000, "clear: no cloud on the hills")
})

test("local: each regime its own cloud base over the low ground: hills 1500 m up in cloud under any full cover, the low ground below it in rain and storms, a thick low stratus in fog", () => {
  const layers = (regime: (typeof REGIMES)[number]) =>
    fogLayers(JANUARY, settledAt(fresh(JANUARY), regime, JANUARY))
  const rain = layers("rain"),
    storm = layers("storm"),
    fog = layers("fog"),
    overcast = layers("overcast")
  assert.deepEqual(
    [rain.cloudBase, storm.cloudBase, overcast.cloudBase].map((base) => Math.round(base - FLOOR)),
    [900, 1150, 975],
  )
  assert.ok(
    [rain, storm, overcast].every(
      (l) => fogAt(l, FLOOR + 50) < 0.5 && fogAt(l, FLOOR + 1500) > 0.5 && l.cloudDensity < 1,
    ),
    "the hills hidden, the low ground clear of the cloud, no thick fog",
  )
  assert.ok(
    fog.cloudBase < FLOOR + 400 && fog.cloudDensity > 0.95 && fogAt(fog, FLOOR) > 0.8,
    `fog: a low stratus at ${fog.cloudBase} m`,
  )
})

test("storm: the cell starts 6 km upwind of the player, drifts downwind 90 m a real second, and draws nothing without a storm", () => {
  const witness = { x: 100, y: -200, ...screenAxes(0) }
  const calm = fresh(OCTOBER)
  assert.deepEqual(stormStep(calm, witness, 1 / 60, 1, never), {
    weather: calm,
    lightning: undefined,
  })
  const storm = settledAt(calm, "storm", OCTOBER),
    wind = { x: Ops.cos(storm.windAngle), y: Ops.sin(storm.windAngle) }
  const first = stormStep(storm, witness, 1 / 60, 1, Random.make(5)).weather
  const upwind = (first.cellX - witness.x) * wind.x + (first.cellY - witness.y) * wind.y
  assert.ok(
    Math.abs(upwind + 6000) < 1e-6 &&
      Ops.hypot(first.cellX - witness.x, first.cellY - witness.y) < 6100,
    `${first.cellX}, ${first.cellY}`,
  )
  const next = stormStep(first, witness, 1 / 60, 2, Random.make(6)).weather
  assert.ok(
    Math.abs((next.cellX - first.cellX) * wind.x + (next.cellY - first.cellY) * wind.y - 1.5) <
      1e-9,
    "1.5 m a step",
  )
})

// Regression: a storm after the first began where the last one had faded, overhead or already past the player.
test("storm: a later storm starts 6 km upwind too, not where the last one faded; a calm sky is left unchanged", () => {
  const witness = { x: -1000, y: -2000, ...screenAxes(0) },
    random = Random.make(9)
  let w = settledAt(fresh(OCTOBER), "storm", OCTOBER),
    t = OCTOBER,
    step = 0
  /** One step as AdvanceWeather takes it: a game second of weather, then a sixtieth of a real second of the storm. */
  const tick = () => {
    t++
    w = stormStep(advanceWeather(w, t, 1), witness, 1 / 60, ++step, random).weather
  }
  // Half a minute of storm, then cloud: it fades with its cell about 3 km past the player, short of where a new cell would start.
  for (let k = 0; k < 60 * 30; k++) tick()
  w = setWeather(w, { regime: "cloudy" }, t)!
  while (w.storm >= 0.01) tick()
  for (let k = 0; k < 60 * 120; k++) tick()
  assert.equal(
    stormStep(w, witness, 1 / 60, step, never).weather,
    w,
    "calm: nothing to write, nothing drawn",
  )
  w = setWeather(w, { regime: "storm" }, t)!
  while (w.storm < 0.01) tick()
  const wind = { x: Ops.cos(w.windAngle), y: Ops.sin(w.windAngle) }
  const upwind = (w.cellX - witness.x) * wind.x + (w.cellY - witness.y) * wind.y
  assert.ok(
    Math.abs(upwind + 6000) < 1e-6,
    `the next storm starts ${upwind} m along the wind from the player`,
  )
})

test("storm: lightning about 0.25 times a real second at full strength, 60% of it in the cloud, bolts on the map; near the cell a quarter of the bolts strike in front of the camera", () => {
  const { up, right } = screenAxes(1),
    witness = { x: -412, y: 438, up, right }
  const storm = settledAt(fresh(OCTOBER), "storm", OCTOBER)
  const flashes = (seed: number, steps: number, overhead: boolean) => {
    const random = Random.make(seed),
      list = []
    let w = storm
    for (let step = 0; step < steps; step++) {
      // Held over the player (or far off) to measure the placement there.
      w = overhead ? { ...w, cellX: witness.x, cellY: witness.y } : w
      const out = stormStep(w, witness, 1 / 60, step, random)
      w = out.weather
      if (out.lightning !== undefined) list.push(out.lightning)
    }
    return list
  }
  const all = flashes(7, 60 * 1800, false)
  assert.ok(
    all.length > 0.25 * 1800 * 0.9 && all.length < 0.25 * 1800 * 1.1,
    `${all.length} flashes in 30 real minutes`,
  )
  const bolts = all.filter((l) => l.bolt).length / all.length
  assert.ok(bolts > 0.33 && bolts < 0.47, `${bolts} of them bolts`)
  assert.ok(
    all.every(
      (l) =>
        (!l.bolt || onMap(l)) &&
        l.power >= 0.3 &&
        l.power <= 1 &&
        Number.isSafeInteger(l.seed) &&
        Number.isFinite(l.x) &&
        Number.isFinite(l.y),
    ),
  )
  assert.deepEqual(
    flashes(7, 600, false),
    all.filter((l) => l.step < 600),
    "the same draws give the same lightning",
  )
  const near = flashes(8, 60 * 1200, true).filter((l) => l.bolt)
  const inView = near.filter((l) => {
    const dx = l.x - witness.x,
      dy = l.y - witness.y,
      toward = -(dx * up.x + dy * up.y),
      across = dx * right.x + dy * right.y
    return toward >= 60 && toward <= 600 && Math.abs(across) <= 40
  })
  assert.ok(
    inView.length / near.length > 0.17 && inView.length / near.length < 0.33,
    `${inView.length} of ${near.length} bolts in view`,
  )
})

/** Whether a flash lies in the play area, and whether exactly on its edge (where clamping once piled them). */
const onMap = (l: Pick<LightningValue, "x" | "y">) => inPlay(l.x, l.y)
const onEdge = (l: Pick<LightningValue, "x" | "y">) => outlineDistance(l.x, l.y) === 0

/**
 * The points of the play area that stand within 450 m of its edge nearest each of its outline's four
 * extreme vertices (west, south, east, north), found by geometry so a part that grows the map moves
 * them with it: the first point of a 50 m search outward from the vertex that is in play, 400 m or
 * more from the edge.
 */
const edgeWitnesses = (): Array<readonly [number, number]> => {
  const ring = MAP.outline[0]!
  const vertices = Array.from(
    { length: ring.length / 2 },
    (_, k) => [ring[2 * k]!, ring[2 * k + 1]!] as const,
  )
  const extreme = (key: (v: readonly [number, number]) => number) =>
    vertices.reduce((a, b) => (key(b) < key(a) ? b : a))
  return [
    extreme(([x]) => x),
    extreme(([, y]) => y),
    extreme(([x]) => -x),
    extreme(([, y]) => -y),
  ].map(([vx, vy]) => {
    for (let d = 0; d <= 2000; d += 50)
      for (let degrees = 0; degrees < 360; degrees += 15) {
        const x = vx + d * Ops.cos((degrees * Math.PI) / 180),
          y = vy + d * Ops.sin((degrees * Math.PI) / 180)
        if (inPlay(x, y, 400)) return [x, y] as const
      }
    return assert.fail(`no point 400 m inside the play area by (${vx}, ${vy})`)
  })
}

test("storm: near the play area's edge bolts strike only inside it and none lie on its edge; flashes in the cloud stay where they were drawn, outside it too", () => {
  // Since the coast's part (issue #21) the old witnesses at Gragnola, Monzone and Equi were 7.5 km and
  // more from the edge, so whether a cloud flash fell outside the play area was chance: the witnesses
  // stand by its extremes now, where the cloud, drifting 16 km in 180 s, always crosses the edge.
  for (const [x, y] of edgeWitnesses()) {
    const witness = { x, y, ...screenAxes(0) },
      list: Array<LightningValue> = []
    for (const seed of [1, 2, 3, 4]) {
      const random = Random.make(seed)
      let w = settledAt(fresh(OCTOBER), "storm", OCTOBER)
      for (let step = 0; step < 60 * 180; step++) {
        const out = stormStep(w, witness, 1 / 60, step, random)
        w = out.weather
        if (out.lightning !== undefined) list.push(out.lightning)
      }
    }
    const bolts = list.filter((l) => l.bolt)
    assert.ok(
      bolts.length > 20 && bolts.every(onMap) && !list.some(onEdge),
      `(${x}, ${y}): ${bolts.length} bolts`,
    )
    assert.ok(
      list.some((l) => !l.bolt && !onMap(l)),
      `(${x}, ${y}): by the edge some flashes light the cloud outside the play area`,
    )
  }
})

test("readout: one word for the weather where the player stands, from what falls and the fog there before the regime's sky", () => {
  const at = (t: number, regime: (typeof REGIMES)[number], z: number) => {
    const weather = settledAt(fresh(t), regime, t)
    return describeWeather(weather, conditionsAt(t, weather, 0, 0, z))
  }
  assert.deepEqual(
    REGIMES.map((r) => at(OCTOBER, r, 300)),
    ["Clear", "Fair", "Cloudy", "Drizzle", "Fog", "Rain", "Storm", "Windy", "Rain"],
  )
  assert.equal(at(JANUARY, "snow", 1700), "Snow", "snow on the high ground")
  assert.equal(
    at(OCTOBER, "rain", FLOOR + 1000),
    "Rain",
    "in the cloud, but the rain is what one sees",
  )
  assert.equal(
    describeWeather({ cloud: 1, storm: 0, wind: 2 }, { rain: 0.3, snow: 0.3, fog: 0 }),
    "Sleet",
  )
  assert.equal(
    describeWeather({ cloud: 0.6, storm: 0, wind: 2 }, { rain: 0, snow: 0, fog: 0.8 }),
    "Fog",
  )
})

// place.map-test.ts checks the place is the one fitted over the listed tiles' heights; this, by the tiles' lowest and highest
// nodes, that it is a low ground and a fall the map's relief gives, whichever parts it holds: down from the Apennine crest
// to the north-east toward the Aulella and the Magra.
test("place: the sky's place is the map's, its low ground in the lowest tenth of its heights and its slope falling west", () => {
  const bottom = Math.min(...MAP.tiles.map((t) => t.zmin)) / 10,
    top = Math.max(...MAP.tiles.map((t) => t.zmax)) / 10
  assert.ok(
    FLOOR > bottom && FLOOR < bottom + (top - bottom) / 10 && Ops.cos(place().downslope) < 0,
    JSON.stringify({ ...place(), bottom, top }),
  )
})
