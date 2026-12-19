import assert from "node:assert/strict"
import { test } from "node:test"

import { Color, Matrix4, Vector3 } from "three"

import { RIGS } from "../../sim/chassis.ts"
import type { Surface } from "../../sim/map/surface.ts"
import type { GroundWeather } from "../../sim/sky/local.ts"
import { linear } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { markMaterial, TREAD } from "../marks.ts"
import { PALETTE } from "../palette.ts"
import { Smoke } from "../smoke.ts"
import { type Rolling, Trails, type Underfoot } from "../trails.ts"

/** The same draw every time: puffs where they are asked for, the middle of every range. */
const steady = () => 0.5

/** Level ground 300 m a.s.l. that is `weather` and `surface` everywhere, flooded where `flooded` says. */
const ground = (
  weather: GroundWeather,
  surface: Surface = "asphalt",
  flooded = (_x: number, _y: number) => false,
): Underfoot => ({ ground: () => 300, weather: () => weather, surface: () => surface, flooded })

/** A Panda heading east along y = 0 at `speed` m/s, at x = `x`, on ground 300 m a.s.l. */
const panda = (x: number, speed = 15): Rolling => ({
  car: 1,
  model: "panda",
  x,
  y: 0,
  angle: 0,
  level: 300,
  speed,
})

/** `trails` fed one frame every 1/60 s of `car` rolling on from x = 0 to `to` m at its speed, on `under`. */
const roll = (trails: Trails, under: Underfoot, to: number, speed = 15) => {
  const dt = 1 / 60
  let now = 0
  trails.frame(now)
  for (let x = 0; x <= to; x += speed * dt) {
    now += dt
    trails.roll(panda(x, speed), under, now, trails.frame(now))
    trails.update(now)
  }
}

/** Each live puff's colour and place (three space). */
const puffs = (smoke: Smoke) =>
  Array.from({ length: smoke.mesh.count }, (_, i) => ({
    hex: new Color().fromArray(smoke.mesh.instanceColor!.array, i * 3).getHex(),
    at: new Vector3().setFromMatrixPosition(smoke.mesh.getMatrixAt(i, new Matrix4())),
  }))

const SNOW: GroundWeather = { wet: 0, snow: 1 },
  WET: GroundWeather = { wet: 1, snow: 0 },
  DRY: GroundWeather = { wet: 0, snow: 0 }

test("Off hides both and leaves nothing; Low shows the tracks alone, High the spray and dust too", () => {
  const trails = new Trails(steady)
  roll(trails, ground(SNOW), 10)
  assert.deepEqual(
    [trails.tracks.count, trails.tracks.mesh.visible, trails.spray.mesh.visible],
    [0, false, false],
  )
  trails.detail("low")
  assert.deepEqual([trails.tracks.mesh.visible, trails.spray.mesh.visible], [true, false])
  trails.detail("high")
  assert.deepEqual([trails.tracks.mesh.visible, trails.spray.mesh.visible], [true, true])
})

test("on snow each wheel lays its own track, one strip its tyre's width, in the slush rut's colour as deep as the snow; bare ground takes none", () => {
  const trails = new Trails(steady)
  trails.detail("low")
  roll(trails, ground(SNOW), 6)
  const wheels = RIGS.panda.wheels.length,
    count = trails.tracks.count
  const p = trails.tracks.mesh.geometry.getAttribute("position").array,
    c = trails.tracks.mesh.geometry.getAttribute("color").array
  // A point at the first frame 0.3 m or more on (0.5 m at 15 m/s and 60 frames a second), a quad
  // between each two: 12 a wheel over 6 m, none across two wheels.
  assert.equal(count, wheels * 12)
  for (let q = 0; q < count; q++) {
    const long = Math.hypot(p[q * 12]! - p[q * 12 + 6]!, p[q * 12 + 2]! - p[q * 12 + 8]!)
    assert.ok(long >= 0.3 && long < 0.6, `quad ${q} is ${long.toFixed(2)} m long`)
  }
  const width = Math.hypot(p[0]! - p[3]!, p[2]! - p[5]!)
  assert.ok(Math.abs(width - TREAD.panda) < 1e-6, `${width} m wide`)
  assert.ok(Math.abs(p[1]! - yOf(300)) < 0.1, "on the ground")
  const rut = linear(PALETTE.snowRut)
  assert.deepEqual(
    [c[0], c[1], c[2]].map((v) => Math.round(v! * 1e5)),
    rut.map((v) => Math.round(v * 1e5)),
  )
  const thin = new Trails(steady)
  thin.detail("low")
  roll(thin, ground({ wet: 0, snow: 0.5 }), 6)
  const fullAlpha = c[3]!,
    halfAlpha = thin.tracks.mesh.geometry.getAttribute("color").array[3]!
  assert.ok(Math.abs(halfAlpha - fullAlpha / 2) < 1e-6, "half the snow, half as dark")
  const bare = new Trails(steady)
  bare.detail("low")
  roll(bare, ground(WET), 6)
  assert.equal(bare.tracks.count, 0)
})

test("a wheel's track ends where the snow does and starts again past it: no quad over the bare ground", () => {
  const trails = new Trails(steady)
  trails.detail("low")
  // Snow, then 1 m bare from x = 3 to 4 (within the 2 m a track bridges after a jump), then snow again.
  const patchy: Underfoot = {
    ground: () => 300,
    weather: (x) => (x > 3 && x < 4 ? DRY : SNOW),
    surface: () => "asphalt",
    flooded: () => false,
  }
  roll(trails, patchy, 8)
  const p = trails.tracks.mesh.geometry.getAttribute("position").array
  for (let q = 0; q < trails.tracks.count; q++) {
    const xs = [0, 1, 2, 3].map((v) => p[q * 12 + v * 3]!)
    const from = Math.min(...xs),
      to = Math.max(...xs)
    assert.ok(to - from < 0.6, `quad ${q} spans ${from.toFixed(2)}–${to.toFixed(2)}`)
    assert.ok(!(from < 3.5 && to > 3.5), `quad ${q} bridges the bare patch`)
  }
})

// Regression: a car jumping a crest painted one unbroken track along the snow under its whole flight.
test("a car in the air lays no track and throws nothing; its tracks start again where it lands", () => {
  const trails = new Trails(steady)
  trails.detail("high")
  // The road drops 1 m from x = 3 to 6 under a car holding its height: in the air over it.
  const ditch: Underfoot = {
    ground: (x) => (x > 3 && x < 6 ? 299 : 300),
    weather: () => ({ wet: 1, snow: 1 }),
    surface: () => "asphalt",
    flooded: () => false,
  }
  roll(trails, ditch, 9)
  const level = new Trails(steady)
  level.detail("high")
  roll(level, ground({ wet: 1, snow: 1 }), 9)
  // 18 quads a wheel over 9 m on level ground; over the ditch each wheel misses the 3 m (6 quads) the car flies.
  const wheels = RIGS.panda.wheels.length
  assert.equal(level.tracks.count, wheels * 18)
  assert.ok(trails.tracks.count <= wheels * 12, `${trails.tracks.count} quads`)
  const p = trails.tracks.mesh.geometry.getAttribute("position").array
  for (let q = 0; q < trails.tracks.count; q++) {
    const long = Math.hypot(p[q * 12]! - p[q * 12 + 6]!, p[q * 12 + 2]! - p[q * 12 + 8]!)
    assert.ok(long < 0.6, `quad ${q} bridges the flight: ${long.toFixed(2)} m`)
  }
  assert.ok(trails.tracks.count >= wheels * 10, "tracks before and after")
  const sprayed = (under: Underfoot) => {
    const t = new Trails(steady)
    t.detail("high")
    t.frame(0)
    t.roll(panda(4.5), under, 0.25, t.frame(0.25))
    return t.spray.mesh.count
  }
  assert.ok(sprayed(ground({ wet: 1, snow: 0 })) > 0)
  assert.equal(sprayed({ ...ditch, weather: () => ({ wet: 1, snow: 0 }) }), 0, "none in the air")
})

test("at High a car on a wet road throws pale spray from its rear wheels, and dust in its ground's colour off dry gravel, dirt and sand; none off dry asphalt or grass", () => {
  const thrown = (weather: GroundWeather, surface: Surface) => {
    const trails = new Trails(steady)
    trails.detail("high")
    roll(trails, ground(weather, surface), 10)
    return puffs(trails.spray)
  }
  const spray = thrown(WET, "asphalt")
  assert.ok(spray.length > 2, `${spray.length} puffs of spray`)
  assert.ok(
    spray.every((p) => p.hex === new Color(PALETTE.fog).getHex()),
    "pale grey",
  )
  // The Panda's rear axle is behind its centre: its spray is left behind it, never thrown ahead of its front wheels.
  const front = Math.max(...RIGS.panda.wheels.map((w) => w.at.f))
  assert.ok(
    spray.every((p) => p.at.x < 10 + front - 0.5),
    "from the rear wheels",
  )
  for (const surface of ["gravel", "dirt", "sand"] as const) {
    const dust = thrown(DRY, surface)
    assert.ok(dust.length > 2, `${surface}: ${dust.length} puffs`)
    assert.ok(
      dust.every((p) => p.hex !== new Color(PALETTE.fog).getHex()),
      `${surface}: dust, not spray`,
    )
  }
  const colours = new Set(["gravel", "dirt", "sand"].map((s) => thrown(DRY, s as Surface)[0]!.hex))
  assert.equal(colours.size, 3, "each ground its own colour")
  assert.equal(thrown(DRY, "asphalt").length, 0)
  assert.equal(thrown(DRY, "grass").length, 0)
})

test("spray and dust need speed, High, and dry land under the wheel", () => {
  const thrown = (speed: number, level: "low" | "high", flooded = false) => {
    const trails = new Trails(steady)
    trails.detail(level)
    roll(
      trails,
      ground(WET, "gravel", () => flooded),
      10,
      speed,
    )
    return trails.spray.mesh.count
  }
  assert.ok(thrown(15, "high") > 0)
  assert.equal(thrown(3, "high"), 0, "rolling slowly")
  assert.equal(thrown(15, "low"), 0, "Low throws none")
  assert.equal(thrown(15, "high", true), 0, "a wheel under water")
  // Faster, more: the spray grows with the speed over 4 m/s.
  assert.ok(thrown(25, "high") > thrown(10, "high"))
})

test("the trails draw in the tyre marks' and the smoke's programs, in rings of their own: 4,096 track quads and 256 puffs", () => {
  const trails = new Trails(steady)
  assert.equal(trails.tracks.mesh.material, markMaterial)
  assert.equal(trails.spray.mesh.material, new Smoke().mesh.material)
  trails.detail("low")
  roll(trails, ground(SNOW), 600)
  assert.equal(trails.tracks.count, 4096, "bounded")
  // 200 cars on a dry gravel road in one long frame owe far more puffs than the pool holds.
  trails.detail("high")
  trails.frame(0)
  const dt = trails.frame(1)
  for (let car = 0; car < 200; car++)
    trails.roll({ ...panda(0, 30), car, y: car * 5 }, ground(DRY, "gravel"), 1, dt)
  assert.equal(trails.spray.mesh.count, 256, "bounded")
})
