import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { type TestContext, test } from "node:test"

import { type Gun, GUN_KEYS } from "../../../sim/guns.ts"
import { dbToGain } from "../../acoustics.ts"
import { GUN_TAKES } from "../../samples/takes.ts"
import { seeded } from "../../speech/testing.ts"
import { type GunTakes, gunshot, makeGunshots, TAKES, takeGains } from "../gunshot.ts"
import { stubs } from "./stand-in.ts"

test("each gun ships its takes as mono 48 kHz Opus in Ogg", () => {
  for (const [gun, urls] of Object.entries(GUN_TAKES)) {
    assert.equal(urls.length, TAKES[gun as Gun], gun)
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
  assert.ok(
    shots.every((s) => Math.abs(s.pitch - 1) <= 0.03 && Math.abs(s.db) <= 1.5 && s.tilt === 0),
  )
  assert.equal(new Set(shots.map((s) => s.take)).size, TAKES.motosega42)
})

test("a gun with one take plays it every round, no two rounds running alike, each inside its limits", () => {
  const pick = makeGunshots(),
    random = seeded(7),
    shots = Array.from({ length: 2000 }, () => pick("kalinka47", random))
  assert.ok(shots.every((s) => s.take === 0))
  for (const [what, off, most] of [
    ["pitch", (s: (typeof shots)[number]) => s.pitch - 1, 0.01],
    ["level", (s: (typeof shots)[number]) => s.db, 0.7],
    ["tilt", (s: (typeof shots)[number]) => s.tilt, 1.5],
  ] as const) {
    const values = shots.map(off)
    assert.ok(Math.max(...values.map(Math.abs)) <= most, `${what} past ${most}`)
    assert.ok(Math.max(...values) > 0.9 * most && Math.min(...values) < -0.9 * most, what)
    assert.ok(
      values.every((value, i) => i === 0 || value !== values[i - 1]),
      `${what} twice running`,
    )
  }
})

/** A gunshot synth on the Web Audio stand-in, each url's decoded take its own buffer, as loud as its place in the alphabet. */
const loaded = (t: TestContext, takes: GunTakes) => {
  const stand = stubs(),
    buffers = new Map<string, AudioBuffer>()
  t.mock.method(globalThis, "fetch", (url: string) =>
    Promise.resolve(new Response(url, { status: url.startsWith("gone") ? 503 : 200 })),
  )
  const ctx = Object.assign(stand.io.ctx, {
    decodeAudioData: (bytes: ArrayBuffer) => {
      const url = new TextDecoder().decode(bytes),
        data = new Float32Array(9600).fill(0.1 + (url.codePointAt(0)! - 97) / 10)
      const buffer = { duration: 0.2, getChannelData: () => data } as unknown as AudioBuffer
      buffers.set(url, buffer)
      return Promise.resolve(buffer)
    },
  })
  return { ...stand, ctx, buffers, shot: gunshot(takes) }
}

test("a shot before the takes have loaded is silent; after, it plays its take, at its pitch and level, when asked", async (t) => {
  const urls = ["a", "b", "c", "d"]
  const { io, ctx, sources, nodes, fed, buffers, shot } = loaded(t, { basco92: urls }),
    sound = { kind: "gunshot", gun: "basco92", take: 2, pitch: 1.02, db: -1.2, tilt: 0 } as const,
    before = sources.length
  assert.equal(shot.play(io, sound, 5), 5)
  assert.equal(sources.length, before)
  await shot.prepare!(ctx, io.kit)
  assert.equal(shot.play(io, sound, 5), 5 + 0.2 / 1.02)
  const source = sources.at(-1)!
  assert.equal(source.options["buffer"], buffers.get("c"))
  assert.equal(source.playbackRate.value, 1.02)
  assert.deepEqual(source.starts, [[5, 0]])
  const [level] = fed(source)
  assert.ok(level !== undefined && nodes.includes(level))
  const gains = takeGains(
    urls.map((url) => buffers.get(url)!.getChannelData(0)),
    ctx.sampleRate,
  )
  assert.ok(Math.abs(level.gain.value - gains[2]! * dbToGain(-1.2)) < 1e-9, `${level.gain.value}`)
})

// Regression: one file that failed to load muted every gun.
test("a gun whose files fail to load is silent, and the others still sound; a gun with none is silent", async (t) => {
  const errors = t.mock.method(console, "error", () => {})
  const { io, ctx, shot } = loaded(t, { basco92: ["a"], motosega42: ["gone"] })
  await shot.prepare!(ctx, io.kit)
  const of = (gun: "basco92" | "schietti12" | "motosega42") =>
    shot.play(io, { kind: "gunshot", gun, take: 0, pitch: 1, db: 0, tilt: 0 }, 5)
  assert.ok(of("basco92") > 5)
  assert.equal(of("motosega42"), 5)
  assert.equal(of("schietti12"), 5)
  assert.equal(errors.mock.callCount(), 1)
})

test("every gun of the game has its takes, which the game loads", () => {
  assert.deepEqual(Object.keys(GUN_TAKES).toSorted(), [...GUN_KEYS].toSorted())
})

test("a round's tilt is a high shelf round 1.5 kHz before its level; a flat one has none", async (t) => {
  const { io, ctx, sources, fed, shot } = loaded(t, { kalinka47: ["a"] })
  await shot.prepare!(ctx, io.kit)
  const round = { kind: "gunshot", gun: "kalinka47", take: 0, pitch: 1, db: 0 } as const
  shot.play(io, { ...round, tilt: -1.2 }, 5)
  const [shelf] = fed(sources.at(-1)!) as unknown as ReadonlyArray<{
    readonly options: Record<string, unknown>
  }>
  assert.deepEqual(shelf!.options, { type: "highshelf", frequency: 1500, gain: -1.2 })
  shot.play(io, { ...round, tilt: 0 }, 5)
  const [level] = fed(sources.at(-1)!) as unknown as ReadonlyArray<{
    readonly options: Record<string, unknown>
  }>
  assert.equal(level!.options["type"], undefined)
})
