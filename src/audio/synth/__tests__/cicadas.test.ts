import assert from "node:assert/strict"
import { test } from "node:test"

import { allOf } from "../../buffers.ts"
import { AMP, cicadasQuiet, songSteps } from "../cicadas.ts"
import { fft, seeded } from "../crash/dsp.ts"
import { chorusAt } from "../nature.ts"

/** Renders at 24 kHz, as fast as the voice's 48 kHz songs are to measure and as faithful under 12 kHz. */
const RATE = 24000
/** Eight songs, as a chorus's eight singers render them. */
const SONGS = Array.from({ length: 8 }, (_, i) => allOf(songSteps(RATE, seeded(i + 1))))

/** The frequency, Hz, where `samples`' power spectrum (Hann-windowed frames of 1,024, averaged) peaks. */
const peakHz = (samples: Float32Array): number => {
  const n = 1024,
    power = new Float64Array(n / 2)
  for (let start = 0; start + n <= samples.length; start += n / 2) {
    const re = Float64Array.from(
        { length: n },
        (_, i) => samples[start + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)),
      ),
      im = new Float64Array(n)
    fft(re, im)
    for (let k = 0; k < n / 2; k++) power[k]! += re[k]! ** 2 + im[k]! ** 2
  }
  let best = 1
  for (let k = 1; k < n / 2; k++) if (power[k]! > power[best]!) best = k
  return (best * RATE) / n
}

/** Echemes a second in `samples`: rises of its 10 ms envelope past a quarter of its loudest after falling under a twentieth. */
const echemesPerSecond = (samples: Float32Array): number => {
  const w = RATE / 100,
    envelope = Array.from({ length: Math.floor(samples.length / w) }, (_, j) => {
      let sum = 0
      for (let i = j * w; i < (j + 1) * w; i++) sum += samples[i]! ** 2
      return Math.sqrt(sum / w)
    })
  const most = Math.max(...envelope)
  let count = 0,
    quiet = true
  for (const e of envelope) {
    if (quiet && e > most / 4) [count, quiet] = [count + 1, false]
    else if (e < most / 20) quiet = true
  }
  return count / (samples.length / RATE)
}

test("a cicada's song rendered alone peaks at 4.3–5.3 kHz, with 3.4–6 echemes a second", () => {
  for (const song of SONGS) {
    const hz = peakHz(song),
      rate = echemesPerSecond(song)
    assert.ok(hz >= 4300 && hz <= 5300, `peak ${hz} Hz`)
    assert.ok(rate >= 3.4 && rate <= 6, `${rate} echemes a second`)
  }
})

test("a song loops without a seam: silent at both ends, its loudest sample at 1", () => {
  for (const song of SONGS) {
    assert.ok(Math.abs(song[0]!) < 1e-3 && Math.abs(song.at(-1)!) < 1e-3)
    assert.equal(Math.max(...song.map(Math.abs)), 1)
  }
})

/**
 * The full chorus's peak in a channel when `SONGS` play together from the starts `offsets` (shares of a loop): as the voice sums
 * them, each panned near the centre, where a channel takes √½ of it (the audition page measured 0.37 at `AMP` 0.3, where this
 * gives 0.29–0.45).
 */
const chorusPeak = (offsets: ReadonlyArray<number>): number => {
  const length = SONGS[0]!.length
  let peak = 0
  for (let i = 0; i < length; i++) {
    let sum = 0
    SONGS.forEach((song, s) => {
      sum += song[(i + Math.floor(offsets[s]! * length)) % length]!
    })
    peak = Math.max(peak, Math.abs(sum * AMP * chorusAt(1) * Math.SQRT1_2))
  }
  return peak
}

test("the full chorus peaks near the nominal 0.5, 0.4–0.7, from wherever its singers start", () => {
  const random = seeded(11)
  for (let k = 0; k < 4; k++) {
    const peak = chorusPeak(SONGS.map(() => random()))
    assert.ok(peak > 0.4 && peak < 0.7, `peak ${peak}`)
  }
})

test("the cicadas' masking law follows the voice: 0 dB under in the full chorus, quieter as fewer sing", () => {
  assert.equal(cicadasQuiet(1), 0)
  assert.ok(cicadasQuiet(0.5) > 0 && cicadasQuiet(0.1) > cicadasQuiet(0.5))
  assert.ok(cicadasQuiet(0.01) < 14, `${cicadasQuiet(0.01)}`)
})
