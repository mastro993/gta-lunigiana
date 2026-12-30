import assert from "node:assert/strict"
import { test } from "node:test"

import { impulseResponse } from "../buffers.ts"
import { rmsDb, REVERBS, SILENCE_DB } from "../mixer.ts"

test("the level reads a full-scale sine at −3 dBFS and silence at the floor", () => {
  const sine = Float32Array.from({ length: 4800 }, (_, i) => Math.sin((2 * Math.PI * i) / 48))
  assert.ok(Math.abs(rmsDb(sine) + 3.0103) < 0.01)
  assert.equal(rmsDb(new Float32Array(2048)), SILENCE_DB)
})

test("a tunnel bore's reverb rings longer than a street's: each impulse response decays 60 dB in about its RT60", () => {
  // A context that only makes buffers: the impulse responses are plain samples.
  const ctx = {
    sampleRate: 8000,
    createBuffer: (channels: number, length: number) => {
      const data = Array.from({ length: channels }, () => new Float32Array(length))
      return { numberOfChannels: channels, getChannelData: (c: number) => data[c]! }
    },
  } as unknown as BaseAudioContext
  /** The RT60 of a reverb's impulse response, s: its Schroeder decay from −5 to −25 dB, times three. */
  const rt60 = ({ seconds, rt60, preDelay }: (typeof REVERBS)[keyof typeof REVERBS]): number => {
    const ir = impulseResponse(ctx, seconds, rt60, preDelay),
      n = ir.getChannelData(0).length,
      tail = new Float64Array(n + 1)
    for (let i = n - 1; i >= 0; i--)
      tail[i] = tail[i + 1]! + ir.getChannelData(0)[i]! ** 2 + ir.getChannelData(1)[i]! ** 2
    const at = (db: number) => tail.findIndex((e) => 10 * Math.log10(e / tail[0]!) < db)
    return (3 * (at(-25) - at(-5))) / ctx.sampleRate
  }
  const street = rt60(REVERBS.street),
    bore = rt60(REVERBS.bore)
  assert.ok(Math.abs(street - REVERBS.street.rt60) < 0.15 * REVERBS.street.rt60, `street ${street}`)
  assert.ok(Math.abs(bore - REVERBS.bore.rt60) < 0.15 * REVERBS.bore.rt60, `bore ${bore}`)
  assert.ok(bore > 2 * street, `${bore} s against ${street} s`)
})
