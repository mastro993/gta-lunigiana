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

test("a round strays no farther than its gun's limits: less for the Basco 12 and the Kalinka 47", () => {
  const narrow = new Set<Gun>(["basco12", "kalinka47"])
  const random = seeded(7),
    pick = makeGunshots()
  for (const gun of GUN_KEYS) {
    const shots = Array.from({ length: 500 }, () => pick(gun, random)),
      [pitch, db] = narrow.has(gun) ? [0.015, 1] : [0.03, 1.5]
    for (const [values, most] of [
      [shots.map((s) => s.pitch - 1), pitch],
      [shots.map((s) => s.db), db],
    ] as const) {
      const far = Math.max(...values.map(Math.abs))
      assert.ok(far <= most && far > 0.9 * most, `${gun}: ${far} of ${most}`)
    }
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
    sound = { kind: "gunshot", gun: "basco92", take: 2, pitch: 1.02, db: -1.2 } as const,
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
    shot.play(io, { kind: "gunshot", gun, take: 0, pitch: 1, db: 0 }, 5)
  assert.ok(of("basco92") > 5)
  assert.equal(of("motosega42"), 5)
  assert.equal(of("schietti12"), 5)
  assert.equal(errors.mock.callCount(), 1)
})

test("every gun of the game has its takes, which the game loads", () => {
  assert.deepEqual(Object.keys(GUN_TAKES).toSorted(), [...GUN_KEYS].toSorted())
})
