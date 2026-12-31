import assert from "node:assert/strict"
import { test } from "node:test"

import type { WeatherValue } from "../../../sim/schema.ts"
import { skyAt } from "../../index.ts"
import { CLEAR, FIELD, GROVE, MEADOW, on, RIDGE, rig, warmed, world } from "../testing.ts"

interface Spot {
  readonly x: number
  readonly y: number
}

/** The middle of a warm August night. */
const NIGHT = on(8, 15, 1)

/** The insects held at `spot` at `t` in `weather` (by default clear and 20 °C there): each chorus's density and its gain, 0 where none sings, and the air the crickets sing in. */
const heard = (spot: Spot, t = NIGHT, weather: WeatherValue = warmed(spot, t, 20)) => {
  const director = rig()
  director.hear(world(spot, { sky: skyAt(t), weather }))
  const of = (kind: "crickets" | "cicadas") => {
    const held = director.held().get(kind)
    return held?.sound.kind === kind
      ? { density: held.sound.density, gain: held.at.gain }
      : { density: 0, gain: 0 }
  }
  const crickets = director.held().get("crickets")?.sound
  return {
    crickets: of("crickets"),
    cicadas: of("cicadas"),
    celsius: crickets?.kind === "crickets" ? crickets.celsius : undefined,
  }
}

/** `heard`'s cricket density at `spot` at `t`. */
const density = (...at: Parameters<typeof heard>): number => heard(...at).crickets.density

// Regression: the ridge's silence was its wind's masking, not its air: in still air it sang at 11 °C.
test("crickets sing at night in warm, dry air at the ears: on the meadow at 11 °C, not on the ridge 580 m higher in the same air, nor in the cold or the rain", () => {
  // Still air, so no wind masks them; the air mass that brings `spot` to 11 °C.
  const at11 = (spot: Spot): WeatherValue => warmed(spot, NIGHT, 11, { ...CLEAR, wind: 0 })
  for (const spot of [MEADOW, RIDGE]) {
    const { celsius } = heard(spot, NIGHT, at11(spot))
    assert.ok(celsius !== undefined && Math.abs(celsius - 11) < 1e-9, `${celsius}`)
  }
  assert.equal(density(RIDGE, NIGHT, at11(MEADOW)), 0)
  assert.equal(density(MEADOW, NIGHT, warmed(MEADOW, NIGHT, 9)), 0)
  assert.equal(density(MEADOW, NIGHT, { ...warmed(MEADOW, NIGHT, 20), precip: 2 }), 0)
})

test("crickets sing by the sun, not the clock: silent all day in air as warm as the night's, rising through dusk, full all night and falling at dawn", () => {
  const full = density(FIELD)
  assert.ok(full > 0.9, `${full}`)
  for (const [month, day] of [
    [8, 1],
    [9, 25],
  ] as const) {
    // Every ten minutes from noon to noon, in air of 20 °C throughout.
    const round = Array.from({ length: 145 }, (_, k) => {
      const t = on(month, day, 12) + k * 600
      return { sun: skyAt(t).sun, density: density(FIELD, t) }
    })
    for (const { sun, density: sung } of round) {
      if (sun > 2) assert.equal(sung, 0, `${sung} with the sun ${sun}° up`)
      if (sun < -5) assert.equal(sung, full, `${sung} with the sun ${sun}° up`)
    }
    const lowest = round.reduce((a, b, i) => (b.sun < round[a]!.sun ? i : a), 0)
    round.forEach(({ density: sung }, k) => {
      if (k === 0) return
      const step = sung - round[k - 1]!.density
      assert.ok(k <= lowest ? step >= 0 : step <= 0, `step ${step} at ${k}`)
      assert.ok(Math.abs(step) < 0.6, `a step of ${step} in ten minutes at ${k}`)
    })
  }
})

test("crickets sing from July to early November, fullest in August and September, however warm the night", () => {
  const night = ([month, day]: readonly [number, number]) => density(FIELD, on(month, day, 1))
  const [june, july, august, september, october, november, january] = (
    [
      [6, 20],
      [7, 15],
      [8, 1],
      [9, 30],
      [10, 22],
      [11, 15],
      [1, 15],
    ] as const
  ).map(night)
  assert.deepEqual([june, november, january], [0, 0, 0])
  assert.ok(august! > 0.9 && september === august, `${august} ${september}`)
  for (const thin of [july!, october!]) assert.ok(thin > 0.2 && thin < 0.8 * august!, `${thin}`)
})

test("through a hot July evening the grove hands over from the cicadas to the crickets: no silence between them, never both near full", () => {
  // The air mass of a hot day (30 °C at 15:00) from 18:00 to midnight, every five minutes.
  const weather = warmed(GROVE, on(7, 25, 15), 30),
    evening = Array.from({ length: 73 }, (_, k) => heard(GROVE, on(7, 25, 18, 5 * k), weather)),
    most = {
      cicadas: evening[0]!.cicadas.density,
      crickets: evening.at(-1)!.crickets.density,
    }
  assert.ok(most.cicadas > 0.8 && evening[0]!.crickets.density === 0, JSON.stringify(evening[0]))
  assert.ok(most.crickets > 0.5 && evening.at(-1)!.cicadas.density === 0)
  evening.forEach(({ cicadas, crickets }, k) => {
    const shares = [cicadas.density / most.cicadas, crickets.density / most.crickets]
    assert.ok(Math.max(...shares) > 0, `silent at step ${k}`)
    assert.ok(Math.min(...shares) < 0.5, `both sing at step ${k}: ${shares}`)
  })
})
