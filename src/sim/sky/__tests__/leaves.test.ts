import assert from "node:assert/strict"
import { test } from "node:test"

import { DAY, daysFromCivil, utcFromRome } from "../calendar.ts"
import { DRAW, type Front, leafShare, leavesOf, type Season, seasonOn, since } from "../leaves.ts"

/** 08:00 in Rome on day `n` of 2027 (1 January is 1), as a new game starts. */
const on = (n: number) => utcFromRome((daysFromCivil(2027, 1, 1) + n - 1) * DAY + 8 * 3600)
const YEAR = Array.from({ length: 365 }, (_, k) => k + 1)
/** The days of 2027 a tree of `kind` at `z` m, meeting the fronts `draw` days late, wears its leaves, at latitude `lat`. */
const leafyDays = (kind: string, z: number, lat?: number, draw = 0): Array<number> =>
  YEAR.filter((n) => leavesOf(seasonOn(on(n), lat), kind, z, draw, false) === "leafy")
/** The first day of 2027 a tree at `z` m, `draw` days late, has met the front `front` picks. */
const metOn = (front: (season: Season) => Front, z: number, draw = 0): number =>
  YEAR.find((n) => since(front(seasonOn(on(n))), z, draw) >= 0)!

test("the woods' leaves: beech greens up the slopes about 2 days per 100 m from mid-April and drops its leaves down them from the end of October, as MeteoSwiss's network has it", () => {
  // Leaf-out and leaf fall, day of the year, at the map's latitude: the fits' dates at 0, 500, 1000 and 1500 m.
  for (const [z, out, fall] of [
    [0, 102, 321],
    [500, 113, 315],
    [1000, 123, 309],
    [1500, 134, 303],
  ] as const) {
    const days = leafyDays("beech", z)
    assert.ok(Math.abs(days[0]! - out) <= 2, `beech at ${z} m in leaf from day ${days[0]}`)
    assert.ok(Math.abs(days.at(-1)! + 1 - fall) <= 2, `bare from day ${days.at(-1)! + 1}`)
    // One stretch in leaf a year.
    assert.equal(days.length, days.at(-1)! - days[0]! + 1)
  }
  const beech = leafyDays("beech", 400)
  for (const [kind, lag] of [
    ["broadleaf", 6],
    ["oak", 16],
    ["poplar", -5],
    ["willow", -15],
  ] as const) {
    const days = leafyDays(kind, 400)
    assert.equal(days[0], beech[0]! + lag, kind)
    assert.equal(days.at(-1), beech.at(-1), kind)
    assert.equal(days.length, days.at(-1)! - days[0] + 1, `${kind}: one stretch in leaf`)
  }
  // Further south the spring comes earlier: Sicily's coast greens about two weeks before Lunigiana's.
  const south = leafyDays("beech", 0, 38)[0]!
  assert.ok(south < 102 - 7, `day ${south} at 38 N`)
})

test("the woods' leaves: in winter a beech, a broadleaf, a poplar or a willow is bare and a marcescent oak holds its dead leaves, at every height; conifers, pines and olives keep theirs all year", () => {
  const january = seasonOn(on(15))
  for (const z of [0, 300, 800, 1200, 1700]) {
    for (const kind of ["beech", "broadleaf", "poplar", "willow", "oak"])
      assert.equal(leavesOf(january, kind, z, 0, false), "bare", `${kind} at ${z} m`)
    assert.equal(leavesOf(january, "oak", z, 0, true), "dead")
    for (const day of [15, 180, 350])
      for (const kind of ["conifer", "pine", "olive"])
        assert.equal(leavesOf(seasonOn(on(day)), kind, z, 0, false), "leafy")
  }
  // Midsummer: every crown in leaf, up to the map's highest ground, however late its draw.
  const july = seasonOn(on(196))
  for (const kind of ["beech", "broadleaf", "oak", "poplar", "willow"])
    assert.equal(leavesOf(july, kind, 2054, DRAW, false), "leafy")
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
  // The leaves fall 23 days after they colour, at every height.
  for (const z of [0, 700, 1400])
    assert.equal(metOn((s) => s.fall, z) - metOn((s) => s.colour, z), 23)
})

test("the woods' leaves: the chestnut flowers up the slopes on MeteoSwiss's fit, within the spread of its stations about it", () => {
  // Flowering (half the flowers open), 1996–2020, 41 Swiss stations at 200–1000 m: day 160.2 + 2.07 a 100 m, station means
  // 10.5 days about it.
  for (let z = 200; z <= 1000; z += 100) {
    const day = metOn((s) => s.flowering, z),
      fit = 160.2 + (2.07 * z) / 100
    assert.ok(Math.abs(day - fit) <= 10.5, `chestnut at ${z} m flowering on day ${day}, fit ${fit}`)
  }
  // 49 days after the broadleaf's leaf-out.
  assert.equal(metOn((s) => s.flowering, 400) - metOn((s) => s.out.broadleaf, 400), 49)
})

test("the woods' leaves: a tree drawn late meets each front about as many days late, and the share of a wood in leaf goes from none to all", () => {
  for (const front of [
    (s: Season) => s.out.beech,
    (s: Season) => s.colour,
    (s: Season) => s.fall,
    (s: Season) => s.flowering,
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

test("the woods' leaves: a day's season is worked out once", () => {
  assert.equal(seasonOn(on(120)), seasonOn(on(120) + 3600))
  assert.notEqual(seasonOn(on(120)), seasonOn(on(121)))
})
