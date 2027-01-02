import assert from "node:assert/strict"
import { test } from "node:test"

import type { ShaderMaterial } from "three"

import { type Cover, coverAt } from "../../../sim/map/cover.ts"
import { isWood } from "../../../sim/map/kinds.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { airAt } from "../../../sim/sky/climate.ts"
import { sunTimes } from "../../../sim/sky/day.ts"
import { windAt } from "../../../sim/sky/local.ts"
import { terrainY, zOf } from "../../ground.ts"
import type { StreetLamp } from "../../sky/lamp-places.ts"
import { lampsIn } from "../../sky/lamps.ts"
import { residentAround } from "../../testing.ts"
import {
  FIREFLIES,
  FIREFLY_REACH,
  Fireflies,
  type Firefly,
  fireflyCells,
  fireflyNight,
  glowOf,
  inFireflySeason,
} from "../fireflies.ts"

/** UTC second of `hour` (Rome time) on `month`/`day` 2026. */
const at = (month: number, day: number, hour: number): number =>
  utcFromRome(daysFromCivil(2026, month, day) * DAY + hour * 3600)

/** A calm, mild night: no rain, a breeze, a few clouds, the usual air. */
const CALM = { precip: 0, wind: 1, windAngle: 0, cloud: 0.2, anomaly: 0 } as const
type Regime = Record<keyof typeof CALM, number>

/** Whether they fly at `t` under `weather` for a player at `z` m a.s.l., its wind and air worked out as `DrawEffects` has them. */
const night = (t: number, weather: Regime, z: number): boolean =>
  fireflyNight(t, { precip: weather.precip, wind: windAt(weather, z), air: airAt(t, weather) }, z)

/** A meadow at Mezzana (265 m) with no street lamp within 100 m; the wood's edge south of it; grassland on the ridge (1,424 m); deep in a chestnut wood; Monzone station. */
const MEADOW = { x: 600, y: 800 },
  EDGE = { x: 600, y: 650 },
  RIDGE = { x: 6000, y: -2800 },
  WOOD = { x: -1300, y: 8700 },
  STATION = { x: -493.8, y: 436.9 }
residentAround([MEADOW, EDGE, RIDGE, WOOD, STATION], 150)

/** No street lamps anywhere. */
const unlit = () => {}

/** The covers fireflies fly over. */
const OPEN: ReadonlySet<Cover> = new Set([
  "meadow",
  "grassland",
  "scrub",
  "olive",
  "park",
  "sparse",
])

test("their season moves up with the ground: 25 May to 10 July at sea level, 3.5 days later per 100 m up (13 July to 28 August at 1,400 m)", () => {
  const noon = (month: number, day: number) => at(month, day, 12)
  assert.deepEqual(
    [
      [5, 24],
      [5, 25],
      [7, 10],
      [7, 11],
    ].map(([m, d]) => inFireflySeason(noon(m!, d!), 0)),
    [false, true, true, false],
  )
  assert.deepEqual(
    [
      [7, 12],
      [7, 13],
      [8, 28],
      [8, 29],
    ].map(([m, d]) => inFireflySeason(noon(m!, d!), 1400)),
    [false, true, true, false],
  )
  // A cell's season is its own ground's: the meadow by the river holds them in June, the ridge's grassland not until August.
  const june = at(6, 20, 22.5),
    august = at(8, 1, 22.5)
  assert.ok(fireflyCells(MEADOW.x, MEADOW.y, june, unlit).length > 0)
  assert.equal(fireflyCells(MEADOW.x, MEADOW.y, august, unlit).length, 0)
  assert.equal(fireflyCells(RIDGE.x, RIDGE.y, june, unlit).length, 0)
  const ridge = fireflyCells(RIDGE.x, RIDGE.y, august, unlit)
  assert.ok(ridge.length > 0)
  for (const cell of ridge) assert.ok(zOf(cell.ground) > 1300, "each on the ridge's own height")
})

test("their hours: from an hour after sunset to 23:30, Rome time", () => {
  const sunset = sunTimes(at(6, 20, 12))!.sunset
  assert.deepEqual(
    [sunset + 3599, sunset + 3600, at(6, 20, 23.5) - 1, at(6, 20, 23.5), at(6, 21, 2)].map((t) =>
      night(t, CALM, 265),
    ),
    [false, true, true, false, false],
  )
})

test("their weather: none in rain or drizzle, in a wind of 4 m/s or more, or in air under 15 °C", () => {
  const t = at(6, 20, 22.5),
    flies = (weather: Partial<Regime>, z = 265) => night(t, { ...CALM, ...weather }, z)
  assert.equal(flies({}), true)
  assert.equal(flies({ precip: 3 }), false, "rain")
  assert.equal(flies({ precip: 0.03 }), false, "overcast drizzle")
  assert.equal(flies({ wind: 3.9 }, 0), true)
  assert.equal(flies({ wind: 4 }, 0), false, "a 4 m/s wind")
  assert.equal(flies({ anomaly: -6 }), false, "a cold night")
})

test("an open meadow's 50 m holds about 49: the cells whose hash falls under 0.4, each kept to its place in the world, nearest first", () => {
  const t = at(6, 20, 22.5),
    cells = fireflyCells(MEADOW.x, MEADOW.y, t, unlit)
  assert.ok(cells.length >= 40 && cells.length <= 58, `${cells.length} in the meadow`)
  for (let k = 1; k < cells.length; k++) assert.ok(cells[k]!.away >= cells[k - 1]!.away)
  for (const cell of cells) assert.ok(cell.away <= FIREFLY_REACH)
  // Moving 20 m east: the cells both reaches cover hold the same fireflies, in the same spots.
  const spot = ({ x, y }: Firefly) => `${x},${y}`
  const moved = new Set(fireflyCells(MEADOW.x + 20, MEADOW.y, t, unlit).map(spot)),
    both = cells.filter((cell) => cell.away <= FIREFLY_REACH - 20)
  assert.ok(both.length > 10)
  for (const cell of both) assert.ok(moved.has(spot(cell)), "a firefly stays in its cell")
})

test("none within 25 m of a street lamp, and the street lamps by Monzone station keep them off its platform", () => {
  const t = at(6, 20, 22.5),
    all = fireflyCells(MEADOW.x, MEADOW.y, t, unlit),
    lamp = all[0]!
  // A lamp standing on the nearest firefly's spot.
  const lit = fireflyCells(MEADOW.x, MEADOW.y, t, (_x0, _y0, _x1, _y1, visit) =>
    visit(1, { x: lamp.x, y: lamp.y } as StreetLamp),
  )
  const near = (cell: Firefly) => Math.hypot(cell.x - lamp.x, cell.y - lamp.y) <= 25
  assert.ok(all.some(near))
  assert.deepEqual(
    lit,
    all.filter((cell) => !near(cell)),
  )
  const lamps: Array<StreetLamp> = []
  lampsIn(STATION.x - 100, STATION.y - 100, STATION.x + 100, STATION.y + 100, (_, l) =>
    lamps.push(l),
  )
  assert.ok(lamps.length > 5)
  for (const cell of fireflyCells(STATION.x, STATION.y, t))
    for (const l of lamps) assert.ok(Math.hypot(cell.x - l.x, cell.y - l.y) > 25)
})

test("they fly over open ground and a wood's edge, never deep in a wood or over paving", () => {
  const t = at(6, 20, 22.5)
  assert.equal(fireflyCells(WOOD.x, WOOD.y, t, unlit).length, 0, "deep in the chestnut wood")
  const ring = (x: number, y: number) => {
    for (let a = -8; a <= 8; a += 4)
      for (let b = -8; b <= 8; b += 4)
        if (Math.hypot(a, b) <= 8 && OPEN.has(coverAt(x + a, y + b))) return true
    return false
  }
  // By the station, with its lamps out of the way: meadow, pitch, paving, platform and the river's
  // pebbles; and the meadow's edge with the wood south of it.
  const station = fireflyCells(STATION.x, STATION.y, t, unlit),
    edge = fireflyCells(EDGE.x, EDGE.y, t, unlit)
  assert.ok(station.length > 10)
  assert.ok(
    edge.filter(({ x, y }) => isWood(coverAt(x, y))).length >= 3,
    "the wood's edge holds some",
  )
  for (const { x, y } of [...station, ...edge]) {
    const cover = coverAt(x, y)
    assert.ok(
      OPEN.has(cover) || (isWood(cover) && ring(x, y)),
      `${cover} at ${x.toFixed(1)},${y.toFixed(1)}`,
    )
  }
})

test("the nearest 64 fly, each 0.5–2 m over its spot's ground; the farther ones stay dark", () => {
  // 100 cells in a line, nearest first.
  const cells = Array.from({ length: 100 }, (_, k) => ({
    x: MEADOW.x + k,
    y: MEADOW.y,
    ground: terrainY(MEADOW.x + k, MEADOW.y),
    seed: 1000 + k,
    away: k,
  }))
  const flies = new Fireflies()
  flies.update(cells, 12.3, false)
  assert.equal(flies.count, FIREFLIES)
  const p = flies.points.geometry.getAttribute("position")
  for (let k = 0; k < FIREFLIES; k++) {
    const cell = cells[k]!
    assert.ok(Math.hypot(p.getX(k) - cell.x, -p.getZ(k) - cell.y) <= 1.5 * Math.SQRT2 + 1e-6)
    const over = p.getY(k) - cell.ground
    assert.ok(over >= 0.5 - 1e-6 && over <= 2 + 1e-6, `${over} m over the ground`)
  }
  flies.update([], 12.4, false)
  assert.equal(flies.count, 0, "out of their hours: none")
})

test("each flashes about once a second; under reduced motion each glows steadily", () => {
  const seeds = [3, 77, 12345, 2 ** 30]
  for (const seed of seeds) {
    const glows = Array.from({ length: 600 }, (_, f) => glowOf(seed, f / 60, false))
    // A flash is a run of lit frames: about 10 in 10 s, dark between.
    let flashes = 0
    for (let f = 1; f < glows.length; f++) if (glows[f]! > 0 && glows[f - 1] === 0) flashes++
    assert.ok(flashes >= 8 && flashes <= 12, `${flashes} flashes in 10 s`)
    assert.ok(glows.filter((g) => g === 0).length > glows.length / 2, "dark most of the time")
    assert.ok(Math.max(...glows) > 0.95)
    const steady = Array.from({ length: 600 }, (_, f) => glowOf(seed, f / 60, true))
    assert.ok(steady.every((g) => g === steady[0] && g > 0))
  }
  // The pool hands the steady glow to every point.
  const flies = new Fireflies(),
    cells = seeds.map((seed, k) => ({ x: k, y: 0, ground: 0, seed, away: k }))
  for (const now of [1, 1.2, 1.7]) {
    flies.update(cells, now, true)
    const g = flies.points.geometry.getAttribute("glow")
    for (let k = 0; k < cells.length; k++) assert.equal(g.getX(k), glowOf(0, 0, true))
  }
})

// At 1920 × 1080 a texel was 4 device pixels at 270 texels tall and is 2 at 540: two texels keep a firefly's width.
test("a firefly is a point two texels wide", () => {
  const material = new Fireflies().points.material as ShaderMaterial
  assert.match(material.vertexShader, /gl_PointSize = 2\.0;/)
})
