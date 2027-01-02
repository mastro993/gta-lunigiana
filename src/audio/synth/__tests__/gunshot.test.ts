import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { test } from "node:test"

import { GUN_TAKES } from "../../samples/takes.ts"
import { seeded } from "../../speech/testing.ts"
import { gunshot, makeGunshots, TAKES, takeGains } from "../gunshot.ts"
import { stubs } from "./stand-in.ts"

test("each gun ships its takes as mono 48 kHz Opus in Ogg", () => {
  for (const [gun, urls] of Object.entries(GUN_TAKES)) {
    assert.equal(urls.length, TAKES, gun)
    for (const url of urls) {
      const file = readFileSync(new URL(url)),
        head = file.indexOf("OpusHead")
      assert.equal(file.toString("latin1", 0, 4), "OggS", url)
      assert.ok(head > 0, url)
      assert.equal(file[head + 9], 1, `${url}: channels`)
      assert.equal(file.readUInt32LE(head + 12), 48000, `${url}: rate`)
    }
  }
})

test("a gun's takes are matched by their first 100 ms, the loudest peaking at the nominal 0.5", () => {
  const rate = 1000
  // A square wave of `level` with one sample at `peak`.
  const take = (level: number, peak: number) =>
    Float32Array.from({ length: 300 }, (_, i) => (i === 200 ? peak : i % 2 ? level : -level))
  const takes = [take(0.2, 0.8), take(0.4, 0.8), take(0.3, 0.9)]
  const gains = takeGains(takes, rate)
  const rms = gains.map((gain, i) => gain * Math.abs(takes[i]![0]!))
  assert.ok(
    rms.every((v) => Math.abs(v - rms[0]!) < 1e-6),
    `${rms}`,
  )
  assert.ok(
    Math.abs(
      Math.max(
        ...gains.map((gain, i) => gain * takes[i]!.reduce((a, b) => Math.max(a, Math.abs(b)), 0)),
      ) - 0.5,
    ) < 1e-6,
  )
})

test("the same draws pick the same shots; pitch and level stay close to the take's", () => {
  const draw = () => {
    const pick = makeGunshots(),
      random = seeded(3)
    return Array.from({ length: 50 }, () => pick("motosega42", random))
  }
  const shots = draw()
  assert.deepEqual(draw(), shots)
  assert.ok(shots.every((s) => Math.abs(s.pitch - 1) <= 0.03 && Math.abs(s.db) <= 1.5))
  assert.equal(new Set(shots.map((s) => s.take)).size, TAKES)
})

test("a shot before the takes have loaded is silent; after, it plays its take at its pitch", async (t) => {
  const { io, sources } = stubs()
  t.mock.method(globalThis, "fetch", (url: string) => Promise.resolve(new Response(url)))
  const ctx = Object.assign(io.ctx, {
    decodeAudioData: () => {
      const data = new Float32Array(9600).fill(0.5)
      return Promise.resolve({ duration: 0.2, getChannelData: () => data })
    },
  }) as unknown as BaseAudioContext
  const shot = gunshot({ basco92: ["a", "b", "c", "d"] }),
    sound = { kind: "gunshot", gun: "basco92", take: 2, pitch: 1.02, db: 0 } as const
  assert.equal(shot.play(io, sound, 5), 5)
  const made = sources.length
  await shot.prepare!(ctx, io.kit)
  assert.equal(shot.play(io, sound, 5), 5 + 0.2 / 1.02)
  assert.equal(sources.length, made + 1)
  // A gun with no files (the production build) stays silent.
  assert.equal(shot.play(io, { ...sound, gun: "schietti12" }, 5), 5)
})
