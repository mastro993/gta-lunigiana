import assert from "node:assert/strict"
import { test } from "node:test"

import { screenAxes } from "../../sim/view.ts"
import {
  absorptionAt,
  airCutoff,
  airLoss,
  audibility,
  CABIN,
  DEEPEST,
  deltaTaking,
  diffraction,
  doppler,
  foliageLoss,
  groundLoss,
  lineLevel,
  mixGain,
  panOf,
  sumDb,
  THICKEST,
} from "../acoustics.ts"
import { LEVELS } from "../director/levels.ts"
import { aWeight } from "../synth/__tests__/a-weighting.ts"

const near = (actual: number, expected: number, tolerance: number, what = "") =>
  assert.ok(
    Math.abs(actual - expected) <= tolerance,
    `${what} ${actual} is not ${expected} ± ${tolerance}`,
  )

test("a finite line source matches the exact table for a 200 m reach, opposite its midpoint", () => {
  const reach = [{ ax: -100, ay: 0, bx: 100, by: 0, lw: 0 }]
  const table = [
    [1, -6.1],
    [5, -13.2],
    [20, -19.6],
    [50, -24.5],
    [64, -26.0],
    [200, -34.3],
    [1000, -48.0],
  ] as const
  for (const [d, level] of table) near(lineLevel(reach, 0, d).level, level, 0.1, `d = ${d} m:`)
  // Incoherent pieces add up to the whole, and the nearest point is on the line.
  const pieces = [
    { ax: -100, ay: 0, bx: 30, by: 0, lw: 0 },
    { ax: 30, ay: 0, bx: 100, by: 0, lw: 0 },
  ]
  near(lineLevel(pieces, 10, 20).level, lineLevel(reach, 10, 20).level, 1e-9)
  assert.deepEqual(lineLevel(pieces, 10, 20), { ...lineLevel(pieces, 10, 20), x: 10, y: 0 })
  assert.equal(lineLevel([], 0, 0).level, -Infinity)
})

test("air absorbs as ISO 9613-1 has it at 70 % humidity: 4.98 dB/km at 1 kHz at 20 °C, more at 4 kHz in colder air", () => {
  // ISO 9613-1 Table 1 at 20 °C, 70 %, 101.325 kPa (its exact midband frequencies): 4.98, 9.0 and 77 dB/km.
  const mild = absorptionAt(20)
  near(airLoss(mild, 1000) * 1000, 4.98, 0.01, "1 kHz:")
  near(airLoss(mild, 2000) * 1000, 9.04, 0.05, "2 kHz:")
  near(airLoss(mild, 8000) * 1000, 77.6, 0.5, "8 kHz:")
  assert.ok(airLoss(absorptionAt(0), 4000) > 1.5 * airLoss(mild, 4000))
  for (const celsius of [-15, 0, 15, 35])
    for (let f = 20; f < 20000; f *= 1.2)
      assert.ok(airLoss(absorptionAt(celsius), f * 1.2) > airLoss(absorptionAt(celsius), f))
})

test("air's lowpass: at 15 °C the 3 dB point of the old table's rows, falling with distance, open within a few metres, held past 2 km", () => {
  const air = absorptionAt(15)
  for (const [r, f] of [
    [10, 15100],
    [25, 9100],
    [100, 4300],
    [500, 1500],
    [1000, 680],
    [2000, 315],
  ] as const)
    near(airCutoff(r, air) / f, 1, 0.016, `${r} m:`)
  assert.equal(airCutoff(2, air), 20000)
  assert.equal(airCutoff(5000, air), airCutoff(2000, air))
  for (const celsius of [-15, 0, 15, 35])
    for (let r = 1; r < 3000; r *= 1.1) {
      const at = absorptionAt(celsius)
      assert.ok(airCutoff(r * 1.1, at) <= airCutoff(r, at), `${celsius} °C, ${r} m`)
    }
})

test("cold air dulls a sound 100 m away, 4.3 kHz at 15 °C to 2.8 at 0 °C; hot air one 500 m away, 1.48 kHz to 0.82 at 30 °C", () => {
  near(airCutoff(100, absorptionAt(15)), 4279, 5)
  near(airCutoff(100, absorptionAt(0)), 2801, 5)
  near(airCutoff(500, absorptionAt(15)), 1478, 5)
  near(airCutoff(500, absorptionAt(30)), 817, 5)
})

test("Doppler at 42 m/s: +228 cents approaching, −201 receding, none at the source", () => {
  near(doppler(-100, 0, 42, 0, 0, 0, 0, 0), 228, 1)
  near(doppler(100, 0, 42, 0, 0, 0, 0, 0), -201, 1)
  // A listener chasing a source at its own speed hears no shift.
  near(doppler(-100, 0, 20, 0, 0, 0, 20, 0), 0, 1e-9)
  assert.equal(doppler(0, 0, 42, 0, 0.5, 0, 0, 0), 0)
})

test("a source along the screen's right axis pans right, ahead stays centred, inside the head fades out", () => {
  const { right, up } = screenAxes(0)
  assert.ok(panOf(right.x * 30, right.y * 30, right) > 0.8)
  assert.ok(panOf(-right.x * 30, -right.y * 30, right) < -0.8)
  near(panOf(up.x * 30, up.y * 30, right), 0, 1e-9)
  near(panOf(right.x * 0.5, right.y * 0.5, right), 0.85 / 4, 1e-9)
  // A quarter turn of the view to the left brings the old screen-up round to the right.
  near(panOf(up.x * 30, up.y * 30, screenAxes(1).right), 0.85, 1e-9)
})

test("diffraction: none in the clear, the table in the shadow, capped at 15 dB", () => {
  assert.deepEqual(diffraction(-1), { loss: 0, cutoff: 20000 })
  assert.deepEqual(diffraction(0.25), { loss: 10.1, cutoff: 1400 })
  assert.equal(diffraction(30).loss, 15)
  for (let d = 0; d < 2; d += 0.01) assert.ok(diffraction(d + 0.01).loss >= diffraction(d).loss)
})

test("ground, foliage and masking follow ISO 9613-2 and the culling rule", () => {
  assert.equal(groundLoss(20, 1.5), 0)
  near(groundLoss(50, 1.5), 3.4, 0.05)
  near(groundLoss(200, 10), 2.9, 0.05)
  assert.deepEqual([5, 15, 100, 500].map(foliageLoss), [0, 1, 6, 12])
  assert.deepEqual(
    [40, 30, 25, 10].map((level) => audibility(level, 35)),
    [1, 1, 0.5, 0],
  )
})

test("an edge past DEEPEST and foliage past THICKEST take no more: the way need not be measured further", () => {
  for (const more of [1e-9, 0.1, 50, 5000]) {
    assert.deepEqual(diffraction(DEEPEST + more), diffraction(Infinity))
    assert.equal(foliageLoss(THICKEST + more), foliageLoss(THICKEST))
  }
})

test("an edge over `deltaTaking` takes at least the loss asked for; past the cap none does", () => {
  for (let loss = -1; loss <= 15; loss += 0.1) {
    const delta = deltaTaking(loss)
    assert.ok(delta <= DEEPEST && diffraction(delta).loss >= loss, `${loss} dB at ${delta} m`)
  }
  assert.equal(deltaTaking(15.1), Infinity)
})

test("mix calibration: a running step on stone from 1 m plays at gain 1, levels add as energy", () => {
  near(mixGain(LEVELS.step.db, 0), 1, 1e-9)
  // Source levels are compressed 0.6 : 1, losses are not.
  near(20 * Math.log10(mixGain(106, 0) / mixGain(116, 0)), -6, 1e-9)
  near(20 * Math.log10(mixGain(116, 10) / mixGain(116, 0)), -10, 1e-9)
  near(sumDb([60, 60]), 63.01, 0.01)
})

/**
 * Cars' insertion loss with the windows closed, dB by third-octave band (Hz): the mean of three cars at eight angles of
 * incidence, read off Fig. 16 of the US DOT's "Effectiveness of audible warning devices on emergency vehicles" (BBN for the
 * TSC, 1977, DOT-TSC-OST-77-38), measured with white noise from a loudspeaker array at the driver's head.
 */
const WINDOWS_UP = [
  [63, 14],
  [125, 17],
  [250, 19],
  [500, 21],
  [700, 27],
  [1000, 27.5],
  [1600, 28],
  [1800, 27],
  [2000, 27.5],
  [4000, 30],
  [8000, 32],
] as const

test("a closed cabin takes, A-weighted, within 2 dB of what cars measured with their windows up, for every kind of sound", () => {
  const bands = Array.from({ length: 24 }, (_, k) => 50 * 2 ** (k / 3))
  const measured = (hz: number) => {
    const i = WINDOWS_UP.findIndex(([f]) => f >= hz)
    if (i <= 0) return WINDOWS_UP[i === 0 ? 0 : WINDOWS_UP.length - 1]![1]
    const [a, la] = WINDOWS_UP[i - 1]!,
      [b, lb] = WINDOWS_UP[i]!
    return la + ((lb - la) * Math.log(hz / a)) / Math.log(b / a)
  }
  // The flat loss and the emitter's lowpass, a Butterworth biquad.
  const model = (hz: number) =>
    CABIN.panda.loss + 10 * Math.log10(1 + (hz / CABIN.panda.cutoff) ** 4)
  // Band levels, dB, of the sounds a driver hears from outside: a rumble, a car passing, speech, a horn, birdsong, rain's hiss.
  const sounds: Record<string, (hz: number) => number> = {
    engine: (hz) => -6 * Math.log2(Math.max(1, hz / 200)),
    traffic: (hz) => -6 * Math.log2(Math.max(1, hz / 1000)),
    speech: (hz) => (hz < 500 ? -3 * Math.log2(500 / hz) : -6 * Math.log2(hz / 500)),
    horn: (hz) => (hz >= 400 && hz <= 4000 ? -3 * Math.log2(hz / 400) : -40),
    birds: (hz) => (hz >= 2000 && hz <= 8000 ? 0 : -40),
    rain: (hz) => 10 * Math.log10(hz / 1000),
  }
  const lossA = (sound: (hz: number) => number, loss: (hz: number) => number) => {
    let outside = 0,
      inside = 0
    for (const hz of bands) {
      const power = 10 ** (sound(hz) / 10) * aWeight(hz)
      outside += power
      inside += power * 10 ** (-loss(hz) / 10)
    }
    return 10 * Math.log10(outside / inside)
  }
  for (const [name, sound] of Object.entries(sounds))
    near(lossA(sound, model), lossA(sound, measured), 2, name)
  for (const car of [
    "truck",
    "carabinieri",
    "cinquecento",
    "punto",
    "duster",
    "tipo",
    "van",
    "bus",
  ] as const)
    assert.deepEqual(CABIN[car], CABIN.panda, car)
})
