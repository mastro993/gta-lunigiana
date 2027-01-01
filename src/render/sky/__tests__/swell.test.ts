import assert from "node:assert/strict"
import { test } from "node:test"

import { applySwell, rollSwell, stillSwell, type Swell } from "../swell.ts"
import { SKY_UNIFORMS } from "../uniforms.ts"
import { swellAt } from "./swell-glsl.ts"

/** Off Marinella, some 16 km from the map's origin: where the player stands. */
const FOCUS = { x: -9330, y: -12925 }
/** A breeze and a gale, m/s. */
const BREEZE = 1.5,
  GALE = 12
/** A wind of `speed` m/s blowing toward `angle`, rad counter-clockwise from east. */
const windOf = (speed: number, angle: number) => ({
  x: speed * Math.cos(angle),
  y: speed * Math.sin(angle),
})
/** The swell a steady wind has raised, its uniforms written. */
const raised = (speed: number, angle: number): Swell => {
  const swell = stillSwell()
  rollSwell(swell, windOf(speed, angle), FOCUS, 0, "lands")
  applySwell(swell)
  return swell
}

/** A square of sea `SIDE` m a side round the player, sampled every `STEP` m along the wind (columns) and across it (rows). */
const SIDE = 60,
  STEP = 0.2,
  N = SIDE / STEP
const sea = (speed: number, angle: number): ReadonlyArray<ReadonlyArray<number>> => {
  raised(speed, angle)
  const c = Math.cos(angle),
    s = Math.sin(angle)
  return Array.from({ length: N }, (_, j) =>
    Array.from({ length: N }, (_, i) => {
      const along = (i - N / 2) * STEP,
        across = (j - N / 2) * STEP
      return swellAt(FOCUS.x + along * c - across * s, FOCUS.y + along * s + across * c)
    }),
  )
}
/** How long (across the wind) and how wide at most (along it), m, and how far off square to the wind, degrees, each crest wholly within `field` is, down to 1 m². */
const crests = (
  field: ReadonlyArray<ReadonlyArray<number>>,
): Array<{ readonly long: number; readonly wide: number; readonly off: number }> => {
  const seen = new Set<number>(),
    found: Array<{ long: number; wide: number; off: number }> = []
  for (let k = 0; k < N * N; k++) {
    if (seen.has(k) || field[Math.floor(k / N)]![k % N]! <= 1) continue
    const rows = new Map<number, { cells: number; sum: number }>(),
      stack = [k]
    let whole = true,
      area = 0
    seen.add(k)
    for (let at = stack.pop(); at !== undefined; at = stack.pop()) {
      const i = at % N,
        j = Math.floor(at / N)
      area += STEP * STEP
      const row = rows.get(j) ?? { cells: 0, sum: 0 }
      rows.set(j, { cells: row.cells + 1, sum: row.sum + i })
      if (i === 0 || j === 0 || i === N - 1 || j === N - 1) whole = false
      for (let b = Math.max(0, j - 1); b <= Math.min(N - 1, j + 1); b++)
        for (let a = Math.max(0, i - 1); a <= Math.min(N - 1, i + 1); a++)
          if (!seen.has(b * N + a) && field[b]![a]! > 1) {
            seen.add(b * N + a)
            stack.push(b * N + a)
          }
    }
    if (!whole || area < 1) continue
    const middle = (j: number) => rows.get(j)!.sum / rows.get(j)!.cells,
      first = Math.min(...rows.keys()),
      last = Math.max(...rows.keys())
    found.push({
      long: rows.size * STEP,
      wide: STEP * Math.max(...[...rows.values()].map(({ cells }) => cells)),
      off: (Math.atan((middle(last) - middle(first)) / (last - first)) * 180) / Math.PI,
    })
  }
  return found
}
/** The share of the sea in a band, and how far apart the lightest and the darkest stand, in the sea's own brightness. */
const bands = (field: ReadonlyArray<ReadonlyArray<number>>) => {
  let banded = 0,
    light = 1,
    dark = 1
  for (const row of field)
    for (const k of row) {
      if (k !== 1) banded++
      light = Math.max(light, k)
      dark = Math.min(dark, k)
    }
  return { share: banded / (N * N), apart: light - dark }
}

test("the crests run across the wind, each at least 12 times as long as it is wide and up to 20° off square to it, in a breeze and in a gale, whose bands cover more of the sea and stand further apart in brightness", () => {
  const breeze = sea(BREEZE, 0.4),
    gale = sea(GALE, 3.9)
  for (const [name, field] of Object.entries({ breeze, gale })) {
    const found = crests(field)
    assert.ok(found.length >= 5, `${name}: ${found.length} whole crests`)
    for (const { long, wide } of found)
      assert.ok(
        long >= 12 * wide,
        `${name}: a crest ${long.toFixed(1)} m across the wind, ${wide.toFixed(1)} m along it`,
      )
    const off = found.map((crest) => crest.off)
    assert.ok(
      Math.max(...off.map(Math.abs)) <= 20 && Math.max(...off) - Math.min(...off) > 4,
      `${name}: headings ${off.map((d) => d.toFixed(0)).join(", ")}° off square to the wind`,
    )
  }
  const faint = bands(breeze),
    strong = bands(gale)
  assert.ok(
    faint.share > 0.05 && strong.share > 1.2 * faint.share,
    `bands over ${faint.share.toFixed(3)} of the sea in a breeze, ${strong.share.toFixed(3)} in a gale`,
  )
  assert.ok(
    faint.apart > 0 && strong.apart > 2 * faint.apart,
    `${faint.apart.toFixed(2)} apart in a breeze, ${strong.apart.toFixed(2)} in a gale`,
  )
})

test("as the wind turns, the swell turns after it round the player: the water under them rolls on as in a steady wind, and the crests end up across the new wind", () => {
  const steady = raised(GALE, 0.5),
    turning = raised(GALE, 0.5)
  const under = (swell: Swell) => (applySwell(swell), swellAt(FOCUS.x, FOCUS.y))
  let bands = 0
  for (let k = 0; k < 2400; k++) {
    rollSwell(steady, windOf(GALE, 0.5), FOCUS, 0.1, "rolls")
    rollSwell(turning, windOf(GALE, 0.5 - Math.PI / 7), FOCUS, 0.1, "rolls")
    const step = under(steady)
    if (step !== 1) bands++
    assert.equal(under(turning), step, `after ${(0.1 * k).toFixed(1)} s`)
  }
  assert.ok(bands > 100, `${bands} steps of the sea in a band`)
  assert.ok(Math.abs(turning.angle - (0.5 - Math.PI / 7)) < 1e-9, `rolling toward ${turning.angle}`)
})

test("as a breeze turns about, the old swell dies down and a new one rises on the wind: none rolls over 30° off it for more than 8 s, holding still under reduced motion or not", () => {
  for (const how of ["rolls", "holds"] as const) {
    const swell = raised(GALE, 0.5),
      { strength } = swell
    let off = 0,
      stretch = 0
    for (let t = 0; t < 120; t += 0.1) {
      // As the sim eases its wind: 1200 s of game time, a minute of it each second.
      const angle = 0.5 + Math.PI * (1 - Math.exp(-t / 20))
      const was = swell.strength
      rollSwell(swell, windOf(GALE, angle), FOCUS, 0.1, how)
      assert.ok(
        Math.abs(swell.strength - was) < 0.03,
        `no jump in its strength at ${t.toFixed(1)} s`,
      )
      off = Math.abs(Math.atan2(Math.sin(angle - swell.angle), Math.cos(angle - swell.angle)))
      stretch = off > Math.PI / 6 ? stretch + 0.1 : 0
      assert.ok(
        stretch <= 8.2,
        `${how}: over 30° off for ${stretch.toFixed(1)} s at ${t.toFixed(1)} s`,
      )
    }
    assert.ok(
      off < Math.PI / 6 && Math.abs(swell.strength - strength) < 1e-9,
      `${how}: whole again, ${off} off`,
    )
  }
})

test("the swell is locked to the map: it stays as the player moves over it and as the wind drops", () => {
  const swell = raised(GALE, 1.1),
    at = SKY_UNIFORMS.uSwellAt.value.toArray()
  rollSwell(swell, windOf(GALE, 1.1), { x: 4000, y: 700 }, 0, "rolls")
  rollSwell(swell, { x: 0, y: 0 }, FOCUS, 0, "rolls")
  applySwell(swell)
  assert.deepEqual(SKY_UNIFORMS.uSwellAt.value.toArray(), at)
  assert.ok(Math.abs(swell.angle - 1.1) < 1e-12, `still toward ${swell.angle}`)
})

test("still air raises no band", () => {
  raised(0, 0)
  for (let k = 0; k < 200; k++) assert.equal(swellAt(FOCUS.x + k, FOCUS.y - 0.7 * k), 1)
})

test("the crests roll downwind, and the sea a while later is not the same sea moved on: the waves rise and die in their groups", () => {
  const angle = 3.9,
    swell = raised(GALE, angle),
    points = Array.from({ length: 4000 }, (_, k) => ({ x: FOCUS.x + 0.37 * k, y: FOCUS.y })),
    read = (by: number) =>
      points.map(({ x, y }) => swellAt(x + by * Math.cos(angle), y + by * Math.sin(angle))),
    before = read(0),
    like = (by: number) => read(by).filter((k, i) => k > 1 && before[i]! > 1).length
  rollSwell(swell, windOf(GALE, angle), FOCUS, 0.25, "rolls")
  applySwell(swell)
  const moved = Array.from({ length: 41 }, (_, k) => 0.1 * (k - 20)),
    fits = moved.map(like),
    best = moved[fits.indexOf(Math.max(...fits))]!
  // A quarter of a second on, the crests fit those before best where the wave's speed has carried them.
  assert.ok(best > 0.4 && best < 0.9, `best fit ${best.toFixed(1)} m downwind`)
  for (let k = 0; k < 40; k++) rollSwell(swell, windOf(GALE, angle), FOCUS, 0.25, "rolls")
  applySwell(swell)
  const lit = before.filter((k) => k > 1).length,
    later = Math.max(...moved.map(like))
  assert.ok(later < 0.8 * lit, `${later} of ${lit} crest points fit ten seconds later`)
})
