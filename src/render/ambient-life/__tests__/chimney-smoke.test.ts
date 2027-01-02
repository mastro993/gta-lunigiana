import assert from "node:assert/strict"
import { test } from "node:test"

import { Matrix4, Vector3 } from "three"

import type { Building } from "../../../sim/map/index.ts"
import { buildingsIn } from "../../../sim/map/vectors.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { airAt, celsiusAt } from "../../../sim/sky/climate.ts"
import { chimneysOf } from "../../buildings/chimneys.ts"
import { lookOf } from "../../buildings/recipes.ts"
import { zOf } from "../../ground.ts"
import { residentAround } from "../../testing.ts"
import {
  CHIMNEY_PUFFS,
  CHIMNEY_REACH,
  CHIMNEYS,
  ChimneySmoke,
  fireLit,
  inWind,
  lightsFire,
} from "../chimney-smoke.ts"

/** UTC second of `hour` (Rome time) on `month`/`day` 2027. */
const at = (month: number, day: number, hour: number): number =>
  utcFromRome(daysFromCivil(2027, month, day) * DAY + Math.round(hour * 3600))
/** A winter morning. */
const COLD = at(1, 10, 8)
const WEATHER = { precip: 0, wind: 1.5, windAngle: 0, cloud: 0.2, anomaly: 0 } as const
/** Vinca, and Sarzana's old centre, where more chimneys smoke than the pool lets. */
const VINCA = { x: 2253, y: -2630 },
  SARZANA = { x: -13453, y: -5452 },
  /** Fosdinovo's centre, where two houses that light a fire share an id. */
  TWINS = { x: -8886, y: -3069 }
residentAround([VINCA, SARZANA, TWINS], CHIMNEY_REACH + 64)

/** Smoke that draws the middle of every range. */
const smoke = () => new ChimneySmoke(() => 0.5)

/** `seconds` of frames at 30 a second from sim time `from` at game time `t` in `weather`; returns the last frame's. */
const play = (
  chimneys: ChimneySmoke,
  seconds: number,
  { t = COLD, from = 0, weather = {} } = {},
): number => {
  const now = { ...WEATHER, ...weather },
    air = airAt(t, now)
  for (let f = 0; f <= seconds * 30; f++) {
    chimneys.emit(t, now, air, from + f / 30)
    chimneys.update(from + f / 30)
  }
  return from + seconds
}

/** Where each puff drawn is, map (x, y) and render y, and its half width and half length, m. */
const puffs = ({ mesh }: ChimneySmoke) => {
  const matrix = new Matrix4(),
    place = new Vector3(),
    size = new Vector3()
  return Array.from({ length: mesh.count }, (_, i) => {
    mesh.getMatrixAt(i, matrix)
    place.setFromMatrixPosition(matrix)
    size.setFromMatrixScale(matrix)
    return { x: place.x, y: -place.z, h: place.y, wide: size.x, long: size.y }
  })
}

/** The houses round (x, y) that light a fire, and every chimney of theirs. */
const lit = ({ x, y }: { readonly x: number; readonly y: number }): Array<Building> => {
  const houses: Array<Building> = [],
    r = CHIMNEY_REACH
  buildingsIn(x - r, y - r, x + r, y + r, (_, b) => void houses.push(b))
  return houses.filter(lightsFire)
}
const caps = (spot: { readonly x: number; readonly y: number }) =>
  lit(spot).flatMap((b) => chimneysOf(b, lookOf(b)))

test("half the lived-in houses light a fire, the same ones by their id, and none that is empty or no home", () => {
  const house = (id: number, more: Partial<Building> = {}): Building => ({
    id,
    type: "borgo",
    h: 6,
    z0: 100,
    outer: [0, 0, 10, 0, 10, 8, 0, 8],
    ...more,
  })
  const ids = Array.from({ length: 1000 }, (_, id) => id + 1),
    lit = ids.filter((id) => lightsFire(house(id)))
  assert.ok(lit.length > 450 && lit.length < 550, `${lit.length} of 1000`)
  assert.deepEqual(
    lit.filter((id) => !lightsFire(house(id, { type: "villetta" }))),
    [],
    "by the id alone",
  )
  for (const more of [
    { disused: true },
    { type: "ruin" },
    { type: "barn" },
    { type: "school" },
  ] as const)
    assert.equal(ids.filter((id) => lightsFire(house(id, more))).length, 0, JSON.stringify(more))
})

test("the fires burn from 05:00 to 23:00 while the air at the cap is 12 °C or colder", () => {
  const air = airAt(COLD, WEATHER),
    // The air cools with height: the height where it is at 12 °C once warmed by a known anomaly.
    warmed = { ...air, anomaly: 12 - celsiusAt({ ...air, anomaly: 0 }, 300) }
  assert.ok(Math.abs(celsiusAt(warmed, 300) - 12) < 1e-9)
  assert.equal(fireLit(COLD, { ...warmed, anomaly: warmed.anomaly - 0.01 }, 300), true)
  assert.equal(fireLit(COLD, { ...warmed, anomaly: warmed.anomaly + 0.01 }, 300), false)
  assert.equal(fireLit(COLD, warmed, 400), true, "colder higher up")
  const hour = (h: number) => fireLit(at(1, 10, h), air, 300)
  assert.deepEqual([4.99, 5, 22.99, 23, 2].map(hour), [false, true, true, false, false])
})

test("every puff starts at the cap of a chimney that is drawn, over the roof", () => {
  const chimneys = smoke(),
    tops = caps(VINCA),
    air = airAt(COLD, WEATHER)
  chimneys.gather(VINCA.x, VINCA.y)
  let seen = 0
  // One frame at a time from a pool emptied before each: the puffs drawn were given off within it.
  const now = play(chimneys, 1)
  for (let f = 1; f <= 30; f++) {
    chimneys.mesh.count = 0
    chimneys.emit(COLD, WEATHER, air, now + f / 1000)
    chimneys.update(now + f / 1000)
    for (const p of puffs(chimneys)) {
      seen++
      const off = tops.map((c) => Math.hypot(p.x - c.x, p.y - c.y, p.h - c.top))
      assert.ok(Math.min(...off) < 0.02, `${Math.min(...off)} m off its cap`)
    }
  }
  assert.ok(seen > 0)
})

test("a plume leans the way the wind blows; the harder it blows the flatter it lies and the sooner it thins away, and in a storm it hardly rises", () => {
  /** How many puffs are in the air after 10 s of a wind, every one straight down it from a cap, and how high the highest has risen over the nearest such cap, m. */
  const plume = (wind: number, windAngle: number) => {
    const chimneys = smoke()
    chimneys.gather(VINCA.x, VINCA.y)
    play(chimneys, 10, { weather: { wind, windAngle } })
    const tops = caps(VINCA),
      dx = Math.cos(windAngle),
      dy = Math.sin(windAngle)
    const drawn = puffs(chimneys),
      risen = drawn.flatMap((p) =>
        tops
          .map((c) => ({
            along: (p.x - c.x) * dx + (p.y - c.y) * dy,
            across: Math.abs((p.y - c.y) * dx - (p.x - c.x) * dy),
            up: p.h - c.top,
          }))
          .filter((w) => w.across < 1e-3 && w.along > -1e-3)
          .toSorted((a, b) => a.along - b.along)
          .slice(0, 1)
          .map(({ up }) => up),
      )
    assert.ok(drawn.length > 0)
    assert.equal(risen.length, drawn.length, "each straight down the wind from a cap")
    return { count: drawn.length, up: Math.max(...risen) }
  }
  const [calm, breeze, storm] = [plume(0.5, 1), plume(3, 2.5), plume(6, -2)] as const
  assert.ok(calm.up > 5, `${calm.up} m in a calm`)
  assert.ok(breeze.up < calm.up && storm.up < breeze.up)
  assert.ok(storm.up < 2, `${storm.up} m in a storm`)
  assert.ok(storm.count < breeze.count && breeze.count < calm.count, "fewer puffs live at once")
  assert.ok(inWind(10).life < 0.5 && inWind(0).life === 1)
})

test("a warm noon leaves no smoke and a fire lit at 05:00 starts from the cap, while a chimney come near brings its whole plume", () => {
  const chimneys = smoke()
  chimneys.gather(VINCA.x, VINCA.y)
  const noon = play(chimneys, 5, { t: at(7, 1, 12) })
  assert.equal(chimneys.mesh.count, 0, "1 July")
  const night = play(chimneys, 5, { t: at(1, 10, 4.5), from: noon })
  assert.equal(chimneys.mesh.count, 0, "half past four")
  play(chimneys, 1, { t: at(1, 10, 5), from: night })
  const lit = chimneys.mesh.count
  play(chimneys, 8, { t: at(1, 10, 5), from: night + 1 })
  const whole = chimneys.mesh.count
  assert.ok(lit > 0 && lit < whole / 2, `${lit} puffs a second after five, ${whole} in all`)
  // The player walks on: the chimneys gathered again keep their plumes and give off no second one.
  chimneys.gather(VINCA.x, VINCA.y)
  play(chimneys, 0, { t: at(1, 10, 5), from: night + 9 })
  assert.equal(chimneys.mesh.count, whole, "gathered again")
  const fresh = smoke()
  fresh.gather(VINCA.x, VINCA.y)
  play(fresh, 0)
  assert.ok(Math.abs(fresh.mesh.count - whole) < whole * 0.1, `${fresh.mesh.count} at once`)
  // Once the fires go out, the last puffs thin away.
  play(chimneys, 8, { t: at(1, 10, 23), from: night + 9 })
  assert.equal(chimneys.mesh.count, 0, "after eleven")
})

test("two houses that share an id each smoke from their own chimneys", () => {
  const ids = lit(TWINS).map(({ id }) => id),
    tops = caps(TWINS).filter((c) => Math.hypot(c.x - TWINS.x, c.y - TWINS.y) <= CHIMNEY_REACH)
  assert.ok(new Set(ids).size < ids.length, "a shared id")
  assert.ok(tops.length <= CHIMNEYS)
  const chimneys = smoke()
  chimneys.gather(TWINS.x, TWINS.y)
  play(chimneys, 1, { weather: { wind: 0 } })
  const drawn = puffs(chimneys)
  for (const c of tops) {
    const over = drawn.filter((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1e-3)
    assert.ok(over.length > 0, `no smoke at (${c.x}, ${c.y})`)
    // Drawn out along its way, and never back into the chimney.
    for (const p of over) assert.ok(p.long <= Math.max(p.wide, p.h - c.top) + 1e-3)
  }
})

test("in a crowded centre the nearest chimneys smoke, and the pool never grows past its size", () => {
  const chimneys = smoke(),
    size = chimneys.mesh.instanceMatrix.count,
    tops = caps(SARZANA)
      .map((c) => ({ ...c, away: Math.hypot(c.x - SARZANA.x, c.y - SARZANA.y) }))
      .filter((c) => c.away <= CHIMNEY_REACH)
      .toSorted((a, b) => a.away - b.away)
  assert.equal(size, CHIMNEY_PUFFS)
  assert.ok(tops.length > CHIMNEYS, `${tops.length} chimneys round Sarzana's centre`)
  const air = airAt(COLD, WEATHER)
  assert.ok(tops.every((c) => fireLit(COLD, air, zOf(c.top))))
  chimneys.gather(SARZANA.x, SARZANA.y)
  // Still air: each puff stands over its own cap.
  const last = play(chimneys, 8, { weather: { wind: 0 } }),
    drawn = puffs(chimneys),
    smokes = (c: { readonly x: number; readonly y: number }) =>
      drawn.some((p) => Math.hypot(p.x - c.x, p.y - c.y) < 1e-3)
  assert.ok(tops.slice(0, CHIMNEYS).every(smokes), "the nearest all smoke")
  assert.ok(!tops.slice(CHIMNEYS).some(smokes), "none past them does")
  // Across the centre at 20 m/s, as the nearest change.
  for (let f = 1; f <= 300; f++) {
    const now = last + f / 30
    if (f % 6 === 0) chimneys.gather(SARZANA.x + (f * 20) / 30, SARZANA.y)
    chimneys.emit(COLD, WEATHER, air, now)
    chimneys.update(now)
    assert.ok(chimneys.mesh.count <= size)
  }
  assert.equal(chimneys.mesh.instanceMatrix.count, size)
})
