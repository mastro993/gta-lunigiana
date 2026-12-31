import assert from "node:assert/strict"
import { test } from "node:test"

import { noiseSamples } from "../../buffers.ts"
import type { Continuous, Surface } from "../../types.ts"
import { fft, seeded } from "../crash/dsp.ts"
import { HISS, tyres, tyreTargets } from "../tyres.ts"
import { aWeight } from "./a-weighting.ts"
import { stubs } from "./stand-in.ts"

type TyreSound = Extract<Continuous, { readonly kind: "tyres" }>

/** Tyres rolling at `speed` m/s, `skid` 0…1 past their grip and sliding at `slip` m/s, on ground as wet and as snowy as given. */
const tyre = (
  speed: number,
  skid: number,
  slip: number,
  surface: Surface,
  heavy = false,
  { wet = 0, snow = 0 } = {},
) => tyreTargets(sound(speed, skid, slip, surface, heavy, { wet, snow }))
const sound = (
  speed: number,
  skid: number,
  slip: number,
  surface: Surface,
  heavy = false,
  { wet = 0, snow = 0 } = {},
): TyreSound => ({ kind: "tyres", speed, skid, slip, surface, wet, snow, heavy })

/** 50 km/h, m/s. */
const KMH_50 = 50 / 3.6

/** The renders' sample rate, Hz, and the spectrum's frame, samples. */
const RATE = 48000,
  FRAME = 2048

/** The power spectrum of the kit's `colour` noise loop (4 s, Hann frames averaged), per bin of `FRAME`. */
const spectrumOf = (colour: "white" | "pink"): Float64Array => {
  const samples = noiseSamples(colour, RATE * 4, RATE, seeded(1)),
    power = new Float64Array(FRAME / 2),
    re = new Float64Array(FRAME),
    im = new Float64Array(FRAME)
  let frames = 0
  for (let start = 0; start + FRAME <= samples.length; start += FRAME, frames++) {
    for (let i = 0; i < FRAME; i++) {
      re[i] = samples[start + i]! * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FRAME))
      im[i] = 0
    }
    fft(re, im)
    for (let k = 0; k < FRAME / 2; k++) power[k]! += re[k]! ** 2 + im[k]! ** 2
  }
  return power.map((p) => p / frames)
}
const PINK = spectrumOf("pink"),
  WHITE = spectrumOf("white")

/** A Web Audio biquad's power gain at `hz` (the spec's cookbook filters, their Q in dB, 1 by default as the voice leaves it). */
const biquad = (type: "lowpass" | "highpass", f0: number, hz: number, q = 1): number => {
  const w0 = (2 * Math.PI * f0) / RATE,
    alpha = Math.sin(w0) / (2 * 10 ** (q / 20)),
    cos = Math.cos(w0)
  const [b0, b1] = type === "lowpass" ? [(1 - cos) / 2, 1 - cos] : [(1 + cos) / 2, -(1 + cos)]
  const [a0, a1, a2] = [1 + alpha, -2 * cos, 1 - alpha]
  const w = (2 * Math.PI * hz) / RATE
  // b2 = b0: H(e^jw) = (b0 + b1·e^-jw + b0·e^-2jw) / (a0 + a1·e^-jw + a2·e^-2jw).
  const num = [
      b0 + b1 * Math.cos(w) + b0 * Math.cos(2 * w),
      -b1 * Math.sin(w) - b0 * Math.sin(2 * w),
    ],
    den = [a0 + a1 * Math.cos(w) + a2 * Math.cos(2 * w), -a1 * Math.sin(w) - a2 * Math.sin(2 * w)]
  return (num[0]! ** 2 + num[1]! ** 2) / (den[0]! ** 2 + den[1]! ** 2)
}

/**
 * The A-weighted power of the voice's rolling and hiss layers at targets `t` (the voice's own graph: the kit's pink through the
 * roll's lowpass, its white through the hiss's band), between `lo` and `hi` Hz. The two loops are independent noises, so their
 * powers add.
 */
const powerA = (t: ReturnType<typeof tyreTargets>, lo = 0, hi = RATE / 2) => {
  let roll = 0,
    hiss = 0
  for (let k = 1; k < FRAME / 2; k++) {
    const hz = (k * RATE) / FRAME
    if (hz < lo || hz >= hi) continue
    roll += PINK[k]! * biquad("lowpass", t.rollHz, hz) * aWeight(hz)
    hiss +=
      WHITE[k]! * biquad("highpass", HISS.from, hz) * biquad("lowpass", HISS.to, hz) * aWeight(hz)
  }
  return { roll: t.roll ** 2 * roll, hiss: t.hiss ** 2 * hiss }
}
/** How many dB(A) louder tyres on wet ground are than the same `dry`. */
const wetGain = (wet: ReturnType<typeof tyreTargets>, dry: ReturnType<typeof tyreTargets>) => {
  const w = powerA(wet),
    d = powerA(dry)
  return 10 * Math.log10((w.roll + w.hiss) / (d.roll + d.hiss))
}

test("rolling noise rises 30 dB per decade of speed and stops at a standstill", () => {
  assert.ok(
    Math.abs(20 * Math.log10(tyre(30, 0, 0, "asphalt").roll / tyre(3, 0, 0, "asphalt").roll) - 30) <
      1e-9,
  )
  assert.equal(tyre(0, 0, 0, "asphalt").roll, 0)
  assert.equal(tyre(0, 0, 0, "asphalt", false, { wet: 1 }).hiss, 0)
})

test("a skid squeals on hard ground and sprays gravel on loose ground", () => {
  for (const surface of ["asphalt", "stone"] as const)
    assert.ok(tyre(15, 0.8, 6, surface).squeal > tyre(15, 0, 0, surface).squeal, surface)
  for (const surface of ["gravel", "dirt", "grass", "leaves", "sand"] as const) {
    assert.equal(tyre(15, 0.8, 6, surface).squeal, 0, surface)
    assert.ok(tyre(15, 0.8, 6, surface).crunch > tyre(15, 0, 0, surface).crunch, surface)
  }
})

test("sand hisses low and soft: a quieter, darker roll than a dirt track's, and its spray a denser, lower stream than gravel's crunch", () => {
  const sand = tyre(15, 0.8, 6, "sand"),
    dirt = tyre(15, 0.8, 6, "dirt"),
    gravel = tyre(15, 0.8, 6, "gravel")
  assert.ok(sand.roll < dirt.roll && sand.rollHz < dirt.rollHz, "muffled rolling")
  assert.ok(
    sand.grainHz < gravel.grainHz / 1.5 && sand.grainTop < gravel.grainTop,
    `spray at ${sand.grainHz} Hz, cut over ${sand.grainTop} Hz`,
  )
  assert.ok(sand.grains > 1.5 * gravel.grains, "grains so dense they fuse into a hiss")
  assert.equal(dirt.grainHz, gravel.grainHz, "the other loose grounds keep gravel's crunch")
})

// Regression: the squeal came from sideways speed over ground speed, faded in from 8 km/h, so wheelspin and lock-ups were silent.
test("a standing burnout squeals with no rolling noise, and sprays gravel; a locked wheel squeals in a straight line", () => {
  const burnout = tyre(0, 1, 8, "asphalt")
  assert.ok(
    burnout.squeal > 0.5 * tyre(40, 1, 12, "asphalt").squeal && burnout.roll === 0,
    `${burnout.squeal}`,
  )
  assert.ok(tyre(0, 1, 8, "gravel").crunch > 0.5 * tyre(15, 1, 8, "gravel").crunch)
  assert.ok(tyre(15, 1, 15, "asphalt").squeal > tyre(15, 0, 0, "asphalt").squeal)
})

test("a tyre barely past its grip, or creeping, hardly squeals", () => {
  assert.ok(tyre(15, 0.1, 6, "asphalt").squeal < 0.15 * tyre(15, 1, 6, "asphalt").squeal)
  assert.equal(tyre(15, 1, 0.3, "asphalt").squeal, 0)
})

test("setts rumble at one per 14 cm, only on stone", () => {
  assert.ok(Math.abs(tyre(14, 0, 0, "stone").settHz - 100) < 1e-9)
  assert.ok(tyre(14, 0, 0, "stone").setts > 0)
  assert.equal(tyre(14, 0, 0, "asphalt").setts, 0)
})

test("the calibration case, the Giulia at top speed sliding fully at 12 m/s, squeals at full level", () => {
  const full = tyre(40, 1, 12, "asphalt")
  assert.equal(full.squeal, tyre(40, 1, 20, "asphalt").squeal)
  assert.ok(tyre(40, 0.5, 12, "asphalt").squeal < full.squeal)
})

test("heavy tyres are 6 dB louder and darker", () => {
  const light = tyre(15, 0.8, 6, "asphalt"),
    heavy = tyre(15, 0.8, 6, "asphalt", true)
  assert.ok(
    Math.abs(heavy.roll / light.roll - 2) < 1e-9 &&
      Math.abs(heavy.squeal / light.squeal - 2) < 1e-9,
  )
  assert.ok(heavy.rollHz < light.rollHz && heavy.pitch < light.pitch)
})

test("on a dry road the tyres are as they were before the weather reached them, and do not hiss", () => {
  // The law's targets before #341, on dry ground with no snow.
  const before = [
    [
      [13.9, 0, 0, "asphalt", false],
      { roll: 0.11181514206369457, rollHz: 1501, settHz: 99.28571428571428, setts: 0, squeal: 0 },
      { pitch: 0.97, crunch: 0, grainHz: 1800, grainTop: 24000, grains: 1.5008 },
    ],
    [
      [40, 1, 12, "asphalt", false],
      {
        roll: 0.5458438311885984,
        rollHz: 3000,
        settHz: 285.71428571428567,
        setts: 0,
        squeal: 3.375,
      },
      { pitch: 1.12, crunch: 0, grainHz: 1800, grainTop: 24000, grains: 2.5 },
    ],
    [
      [10, 0, 0, "stone", false],
      { roll: 0.08187657467828977, rollHz: 1150, settHz: 71.42857142857142 },
      { setts: 0.06550125974263181, squeal: 0, pitch: 0.97, crunch: 0.00388125 },
      { grainHz: 1800, grainTop: 24000, grains: 1.22 },
    ],
    [
      [15, 0.5, 3, "gravel", true],
      { roll: 0.20055582984869172, rollHz: 768, settHz: 107.14285714285714, setts: 0, squeal: 0 },
      { pitch: 0.836, crunch: 0.6325, grainHz: 1800, grainTop: 24000, grains: 1.83 },
    ],
    [
      [40, 1, 12, "sand", false],
      { roll: 0.2729219155942992, rollHz: 1050, settHz: 285.71428571428567, setts: 0, squeal: 0 },
      { pitch: 1.12, crunch: 0.382375, grainHz: 900, grainTop: 1600, grains: 7.5 },
    ],
    [
      [20, 0.6, 6, "grass", true],
      { roll: 0.15438794980092121, rollHz: 492, settHz: 142.85714285714283, setts: 0, squeal: 0 },
      { pitch: 0.8480000000000001, crunch: 0.108675, grainHz: 1800 },
      { grainTop: 24000, grains: 2.2399999999999998 },
    ],
  ] as const
  for (const [[speed, skid, slip, surface, heavy], ...parts] of before)
    assert.deepEqual(tyre(speed, skid, slip, surface, heavy), {
      ...Object.assign({}, ...parts),
      hiss: 0,
    })
})

test("a Panda at 50 km/h on fully wet asphalt measures 3–5 dB(A) over dry, most of the gain over 2 kHz; a damp road adds under 1 dB", () => {
  const dry = tyre(KMH_50, 0, 0, "asphalt"),
    wet = tyre(KMH_50, 0, 0, "asphalt", false, { wet: 1 }),
    damp = tyre(KMH_50, 0, 0, "asphalt", false, { wet: 0.2 })
  const gain = wetGain(wet, dry)
  assert.ok(gain >= 3 && gain <= 5, `wet ${gain.toFixed(2)} dB(A)`)
  assert.ok(wetGain(damp, dry) < 1, `damp ${wetGain(damp, dry).toFixed(2)} dB(A)`)
  const added = powerA(wet).hiss
  assert.ok(powerA(wet, 2000).hiss > 0.5 * added, "the gain over 2 kHz")
  // Setts hold a film of water too; loose ground soaks it up.
  assert.ok(tyre(KMH_50, 0, 0, "stone", false, { wet: 1 }).hiss > 0)
  for (const surface of ["gravel", "dirt", "grass", "leaves", "sand"] as const)
    assert.equal(tyre(KMH_50, 0, 0, surface, false, { wet: 1 }).hiss, 0, surface)
})

test("a car's wet road adds the most at low speed, up to about 4 dB(A) where the model holds (30–110 km/h)", () => {
  const at = (kmh: number) =>
    wetGain(tyre(kmh / 3.6, 0, 0, "asphalt", false, { wet: 1 }), tyre(kmh / 3.6, 0, 0, "asphalt"))
  assert.ok(at(30) > at(50) && at(50) > at(110), `${at(30)} ${at(50)} ${at(110)}`)
  assert.ok(at(30) < 5 && at(110) > 1, `${at(30)} dB(A) at 30 km/h, ${at(110)} at 110`)
})

// Freitas et al. 2009 (Road Mater. Pavement Des. 10:587, Table 4): on dense asphalt wetted by a tanker, controlled pass-bys at
// 7.5 m, a two-axle and a multi-axle truck gained 0.5 and 1.0 dB(A) at 70 km/h, 4.9 and 2.2 at 85, where cars gained 7.6 at 80
// and 7.3 at 110: from 7 to 67 % of the cars' gain, whole vehicles with their engines.
test("a truck's tyres gain less on a wet road than a car's, from a quarter to two thirds of it at 30–110 km/h", () => {
  const gain = (kmh: number, heavy: boolean) =>
    wetGain(
      tyre(kmh / 3.6, 0, 0, "asphalt", heavy, { wet: 1 }),
      tyre(kmh / 3.6, 0, 0, "asphalt", heavy),
    )
  for (const kmh of [30, 50, 70, 85, 110]) {
    const share = gain(kmh, true) / gain(kmh, false)
    assert.ok(share > 0.25 && share < 0.67, `${kmh} km/h: ${share.toFixed(2)} of a car's`)
  }
})

test("on snow the roll is duller than on dry asphalt and crunches, more as it speeds up, and a slide does not squeal", () => {
  const asphalt = tyre(KMH_50, 0, 0, "asphalt"),
    snowy = tyre(KMH_50, 0, 0, "asphalt", false, { snow: 1 })
  assert.ok(snowy.roll < asphalt.roll && snowy.rollHz < asphalt.rollHz, "a dull roll")
  assert.ok(snowy.crunch > 0 && asphalt.crunch === 0, `crunch ${snowy.crunch}`)
  assert.ok(snowy.grainTop <= 4000, "a soft crunch, no gravel's top")
  assert.equal(snowy.setts + tyre(KMH_50, 0, 0, "stone", false, { snow: 1 }).setts, 0)
  for (const surface of ["asphalt", "stone"] as const)
    assert.equal(tyre(15, 1, 8, surface, false, { snow: 1 }).squeal, 0, surface)
  // The snow it throws up grows faster than the roll, so a fast car nears dry asphalt as measured (Danilevičius et al. 2023).
  const spray = (kmh: number) => {
    const t = tyre(kmh / 3.6, 0, 0, "asphalt", false, { snow: 1 })
    return t.crunch / t.roll
  }
  assert.ok(spray(90) > spray(70) && spray(70) > spray(50), "the spray outgrows the roll")
  // A thin cover lies between the two.
  const half = tyre(KMH_50, 0, 0, "asphalt", false, { snow: 0.5 })
  assert.ok(half.roll < asphalt.roll && half.roll > snowy.roll)
  assert.ok(half.crunch > 0 && half.crunch < snowy.crunch)
})

test("driving from a dry road onto a wet and a snowy one glides every param, with no jump after the first frame", () => {
  const { io, nodes, fed } = stubs()
  const voice = tyres(io)
  const route = (t: number): TyreSound =>
    sound(KMH_50, 0, 0, "asphalt", false, { wet: t < 1 ? 0 : 1, snow: t < 2 ? 0 : 1 })
  for (let t = 0; t < 3; t += 1 / 60) voice.update(route(t), t)
  // The hiss: the gain after the band over 2 kHz. Dry, it is held at 0 (it adds exact zeros), then glides up.
  const band = nodes.find(
    (n) => n.options.type === "highpass" && n.options.frequency === HISS.from,
  )!
  const hiss = fed(fed(band)[0])[0]!.gain.calls
  assert.ok(
    hiss.filter(([, , at]) => Number(at) < 1).every(([, value]) => value === 0),
    "silent while dry",
  )
  assert.ok(
    hiss.some(([, value]) => Number(value) > 0),
    "hisses once wet",
  )
  for (const node of nodes)
    for (const param of [node.gain, node.frequency, node.playbackRate, node.offset])
      for (const [method, , at] of param.calls)
        assert.ok(method !== "setValueAtTime" || at === 0, `${method} at ${String(at)}`)
})
