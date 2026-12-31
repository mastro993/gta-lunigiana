import assert from "node:assert/strict"
import { test } from "node:test"

import { groundZ } from "../../../sim/map/ground.ts"
import type { WeatherValue } from "../../../sim/schema.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../../sim/sky/calendar.ts"
import { conditionsAt } from "../../../sim/sky/local.ts"
import { mixGain } from "../../acoustics.ts"
import { skyAt } from "../../index.ts"
import { ambienceAt } from "../../places.ts"
import { GALE_DB } from "../levels.ts"
import {
  CALM,
  car,
  FIELD,
  GROVE,
  HILLSIDE,
  MEADOW,
  RIDGE,
  rig,
  SOUTH,
  away,
  world,
} from "../testing.ts"

interface Spot {
  readonly x: number
  readonly y: number
}

/** Game time `hour`:`minute` on `day` `month` 2026, Rome time. */
const on = (month: number, day: number, hour: number, minute = 0): number =>
  utcFromRome(daysFromCivil(2026, month, day) * DAY + hour * 3600 + minute * 60)
/** The issue's hot July afternoon: 15:00 on 15 July. */
const AFTERNOON = on(7, 15, 15)
/** A clear sky in the usual wind. */
const CLEAR: WeatherValue = { ...CALM, cloud: 0 }

/** `weather` with the air mass that brings `spot` to `celsius` at `t`. */
const warmed = (spot: Spot, t: number, celsius: number, weather: WeatherValue = CLEAR) => ({
  ...weather,
  anomaly:
    celsius -
    conditionsAt(t, { ...weather, anomaly: 0 }, spot.x, spot.y, groundZ(spot.x, spot.y)).celsius,
})

/** The cicadas held at `spot` at `t` in `weather` (by default clear and 30 °C there), with the director's other offers. */
const heard = (spot: Spot, t = AFTERNOON, weather = warmed(spot, t, 30), more = {}) => {
  const director = rig()
  director.hear(world(spot, { sky: skyAt(t), weather, ...more }))
  const held = director.held(),
    cicadas = held.get("cicadas")
  return {
    held,
    density: cicadas?.sound.kind === "cicadas" ? cicadas.sound.density : 0,
    gain: cicadas?.at.gain ?? 0,
  }
}

test("on 15 July at 15:00, clear and 30 °C, cicadas sing in an olive grove and a wood on low ground, faintly on a meadow by a wood, not on open ground away from trees nor on a 900 m ridge", () => {
  const grove = heard(GROVE),
    wood = heard(HILLSIDE)
  assert.ok(ambienceAt(GROVE.x, GROVE.y).forest === 0, "the grove is olives, no wood")
  assert.ok(grove.density > 0.8 && wood.density > 0.95, JSON.stringify([grove, wood]))
  const meadow = heard(MEADOW).density
  assert.ok(meadow > 0 && meadow < 0.2, `the meadow's ${meadow}`)
  assert.equal(heard(FIELD).held.has("cicadas"), false)
  assert.ok(groundZ(RIDGE.x, RIDGE.y) > 850 && ambienceAt(RIDGE.x, RIDGE.y).trees > 0.3)
  assert.equal(heard(RIDGE).held.has("cicadas"), false)
})

test("cicadas are silent in air under 23 °C, in rain, in a wind over 8 m/s, and with the sun down in air under 25 °C", () => {
  assert.equal(heard(GROVE, AFTERNOON, warmed(GROVE, AFTERNOON, 22.9)).density, 0)
  assert.equal(heard(GROVE, AFTERNOON, { ...warmed(GROVE, AFTERNOON, 30), precip: 1 }).density, 0)
  assert.equal(heard(GROVE, AFTERNOON, { ...warmed(GROVE, AFTERNOON, 30), wind: 8.1 }).density, 0)
  const dusk = on(7, 15, 21, 15)
  assert.ok(skyAt(dusk).sun < 0)
  assert.equal(heard(GROVE, dusk, warmed(GROVE, dusk, 24.9)).density, 0)
  // Still hot after sunset, a few go on.
  assert.ok(heard(GROVE, dusk, warmed(GROVE, dusk, 28)).density > 0)
})

test("cicadas are silent on 20 May and 1 October however hot, and sing from June to mid-September", () => {
  for (const [month, day] of [
    [5, 20],
    [10, 1],
  ] as const) {
    const t = on(month, day, 15)
    assert.equal(heard(GROVE, t, warmed(GROVE, t, 35)).density, 0, `${day}/${month}`)
  }
  for (const [month, day] of [
    [6, 15],
    [8, 20],
    [9, 1],
  ] as const) {
    const t = on(month, day, 15)
    assert.ok(heard(GROVE, t, warmed(GROVE, t, 35)).density > 0, `${day}/${month}`)
  }
})

test("a cloud coming over or a cooling evening thins the chorus out rather than stopping it at once", () => {
  const weather = warmed(GROVE, AFTERNOON, 30)
  const clouding = [0, 0.4, 0.6, 0.8, 1].map(
    (cloud) => heard(GROVE, AFTERNOON, { ...weather, cloud }).density,
  )
  assert.ok(
    clouding.every((d, i) => i === 0 || (d < clouding[i - 1]! && d > 0)),
    JSON.stringify(clouding),
  )
  // The same air mass through the evening, every 15 minutes from 19:30 to 22:00: the chorus falls in steps of under half the full.
  const evening = Array.from(
    { length: 11 },
    (_, k) => heard(GROVE, on(7, 15, 19, 30 + 15 * k), weather).density,
  )
  assert.ok(evening[0]! > 0.8 && evening.at(-1) === 0, JSON.stringify(evening))
  assert.ok(
    evening.every((d, i) => i === 0 || (d <= evening[i - 1]! && evening[i - 1]! - d < 0.45)),
    JSON.stringify(evening),
  )
  assert.ok(evening.filter((d) => d > 0 && d < 0.8).length >= 2, JSON.stringify(evening))
})

test("a full chorus raises the masking floor, as the other beds do: a Panda idling 22 m off, heard on a 22 °C afternoon, is lost in it", () => {
  const panda = { vehicles: [car(1, "panda", away(GROVE, 22, SOUTH))] }
  const engine = (celsius: number) =>
    heard(GROVE, AFTERNOON, warmed(GROVE, AFTERNOON, celsius), panda).held.has("engine:1")
  assert.deepEqual([engine(22), engine(30)], [true, false])
})

test("in a closed car the chorus masks only as much as comes through its body: a Panda idling outside is heard as far at 30 °C as at 22", () => {
  /** The farthest (m, every 5 from 10 to 150) a Panda idling south of the listener's own Panda at `HILLSIDE` is heard, in air of `celsius`. */
  const reach = (celsius: number) => {
    let farthest = 0
    for (let r = 10; r <= 150; r += 5) {
      const vehicles = [
        car(1, "panda", HILLSIDE, { mine: true }),
        car(2, "panda", away(HILLSIDE, r, SOUTH)),
      ]
      const { held } = heard(HILLSIDE, AFTERNOON, warmed(HILLSIDE, AFTERNOON, celsius), {
        vehicles,
        listener: { ...world(HILLSIDE).listener, car: 1 },
      })
      if (held.has("engine:2")) farthest = r
    }
    return farthest
  }
  assert.equal(heard(HILLSIDE, AFTERNOON, warmed(HILLSIDE, AFTERNOON, 22)).density, 0)
  assert.equal(reach(30), reach(22))
})

test("a full chorus never takes the limiter: its voice's 0.7 peak at most plays under a bed's loudest, the gale's", () => {
  const { density, gain } = heard(HILLSIDE)
  assert.equal(density, 1)
  // A bed's nominal 0.5 peak at the gale's gain is the loudest the limiter lets through untouched (`GALE_DB`); the chorus peaks
  // under 0.7 (synth/__tests__/cicadas.test.ts).
  assert.ok(0.7 * gain < 0.5 * mixGain(GALE_DB, 0), `${gain}`)
})
