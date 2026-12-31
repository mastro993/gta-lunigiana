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

test("a train's brakes squeal on every stop, braking harder than a tenth of the emergency rate below 6 m/s, not coasting", () => {
  const squeal = (speed: number, brake: number) => brakesTargets({ kind: "brakes", speed, brake })
  assert.ok(squeal(2, 0.6) > 0.9)
  assert.equal(squeal(2, 0.05), 0)
  assert.equal(squeal(10, 1), 0)
  assert.equal(squeal(0, 1), 0)
  assert.ok(squeal(4, 0.3) < squeal(2, 0.6))
  assert.ok(brakesQuiet({ kind: "brakes", speed: 2, brake: 0.6 }) < 1)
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

/** The partials of `x` within 12 dB of its strongest, Hz: peaks over 400 Hz standing 10 dB over the median within 300 Hz, 40 Hz apart. */
const strongPartials = (x: Float32Array, rate: number): ReadonlyArray<number> => {
  const power = welch(x),
    bin = rate / 8192,
    half = Math.round(300 / bin),
    db = (p: number) => 10 * Math.log10(p + 1e-30)
  const found: Array<{ hz: number; db: number }> = []
  for (let k = Math.ceil(400 / bin); k < power.length - half; k++) {
    if (!(power[k]! > power[k - 1]! && power[k]! >= power[k + 1]!)) continue
    const around = Array.from(power.subarray(k - half, k + half)).sort((a, b) => a - b)
    if (db(power[k]!) - db(around[half]!) >= 10) found.push({ hz: k * bin, db: db(power[k]!) })
  }
  found.sort((a, b) => b.db - a.db)
  const kept: typeof found = []
  for (const peak of found)
    if (kept.every((other) => Math.abs(other.hz - peak.hz) >= 40)) kept.push(peak)
  return kept.filter((peak) => peak.db >= kept[0]!.db - 12).map((peak) => peak.hz)
}

/** How hard `x`'s level flutters at 20–200 Hz, a squeal's roughness: its envelope (RMS over 1.25 ms) in that band over its mean, the median of 1 s spans. */
const flutter = (x: Float32Array, rate: number): number => {
  const hop = Math.round(rate / 800),
    env = Float64Array.from({ length: Math.floor(x.length / hop) }, (_, j) => {
      let sum = 0
      for (let i = j * hop; i < (j + 1) * hop; i++) sum += x[i]! ** 2
      return Math.sqrt(sum / hop)
    })
  const depths: Array<number> = []
  for (let at = 0; at + 1024 <= env.length; at += 512) {
    const span = env.subarray(at, at + 1024),
      mean = span.reduce((a, b) => a + b) / 1024,
      re = Float64Array.from(span, (v) => v - mean),
      im = new Float64Array(1024)
    fft(re, im)
    let band = 0
    for (let k = Math.ceil((20 * 1024) / 800); k <= (200 * 1024) / 800; k++)
      band += 2 * (re[k]! ** 2 + im[k]! ** 2)
    if (mean > 0) depths.push(Math.sqrt(band) / 1024 / mean)
  }
  return depths.sort((a, b) => a - b)[depths.length >> 1]!
}

/** The voice the squeal replaced, as its graph played it: a wheel's 4.1 kHz tone and its second harmonic 14 dB under, its level swelling ±35 % and its pitch wandering ±15 cents with the gust signal ×6. */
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

test("a train's wheels squeal round a curve as wheels do, never as a whistle: several strong partials, not all harmonics of one, and a rough flutter", () => {
  const rate = SQUEAL_LOOP.rate
  /** Whether `hz` lies within 2 % of a harmonic of `f0`, or `f0` of one of it. */
  const harmonic = (hz: number, f0: number) =>
    [hz / f0, f0 / hz].some((r) => Math.abs(r - Math.round(r)) < 0.02 * r)
  for (const seed of [1, 2, 3, 4]) {
    const wheels = allOf(squealSteps(rate, SQUEAL_LOOP.seconds, seeded(seed))),
      partials = strongPartials(wheels, rate)
    // Recorded squeals hold 3–31 partials within 12 dB on trains (Freesound 700035, 57786, 114290), their levels fluttering 0.11–0.32 at 20–200 Hz.
    assert.ok(partials.length >= 3, `seed ${seed}: ${partials.map(Math.round)}`)
    assert.ok(
      partials.slice(1).some((hz) => !harmonic(hz, partials[0]!)),
      `seed ${seed}: ${partials.map(Math.round)}`,
    )
    assert.ok(flutter(wheels, rate) > 0.1, `seed ${seed}: ${flutter(wheels, rate)}`)
  }
  // The tone it replaced has one partial and no flutter: a whistle.
  const tone = whistle(rate, 8)
  assert.equal(strongPartials(tone, rate).length, 1)
  assert.ok(flutter(tone, rate) < 0.02, `${flutter(tone, rate)}`)
})

test("the wheels' squeal loops at its RMS with no seam", () => {
  const wheels = allOf(squealSteps(SQUEAL_LOOP.rate, SQUEAL_LOOP.seconds, seeded(5)))
  let energy = 0,
    biggest = 0
  for (let i = 0; i < wheels.length; i++) {
    energy += wheels[i]! ** 2
    if (i > 0) biggest = Math.max(biggest, Math.abs(wheels[i]! - wheels[i - 1]!))
  }
  assert.ok(Math.abs(Math.sqrt(energy / wheels.length) - SQUEAL_LOOP.rms) < 1e-3)
  assert.ok(Math.abs(wheels[0]! - wheels.at(-1)!) <= biggest)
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
