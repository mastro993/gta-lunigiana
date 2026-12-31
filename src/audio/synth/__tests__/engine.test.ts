import assert from "node:assert/strict"
import { test } from "node:test"

import { STAGE_FROM } from "../../../sim/damage.ts"
import { type EngineSpec, VEHICLE_MODELS, VEHICLES } from "../../../sim/vehicles.ts"
import type { EngineModel } from "../../types.ts"
import { CABIN, engineQuiet, engineTargets, timbre, timbreOf, variation } from "../engine.ts"

const db = (a: number, b: number) => 20 * Math.log10(a / b)
/** A petrol four-stroke four of 1.2 l, naturally aspirated, revving 800–6200: the Panda's engine. */
const FOUR: EngineSpec = VEHICLES.panda.engine
const of = (more: Partial<EngineSpec>) => timbreOf({ ...FOUR, ...more })
const at = (
  model: keyof typeof VEHICLES,
  rpm: number,
  load: number,
  inside = false,
  variant = 0.5,
  damage = 0,
  misfire = false,
) => engineTargets(timbre(model), rpm, load, inside, variant, damage, misfire)

test("firing pulses per revolution come from the cylinders and the cycle: half of them on a four-stroke, all of them on a two-stroke", () => {
  assert.deepEqual(
    [
      of({ cylinders: 4 }),
      of({ cylinders: 6 }),
      of({ strokes: 2, cylinders: 1 }),
      of({ strokes: 2, cylinders: 2 }),
    ].map((t) => t.pulses),
    [2, 3, 1, 2],
  )
  assert.equal(at("panda", 6000, 1).hz, 200)
  assert.equal(at("ape", 6000, 1).hz, 100)
  assert.equal(at("truck", 2000, 1).hz, 100)
})

test("a bigger engine sounds bigger: its exhaust formants fall as the cube root of the displacement, its sub rises with the size of each cylinder", () => {
  const small = of({}),
    big = of({ displacement: 8 * FOUR.displacement })
  for (const [i, formant] of small.formants.entries())
    assert.ok(Math.abs(big.formants[i]![0] / formant[0] - 0.5) < 1e-9, `formant ${i}`)
  assert.ok(big.lowpass[0] < small.lowpass[0])
  assert.ok(of({ cylinders: 2 }).sub > small.sub && of({ cylinders: 8 }).sub < small.sub)
})

test("a two-stroke is brighter and thinner than a four-stroke of its size, and rattles at its firing rate", () => {
  const two = of({ strokes: 2 }),
    four = of({})
  assert.ok(
    two.formants[0]![0] > four.formants[0]![0] &&
      two.highpass > four.highpass &&
      two.lowpass[1] > four.lowpass[1],
  )
  assert.notEqual(two.wave, "sawtooth")
  assert.ok(two.noise.pulse > 0 && four.noise.pulse === 0)
})

test("a diesel clatters at its firing rate and a petrol four does not; only a turbo whines", () => {
  assert.ok(of({ fuel: "diesel" }).noise.pulse > 0)
  assert.equal(of({}).noise.pulse, 0)
  assert.equal(of({}).turbo, 0)
  assert.ok(
    of({ aspiration: "turbo" }).turbo > 0 && of({ fuel: "diesel", aspiration: "turbo" }).turbo > 0,
  )
  assert.deepEqual(
    VEHICLE_MODELS.map((model) => timbre(model).turbo > 0),
    VEHICLE_MODELS.map((model) => VEHICLES[model].engine.aspiration === "turbo"),
  )
})

test("the Giulia's sports exhaust voices it below its 2 l: darker than the Panda's 1.2 l, where size alone would put it barely under", () => {
  const giulia = timbre("carabinieri").formants[0]![0],
    panda = timbre("panda").formants[0]![0],
    bySize = timbreOf(VEHICLES.carabinieri.engine).formants[0]![0]
  assert.ok(giulia < 0.8 * bySize && bySize < panda, `${giulia} / ${bySize} / ${panda} Hz`)
})

test("cars that share an engine, or nearly, play apart: the 500 over the Panda over the Grande Punto on the 1.2 FIRE, the Duster's dCi under the Tipo SW's MultiJet, the Ducato's 2.3 under both", () => {
  const first = (model: (typeof VEHICLE_MODELS)[number]) => timbre(model).formants[0]![0]
  // A variant moves the formants ±4 %: past 1.04 / 0.96 the two ranges never overlap, whatever their variants.
  const apart = (high: number, low: number) => high * 0.96 > low * 1.04
  assert.ok(apart(first("cinquecento"), first("panda")), "the 500 over the Panda")
  assert.ok(apart(first("panda"), first("punto")), "the Panda over the Grande Punto")
  assert.ok(apart(first("tipo"), first("duster")), "the Tipo SW over the Duster")
  assert.ok(apart(first("duster"), first("van")), "the Duster over the Ducato")
})

test("the tractor's 3.2 l diesel and its stack play apart from the Ducato's 2.3 over it and the marble truck's under it", () => {
  const first = (model: (typeof VEHICLE_MODELS)[number]) => timbre(model).formants[0]![0]
  const apart = (high: number, low: number) => high * 0.96 > low * 1.04
  assert.ok(
    apart(first("van"), first("tractor")),
    `the Ducato over the tractor: ${first("van")} / ${first("tractor")} Hz`,
  )
  assert.ok(
    apart(first("tractor"), first("truck")),
    `the tractor over the truck: ${first("tractor")} / ${first("truck")} Hz`,
  )
})

test("the bus's 6.7 l six plays apart from the tractor's 3.2 l four over it and the marble truck's 12.9 l under it", () => {
  const first = (model: (typeof VEHICLE_MODELS)[number]) => timbre(model).formants[0]![0]
  const apart = (high: number, low: number) => high * 0.96 > low * 1.04
  assert.ok(
    apart(first("tractor"), first("bus")),
    `the tractor over the bus: ${first("tractor")} / ${first("bus")} Hz`,
  )
  assert.ok(
    apart(first("bus"), first("truck")),
    `the bus over the truck: ${first("bus")} / ${first("truck")} Hz`,
  )
})

test("idle is 11 dB under full load at the redline in gain, overrun in between, and darker", () => {
  const { idle, redline } = VEHICLES.panda.engine
  const full = at("panda", redline, 1),
    still = at("panda", idle, 0),
    overrun = at("panda", redline, 0)
  assert.ok(Math.abs(db(still.gain, full.gain) + 11) < 1e-9)
  assert.ok(overrun.gain > still.gain && overrun.gain < full.gain)
  assert.ok(still.lowpass < overrun.lowpass && overrun.lowpass < full.lowpass)
  assert.equal(at("panda", 0, 0).gain, still.gain, "revs under idle read as idle")
})

/**
 * How far under its render at the redline under full load each model's voice played (A-weighted, dB) at {revs, load}: idle
 * with no load, idle under full load, a quarter of the revs at 0.1 load, half the revs at 0.3 load, the redline with no load.
 * Rendered offline in headless Edge (outside tone, as new, variant 0.5), 2 s after 0.6 s settling.
 */
const PLAYED = {
  panda: [25.4, 17.6, 16.1, 9.8, 8.8],
  ape: [26.4, 12.8, 17.4, 10.6, 11.3],
  truck: [25.2, 15.5, 17.1, 9.9, 10.3],
  carabinieri: [28.5, 20.6, 17.8, 11.7, 10.1],
  cinquecento: [25.1, 17.3, 16.0, 9.7, 8.5],
  punto: [25.8, 18.0, 16.3, 10.1, 9.0],
  duster: [25.9, 16.1, 16.7, 10.6, 10.0],
  tipo: [25.7, 15.9, 16.7, 10.6, 10.0],
  van: [25.7, 15.9, 16.8, 10.6, 10.1],
  tractor: [22.8, 13.1, 15.4, 9.9, 10.4],
  bus: [25.6, 15.8, 17.0, 9.8, 10.1],
  atr220: [24.1, 14.3, 16.7, 10.4, 10.5],
} as const satisfies Record<EngineModel, ReadonlyArray<number>>

// Regression: masking counted an idling engine 11 dB under full load at the redline, the gain law alone, while the voice
// played it 23–29 dB under (A-weighted), so an idling car was culled later than it should be.
test("masking counts the level an engine plays: idle with no load 23–29 dB under its nominal, as rendered, none at the redline under full load", () => {
  const points = [
    [0, 0],
    [0, 1],
    [0.25, 0.1],
    [0.5, 0.3],
    [1, 0],
  ] as const
  for (const model of Object.keys(PLAYED) as ReadonlyArray<EngineModel>) {
    const { idle, redline } = timbre(model)
    assert.equal(engineQuiet(model, redline, 1), 0, model)
    for (const [k, [revs, load]] of points.entries()) {
      const quiet = engineQuiet(model, idle + revs * (redline - idle), load)
      assert.ok(
        Math.abs(quiet - PLAYED[model][k]!) < 1.4,
        `${model} at ${revs} revs, ${load} load: counted ${quiet.toFixed(1)} dB, played ${PLAYED[model][k]}`,
      )
    }
  }
})

test("the driver's seat dulls the own engine behind the firewall and leaves its level to the director", () => {
  const outside = at("carabinieri", 3000, 0.5),
    inside = at("carabinieri", 3000, 0.5, true)
  assert.equal(inside.gain, outside.gain)
  assert.deepEqual(
    [inside.cabinHz, inside.shelf, outside.cabinHz, outside.shelf],
    [CABIN.lowpass, CABIN.shelf, 20000, 0],
  )
})

test("every model peaks at the same nominal level at the redline under full load (the director sets each model's loudness)", () => {
  for (const model of VEHICLE_MODELS)
    assert.equal(at(model, VEHICLES[model].engine.redline, 1).gain, 0.5 * timbre(model).trim, model)
})

test("only turbo models whine, and only under load", () => {
  assert.equal(at("panda", 6000, 1).turbo, 0)
  assert.equal(at("truck", 2000, 0).turbo, 0)
  assert.ok(at("truck", 2000, 1).turbo > 0)
})

test("two vehicles of one model differ a little: 4 % in pitch and 8 % in exhaust formants end to end, nothing else of the law", () => {
  const low = at("panda", 3000, 0.5, false, 0),
    high = at("panda", 3000, 0.5, false, 1),
    nominal = at("panda", 3000, 0.5)
  assert.equal(nominal.hz, 100)
  assert.ok(Math.abs(high.hz / low.hz - 1.02 / 0.98) < 1e-9, `${high.hz / low.hz}`)
  assert.deepEqual({ ...low, hz: 0 }, { ...high, hz: 0 })
  assert.deepEqual(
    [variation(0).formant, variation(0.5).formant, variation(1).formant],
    [0.96, 1, 1.04],
  )
})

test("an engine with no damage has no wobble, jitter or knock, and its gate is open", () => {
  for (const [model, rpm, load] of [
    ["panda", 3000, 0.5],
    ["truck", 1800, 0.6],
    ["ape", 6800, 1],
    ["carabinieri", 750, 0],
  ] as const) {
    const { rough, jitter, knock, gate } = at(model, rpm, load)
    assert.deepEqual([rough, jitter, knock, gate], [0, 0, 0, 1], model)
  }
  assert.equal(engineQuiet("panda", 3000, 0.5, 0), engineQuiet("panda", 3000, 0.5))
})

test("damage dulls, softens, roughens and knocks an engine: rough from 0.2 before any smoke, knocking from the medium stage", () => {
  const panda = (damage: number, rpm = 3000, load = 0.5) =>
    at("panda", rpm, load, false, 0.5, damage)
  const [nominal, light, medium, severe] = [
    panda(0),
    panda(0.3),
    panda(STAGE_FROM.medium + 0.1),
    panda(0.9),
  ]
  for (const worn of [light, medium, severe])
    assert.ok(
      worn.lowpass < nominal.lowpass &&
        worn.drive < nominal.drive &&
        worn.gain < nominal.gain &&
        worn.hz === nominal.hz,
    )
  assert.ok(severe.lowpass < medium.lowpass && medium.lowpass < light.lowpass)
  assert.deepEqual([panda(0.2).rough, panda(0.2).jitter], [0, 0])
  assert.ok(
    light.rough > 0 &&
      medium.rough > light.rough &&
      severe.rough > medium.rough &&
      severe.jitter > medium.jitter,
  )
  assert.deepEqual([panda(STAGE_FROM.medium).knock, light.knock], [0, 0])
  assert.ok(medium.knock > 0 && severe.knock > medium.knock)
  // Loudest off the throttle; full load masks it.
  assert.ok(Math.abs(panda(0.9, 3000, 1).knock / panda(0.9, 3000, 0).knock - 0.5) < 1e-9)
  // The wobble swings the output between 1 − 2·rough and 1: it never inverts it.
  assert.ok(panda(1).rough <= 0.5)
})

test("a misfire closes the engine's gate, whatever its damage; nothing else of the law moves", () => {
  const firing = at("truck", 1500, 1, false, 0.5, 0.9),
    misfiring = at("truck", 1500, 1, false, 0.5, 0.9, true)
  assert.ok(firing.gate === 1 && misfiring.gate > 0 && misfiring.gate < 0.2)
  assert.deepEqual({ ...misfiring, gate: 1 }, firing)
})

test("damage never lifts an engine's output gain over its nominal, and engineQuiet counts what it takes off the gain", () => {
  for (const model of VEHICLE_MODELS) {
    const { idle, redline } = VEHICLES[model].engine,
      nominal = 0.5 * timbre(model).trim
    for (const rpm of [idle, (idle + redline) / 2, redline]) {
      for (const load of [0, 0.5, 1]) {
        for (const damage of [0, 0.3, 0.6, 0.9, 1]) {
          const t = at(model, rpm, load, false, 0.5, damage)
          assert.ok(
            t.gain <= nominal && t.gate <= 1 && t.rough >= 0,
            `${model} ${rpm} ${load} ${damage}`,
          )
          const filtered = engineQuiet(model, rpm, load) - db(nominal, at(model, rpm, load).gain)
          assert.ok(
            Math.abs(db(nominal, t.gain) + filtered - engineQuiet(model, rpm, load, damage)) < 1e-9,
            `${model} ${rpm} ${load} ${damage}`,
          )
        }
      }
    }
  }
  assert.ok(Math.abs(engineQuiet("panda", 6200, 1, 1) - 2) < 1e-9, "2 dB weaker at full damage")
  assert.deepEqual(
    at("panda", 3000, 0.5, false, 0.5, Number.NaN),
    at("panda", 3000, 0.5),
    "NaN damage is none",
  )
})
