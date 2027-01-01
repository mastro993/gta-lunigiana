import assert from "node:assert/strict"
import { test } from "node:test"

import { civilFromDays, DAY, daysFromCivil, utcFromRome } from "../calendar.ts"
import {
  DRAW,
  type Front,
  leafShare,
  leavesOf,
  type Season,
  SEASONAL,
  seasonOn,
  since,
} from "../leaves.ts"

/** 08:00 in Rome on day `n` of 2027 (1 January is 1), as a new game starts. */
const on = (n: number) => utcFromRome((daysFromCivil(2027, 1, 1) + n - 1) * DAY + 8 * 3600)
const YEAR = Array.from({ length: 365 }, (_, k) => k + 1)
/** The days of 2027 a tree of `kind` at `z` m, meeting the fronts `draw` days late, wears its leaves, at latitude `lat`. */
const leafyDays = (kind: string, z: number, lat?: number, draw = 0): Array<number> =>
  YEAR.filter((n) => leavesOf(seasonOn(on(n), lat), kind, z, draw, false) === "leafy")
/** The first day of 2027 a tree at `z` m, `draw` days late, has met the front `front` picks. */
const metOn = (front: (season: Season) => Front, z: number, draw = 0): number =>
  YEAR.find((n) => since(front(seasonOn(on(n))), z, draw) >= 0)!

test("the woods' leaves: beech greens up the slopes about 2 days per 100 m from mid-April and drops its leaves down them from the end of October, as MeteoSwiss's network has it; each kind greens its lag after it, and drops its leaves with it but the hop-hornbeam, 13 days later", () => {
  // Leaf-out and leaf fall, day of the year, at the map's latitude: the dates weather.md gives at 0, 500, 1000 and 1500 m,
  // the leaf-out within 2 days of MeteoSwiss's fit over 138 stations (101.8 days + 2.22 a 100 m).
  for (const [z, out, fall] of [
    [0, 102, 322],
    [500, 113, 316],
    [1000, 123, 310],
    [1500, 135, 304],
  ] as const) {
    const days = leafyDays("beech", z)
    assert.deepEqual([days[0], days.at(-1)! + 1], [out, fall], `beech at ${z} m: in leaf, bare`)
    assert.ok(
      Math.abs(days[0]! - (101.8 + (2.22 * z) / 100)) <= 2,
      `day ${days[0]} against the fit`,
    )
    // One stretch in leaf a year.
    assert.equal(days.length, days.at(-1)! - days[0]! + 1)
  }
  const beech = leafyDays("beech", 400)
  // Each kind's leaf-out against the beech's at the same station and year, and its leaf fall's.
  for (const [kind, lag, late] of [
    ["chestnut", 6, 0], // MeteoSwiss, Ticino
    ["broadleaf", 6, 0], // with the chestnut
    ["oak", 16, 0],
    ["hornbeam", 0, 13], // the Slovenian karst
    ["robinia", 9, 0], // MeteoSwiss, 1,297 station-years
    ["alder", -6, 0], // DWD, 33,523 station-years
    ["poplar", -5, 0],
    ["willow", -15, 0],
  ] as const) {
    const days = leafyDays(kind, 400)
    assert.equal(days[0], beech[0]! + lag, kind)
    assert.equal(days.at(-1), beech.at(-1)! + late, kind)
    assert.equal(days.length, days.at(-1)! - days[0] + 1, `${kind}: one stretch in leaf`)
  }
  // Further south the spring comes earlier: Sicily's coast greens about two weeks before Lunigiana's.
  const south = leafyDays("beech", 0, 38)[0]!
  assert.ok(south < 102 - 7, `day ${south} at 38 N`)
})

test("the woods' leaves: in winter every deciduous kind is bare and a marcescent oak holds its dead leaves, at every height; conifers, pines, olives and holm oaks keep theirs all year", () => {
  const january = seasonOn(on(15))
  for (const z of [0, 300, 800, 1200, 1700]) {
    for (const kind of SEASONAL)
      assert.equal(leavesOf(january, kind, z, 0, false), "bare", `${kind} at ${z} m`)
    assert.equal(leavesOf(january, "oak", z, 0, true), "dead")
    for (const day of [15, 180, 350])
      for (const kind of ["conifer", "pine", "olive", "holm"])
        assert.equal(leavesOf(seasonOn(on(day)), kind, z, 0, false), "leafy")
  }
  // Midsummer: every crown in leaf, up to the map's highest ground, however late its draw.
  const july = seasonOn(on(196))
  for (const kind of SEASONAL) assert.equal(leavesOf(july, kind, 2054, DRAW, false), "leafy")
})

test("the woods' leaves: the colouring comes down the slopes on each kind's MeteoSwiss fit, within the spread of its stations about it", () => {
  // Leaf colouring (half the leaves coloured), 1991–2020, all Swiss stations with 10 years or more: day = a + b × h / 100 m, and
  // the station means' spread about the line, over the stations' heights.
  for (const { kind, a, b, spread, from, to } of [
    { kind: "beech", a: 290.8, b: -1.09, spread: 9.1, from: 200, to: 1440 }, // 133 stations
    { kind: "chestnut", a: 290.7, b: -0.04, spread: 7.4, from: 200, to: 1000 }, // 41 stations, from 1996
  ])
    for (let z = from; z <= to; z += 100) {
      const day = metOn((s) => s.colour, z),
        fit = a + (b * z) / 100
      assert.ok(
        Math.abs(day - fit) <= spread,
        `${kind} at ${z} m coloured on day ${day}, fit ${fit}`,
      )
    }
  // Coloured 23 days before the leaf fall at every height: 26 October (day 299) at sea level, 293 at 500 m, 287 at 1000 m and
  // 281 at 1500 m.
  for (const [z, day] of [
    [0, 299],
    [500, 293],
    [1000, 287],
    [1500, 281],
  ] as const)
    assert.equal(
      metOn((s) => s.colour, z),
      day,
      `coloured at ${z} m`,
    )
})

test("the woods' leaves: the chestnut flowers up the slopes on MeteoSwiss's fit, within the spread of its stations about it", () => {
  // Flowering (half the flowers open), 1996–2020, 41 Swiss stations at 200–1000 m: day 160.2 + 2.07 a 100 m, station means
  // 10.5 days about it.
  for (let z = 200; z <= 1000; z += 100) {
    const day = metOn((s) => s.flowering.chestnut, z),
      fit = 160.2 + (2.07 * z) / 100
    assert.ok(Math.abs(day - fit) <= 10.5, `chestnut at ${z} m flowering on day ${day}, fit ${fit}`)
  }
  // 49 days after the chestnut's leaf-out: 6 June (day 157) on the coast, 166 at 400 m, 178 at 1000 m.
  for (const [z, day] of [
    [0, 157],
    [400, 166],
    [1000, 178],
  ] as const)
    assert.equal(
      metOn((s) => s.flowering.chestnut, z),
      day,
      `flowering at ${z} m`,
    )
})

test("the woods' leaves: the robinia flowers in May, 21 days after its leaf-out as MeteoSwiss's network has it, a month before the chestnut", () => {
  for (const z of [0, 200, 400, 600, 800]) {
    const out = metOn((s) => s.out.robinia, z),
      day = metOn((s) => s.flowering.robinia, z)
    assert.ok(
      Math.abs(day - out - 21) <= 1,
      `robinia at ${z} m: out on day ${out}, flowering on ${day}`,
    )
    // May is days 121–151 of 2027.
    assert.ok(day >= 121 && day <= 151, `robinia at ${z} m flowering on day ${day}`)
    const chestnut = metOn((s) => s.flowering.chestnut, z)
    assert.ok(
      chestnut - day >= 25 && chestnut - day <= 35,
      `${chestnut - day} days before the chestnut`,
    )
  }
})

test("the woods' leaves: a tree drawn late meets each front about as many days late, and the share of a wood in leaf goes from none to all", () => {
  for (const front of [
    (s: Season) => s.out.beech,
    (s: Season) => s.colour,
    (s: Season) => s.fall,
    (s: Season) => s.flowering.chestnut,
    (s: Season) => s.flowering.robinia,
  ])
    for (const z of [300, 1100]) {
      const early = metOn(front, z, -DRAW),
        late = metOn(front, z, DRAW)
      assert.ok(Math.abs(late - early - 2 * DRAW) <= 2, `${late - early} days between the draws`)
    }
  // Out of leaf in winter, in leaf in summer, and in between as the leaf-out passes.
  assert.equal(leafShare(seasonOn(on(15)), "broadleaf", 500), 0)
  assert.equal(leafShare(seasonOn(on(196)), "broadleaf", 500), 1)
  const out = metOn((s) => s.out.broadleaf, 500)
  const half = leafShare(seasonOn(on(out)), "broadleaf", 500)
  assert.ok(half > 0.2 && half < 0.8, `${half} in leaf on the day half the leaves are out`)
})

test("the woods' leaves: over the turn of each year, the leap year 2028 between, every season front stays a number and every crown bare; each year greens on its own dates, 12 April on the coast", () => {
  // Every day from 20 December 2027 to 30 April 2029, in order, as a game left running: its season worked out from the
  // year's own lines, each year from day 1, 2028 through day 366.
  const greens: Array<string> = []
  for (let today = daysFromCivil(2027, 12, 20); today <= daysFromCivil(2029, 4, 30); today++) {
    const season = seasonOn(utcFromRome(today * DAY + 8 * 3600)),
      { year, month, day } = civilFromDays(today),
      date = `${year}-${month}-${day}`
    for (const front of [
      ...Object.values(season.out),
      season.colour,
      season.fall,
      ...Object.values(season.flowering),
    ])
      assert.ok(Number.isFinite(front.z) && Number.isFinite(front.rate) && front.rate !== 0, date)
    if ((month === 12 && day >= 20) || (month === 1 && day <= 10))
      for (const kind of SEASONAL)
        for (const z of [0, 700, 1400, 2054])
          for (const draw of [-DRAW, 0, DRAW]) {
            assert.equal(
              leavesOf(season, kind, z, draw, false),
              "bare",
              `${kind} at ${z} m on ${date}`,
            )
            assert.equal(
              leavesOf(season, kind, z, draw, true),
              "dead",
              `${kind} at ${z} m on ${date}`,
            )
          }
    if (
      leavesOf(season, "beech", 0, 0, false) === "leafy" &&
      !greens.some((d) => d.startsWith(`${year}-`))
    )
      greens.push(date)
  }
  assert.deepEqual(greens, ["2028-4-12", "2029-4-12"])
})

test("the woods' leaves: a day's season is worked out once", () => {
  assert.equal(seasonOn(on(120)), seasonOn(on(120) + 3600))
  assert.notEqual(seasonOn(on(120)), seasonOn(on(121)))
})
