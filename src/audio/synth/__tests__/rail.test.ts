import assert from "node:assert/strict"
import { test } from "node:test"

import { allOf, gustSamples } from "../../buffers.ts"
import { fft, seeded } from "../crash/dsp.ts"
import { TRAIN_TONES, trainBlasts } from "../horns.ts"
import {
  brakesQuiet,
  brakesTargets,
  clacksAhead,
  curveSquealQuiet,
  curveSquealTargets,
  LOOKAHEAD,
  RAILS_TOP,
  railsQuiet,
  railsTargets,
  SQUEAL_GATE,
  SQUEAL_LOOP,
  squealSteps,
} from "../rail.ts"

const FRAME = 1 / 60

test("a train rolls 30 dB quieter per decade of speed under its nominal, at its top speed, and its band follows the speed over the rails' roughness", () => {
  assert.equal(railsQuiet(RAILS_TOP), 0)
  assert.ok(Math.abs(railsQuiet(RAILS_TOP / 10) - 30) < 1e-9)
  // The voice's own gains fall as the law does.
  const top = railsTargets(RAILS_TOP),
    tenth = railsTargets(-RAILS_TOP / 10)
  assert.ok(Math.abs(20 * Math.log10(top.roar / tenth.roar) - 30) < 1e-9)
  assert.ok(Math.abs(railsTargets(80 / 3.6).band - 889) < 1, `${railsTargets(80 / 3.6).band}`)
  assert.equal(railsTargets(0).roar, 0)
})

/** The clacks of `axles` (s at time 0) rolling at `v` m/s over `joints`, frame by frame for `seconds`, as absolute times. */
const rollOver = (
  axles: ReadonlyArray<number>,
  joints: ReadonlyArray<number>,
  v: number,
  seconds: number,
  dt = FRAME,
) => {
  const times: Array<number> = []
  let from: ReadonlyArray<number> | undefined
  for (let t = 0; t < seconds; t += dt) {
    const ahead = clacksAhead(
      from,
      axles.map((a) => a + v * t),
      joints,
      v,
    )
    from = ahead.from
    times.push(...ahead.times.map((dt) => t + dt))
  }
  return times.sort((a, b) => a - b)
}

test("each axle clacks once over each joint, when it gets there, frame after frame", () => {
  // Two axles 2.6 m apart at 20 m/s over joints at 10 and 46 m: four clacks, each at the time its axle reaches its joint.
  const times = rollOver([0, -2.6], [10, 46], 20, 3)
  const expected = [10 / 20, 12.6 / 20, 46 / 20, 48.6 / 20]
  assert.equal(times.length, 4, `${times}`)
  for (const [i, t] of times.entries()) assert.ok(Math.abs(t - expected[i]!) < 1e-9, `${times}`)
  // Frames of any length (a 30 Hz display, a long one) give the same clacks.
  assert.deepEqual(rollOver([0, -2.6], [10, 46], 20, 3, 1 / 30).length, 4)
  assert.deepEqual(rollOver([0, -2.6], [10, 46], 20, 3, LOOKAHEAD).length, 4)
})

test("a train backing up clacks over the joints behind it; one too slow to clack, or after a stall, starts afresh", () => {
  assert.equal(rollOver([0], [-10, 10], -10, 2).length, 1)
  assert.equal(clacksAhead(undefined, [9.99], [10], 0.2).times.length, 0)
  // Reversed: what was scheduled ahead now lies behind, so the axle carries on from where it is.
  const ahead = clacksAhead([5], [4], [3, 6], -10)
  assert.deepEqual(
    ahead.times.map((t) => Number(t.toFixed(6))),
    [0.1],
  )
})

test("a train's brakes squeal on every stop, braking harder than a tenth of the emergency rate over the last metres, below 3 m/s, not coasting", () => {
  const squeal = (speed: number, brake: number) => brakesTargets({ kind: "brakes", speed, brake })
  assert.equal(squeal(1, 0.6), 1)
  assert.equal(squeal(1, 0.05), 0)
  // Regression: it opened from 6 m/s, and an AI train's stop squealed for 19 s.
  assert.equal(squeal(3, 1), 0)
  assert.equal(squeal(0, 1), 0)
  assert.ok(squeal(2, 0.3) > 0 && squeal(2, 0.3) < squeal(1, 0.3))
  assert.ok(brakesQuiet({ kind: "brakes", speed: 1, brake: 0.6 }) < 1e-9)
  assert.ok(Number.isFinite(brakesQuiet({ kind: "brakes", speed: 10, brake: 1 })))
})

test("a train's wheels squeal round a curve tighter than 300 m, at their loudest from 100 wheelbases in, rolling on dry rail only", () => {
  const squeal = (radius: number, speed = 15, wet = 0) =>
    curveSquealTargets({ kind: "curveSqueal", radius, speed, wet })
  assert.equal(squeal(255), 1)
  assert.equal(squeal(200), 1)
  assert.equal(squeal(300), 0)
  assert.equal(squeal(Infinity), 0)
  assert.ok(squeal(280) > 0 && squeal(280) < 1, `${squeal(280)}`)
  assert.equal(squeal(220, 0), 0)
  assert.equal(squeal(220, 15, 1), 0)
  assert.ok(
    Math.abs(curveSquealQuiet({ kind: "curveSqueal", radius: 220, speed: 15, wet: 0 })) < 1e-9,
  )
  assert.equal(curveSquealQuiet({ kind: "curveSqueal", radius: 400, speed: 15, wet: 0 }), 60)
})

/** `x`'s power spectrum averaged over 8192-point Hann frames, half overlapping. */
const welch = (x: Float32Array): Float64Array => {
  const n = 8192,
    power = new Float64Array(n / 2)
  for (let at = 0; at + n <= x.length; at += n / 2) {
    const re = new Float64Array(n),
      im = new Float64Array(n)
    for (let i = 0; i < n; i++) re[i] = x[at + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n))
    fft(re, im)
    for (let k = 0; k < n / 2; k++) power[k]! += re[k]! ** 2 + im[k]! ** 2
  }
  return power
}

/** `x`'s level in each third-octave band from 2 to 10 kHz, dB under the loudest of them. */
const thirds = (x: Float32Array, rate: number): ReadonlyArray<number> => {
  const power = welch(x),
    bin = rate / 8192,
    db = [2000, 2500, 3150, 4000, 5000, 6300, 8000, 10000].map((hz) => {
      let sum = 0
      for (let k = Math.ceil((hz * 2 ** (-1 / 6)) / bin); k < (hz * 2 ** (1 / 6)) / bin; k++)
        sum += power[k]!
      return 10 * Math.log10(sum + 1e-30)
    })
  return db.map((band) => band - Math.max(...db))
}

/** How far `x`'s level over 10 ms ranges, dB: from its 10th percentile to its 90th. */
const swing = (x: Float32Array, rate: number): number => {
  const hop = rate / 100,
    db: Array<number> = []
  for (let at = 0; at + hop <= x.length; at += hop) {
    let sum = 0
    for (let i = at; i < at + hop; i++) sum += x[i]! ** 2
    db.push(10 * Math.log10(sum / hop + 1e-30))
  }
  db.sort((a, b) => a - b)
  return db[Math.floor(db.length * 0.9)]! - db[Math.floor(db.length * 0.1)]!
}

/** `x`'s kurtosis: 1.5 for a sine, 3 for Gaussian noise, more the more its energy comes in clicks. */
const kurtosis = (x: Float32Array): number => {
  let mean = 0
  for (const v of x) mean += v / x.length
  let m2 = 0,
    m4 = 0
  for (const v of x) {
    m2 += (v - mean) ** 2 / x.length
    m4 += (v - mean) ** 4 / x.length
  }
  return m4 / m2 ** 2
}

/** The voice #400 first shipped, as its graph played it: a wheel's 4.1 kHz tone and its second harmonic 14 dB under, its level swelling ±35 % and its pitch wandering ±15 cents with the gust signal ×6. */
const whistle = (rate: number, seconds: number): Float32Array => {
  const gust = gustSamples(8000 * 64, seeded(1)),
    out = new Float32Array(rate * seconds)
  let phase = 0
  for (let i = 0; i < out.length; i++) {
    const g = gust[Math.floor((i * 6 * 8000) / rate) % gust.length]!
    phase += (2 * Math.PI * 4100 * 2 ** ((15 * g) / 1200)) / rate
    out[i] = 0.35 * (1 + 0.35 * g) * (Math.sin(phase) + 0.2 * Math.sin(2 * phase))
  }
  return out
}

/** What makes a sound grind: its energy over most of 2–10 kHz, in bursts, rough as noise is. */
const grinds = (x: Float32Array, rate: number) => ({
  bands: thirds(x, rate).filter((db) => db >= -10).length,
  swing: swing(x, rate),
  kurtosis: kurtosis(x),
})

// Regression: the user heard the squeal #400 first shipped, and the friction model after it, as a whistle; they chose the flange's
// grinding.
test("a train's wheels grind round a curve, never whistle: energy over most of 2–10 kHz, in bursts, rough as noise, where the tone it replaced fills one band, holds steady and is smooth", () => {
  const rate = SQUEAL_LOOP.rate
  for (const random of [undefined, seeded(1), seeded(2)]) {
    const wheels = grinds(allOf(squealSteps(rate, SQUEAL_LOOP.seconds, random)), rate)
    assert.ok(
      wheels.bands >= 6 && wheels.swing > 15 && wheels.kurtosis > 2.5,
      JSON.stringify(wheels),
    )
  }
  const tone = grinds(whistle(rate, 10), rate)
  assert.ok(tone.bands === 1 && tone.swing < 5 && tone.kurtosis < 2, JSON.stringify(tone))
})

// Regression: its loudest clicks peaked at 2.5, ten times its RMS, and its rows on the audition page clipped.
test("the wheels' squeal loops at its RMS with no seam, peaking near three times it, the same loop each time", () => {
  const wheels = allOf(squealSteps(SQUEAL_LOOP.rate, SQUEAL_LOOP.seconds))
  let energy = 0,
    biggest = 0,
    peak = 0
  for (let i = 0; i < wheels.length; i++) {
    energy += wheels[i]! ** 2
    peak = Math.max(peak, Math.abs(wheels[i]!))
    if (i > 0) biggest = Math.max(biggest, Math.abs(wheels[i]! - wheels[i - 1]!))
  }
  assert.ok(Math.abs(Math.sqrt(energy / wheels.length) - SQUEAL_LOOP.rms) < 1e-3)
  assert.ok(peak < 3.2 * SQUEAL_LOOP.rms, `${peak}`)
  assert.ok(Math.abs(wheels[0]! - wheels.at(-1)!) <= biggest)
  // The one the user chose, by ear: rendered from the same seed.
  assert.deepEqual(allOf(squealSteps(SQUEAL_LOOP.rate, SQUEAL_LOOP.seconds)), wheels)
})

test("a curve's squeal comes and goes: open about 60 % of the time, for about a second at a time", () => {
  const opens: Array<number> = [],
    shuts: Array<number> = []
  let open = 0,
    total = 0
  for (const seed of [1, 2, 3, 4]) {
    const gust = gustSamples(8000 * 64, seeded(seed)),
      dt = 1 / (8000 * SQUEAL_GATE.rate)
    let run = 0,
      was = true
    for (const [i, g] of gust.entries()) {
      const k = Math.round(((g + 1) / 2) * (SQUEAL_GATE.curve.length - 1)),
        on = SQUEAL_GATE.curve[k]! >= 0.5
      total++
      if (on) open++
      if (i > 0 && on !== was) {
        ;(was ? opens : shuts).push(run * dt)
        run = 0
      }
      run++
      was = on
    }
  }
  const median = (runs: Array<number>) => runs.sort((a, b) => a - b)[runs.length >> 1]!
  assert.ok(Math.abs(open / total - 0.6) < 0.05, `${open / total}`)
  assert.ok(median(opens) > 0.8 && median(opens) < 2, `${median(opens)}`)
  assert.ok(median(shuts) > 0.4 && median(shuts) < 1.5, `${median(shuts)}`)
  assert.equal(SQUEAL_GATE.curve[0], 0)
  assert.equal(SQUEAL_GATE.curve.at(-1), 1)
})

test("a train's horn sounds EN 15153-2's tones one at a time: a moderately long high blast, or the alarm, high and low in turn", () => {
  assert.ok(Math.abs(TRAIN_TONES.high - 660) <= 30 && Math.abs(TRAIN_TONES.low - 370) <= 20)
  const long = trainBlasts(false, () => 0.5)
  assert.equal(long.length, 1)
  assert.ok(long[0]!.tone === "high" && long[0]!.held >= 1 && long[0]!.held <= 2)
  const alarm = trainBlasts(true)
  // More than three short blasts (RFI's signal rules, art. 7), the tones alternating, over before the next alarm 2 s on.
  assert.ok(alarm.length > 3 && alarm.every((b) => b.held < 0.5))
  assert.ok(alarm.every((b, i) => b.tone === (i % 2 === 0 ? "high" : "low")))
  assert.ok(alarm.reduce((sum, b) => sum + b.held + 0.1, 0) < 2)
})
