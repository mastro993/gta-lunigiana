/**
 * Fireflies (the graphics settings' Ambient life): on a lattice of 8 m cells keyed to the world
 * within 50 m of the player, a cell holds one when its spot's ground draws them (meadow,
 * grassland, scrub, olive grove, park or sparse ground, or a wood's within 8 m of them), inside
 * their season at its height, away from street lamps, and its hash falls under `SHARE`; only on
 * their nights: from an hour after sunset to 23:30, no rain or snow falling, the wind under 4 m/s
 * and the air at 15 °C or more (`fireflyNight`). The Italian species' season and hours
 * (Luciola italica and lusitanica, Lampyris noctiluca; lampyridae.it, kraugh.it): from the end of
 * May on the plain to the end of August at 1,300–1,500 m, preferably from an hour after sunset to
 * about 23:30, shunning lit streets; the rain, wind and temperature limits are design values.
 *
 * The nearest 64 are unlit points two texels wide (`Fireflies`), each drifting 0.5–2 m over the
 * ground and flashing about once a second (`glowOf`), bright enough for the bloom to spill round
 * them; under reduced motion each glows steadily. They move by sim time, so they hang still while
 * the game is paused.
 *
 * @module render/ambient-life/fireflies
 */
import {
  BufferGeometry,
  Color,
  CustomBlending,
  DynamicDrawUsage,
  Float32BufferAttribute,
  OneFactor,
  Points,
  ShaderMaterial,
  SrcAlphaFactor,
  ZeroFactor,
} from "three"

import { hash01 } from "../../sim/hash.ts"
import { type Cover, coverAt } from "../../sim/map/cover.ts"
import { MAP } from "../../sim/map/index.ts"
import { anchorOf, isWood } from "../../sim/map/kinds.ts"
import { civilFromDays, daysFromCivil, romeDay } from "../../sim/sky/calendar.ts"
import { type Air, celsiusAt, orographic } from "../../sim/sky/climate.ts"
import { sunTimes } from "../../sim/sky/day.ts"
import { terrainY, zOf } from "../ground.ts"
import { DRAW_ORDER } from "../order.ts"
import { lampsIn, type StreetLamp } from "../sky/lamps.ts"
import { glslFloat as num, SKY_UNIFORMS } from "../sky/uniforms.ts"

/**
 * The fireflies' season: from `from` (month, day) at sea level for `days` days (to 10 July),
 * `perHundred` days later for each 100 m up: 13 July to 28 August at 1,400 m.
 */
const SEASON = { from: { month: 5, day: 25 }, days: 47, perHundred: 3.5 } as const
/** Their hours, Rome time: from `afterSunset` s after sunset to `until` s after midnight (23:30). */
const HOURS = { afterSunset: 3600, until: 23.5 * 3600 } as const
/** Their weather (design values): rain or snow falling under `trace` mm/h, the wind under `wind` m/s, the air at `celsius` °C or more. */
const NIGHT = { trace: 0.01, wind: 4, celsius: 15 } as const

/** The covers they fly over. */
const OPEN: ReadonlySet<Cover> = new Set([
  "meadow",
  "grassland",
  "scrub",
  "olive",
  "park",
  "sparse",
])
/** How far into a wood they fly from its edge, m. */
const EDGE = 8
/** The 4 m steps round a spot in a wood within `EDGE` of it, as (east, north) m. */
const ROUND = [-2, -1, 0, 1, 2]
  .flatMap((a) => [-2, -1, 0, 1, 2].map((b) => [4 * a, 4 * b] as const))
  .filter(([a, b]) => (a !== 0 || b !== 0) && Math.hypot(a, b) <= EDGE)

/** The lattice's cell, m. */
const CELL = 8
/** How far from the player the cells that may hold a firefly reach, m. */
export const FIREFLY_REACH = 50
/** The share of the cells that hold one. */
const SHARE = 0.4
/** The most drawn at once, the nearest. */
export const FIREFLIES = 64
/** How near a street lamp none flies, m. */
const LAMP = 25

const { x: AX, y: AY } = anchorOf(MAP.heightmap)

/** Sunset on the Rome day last asked for. */
let dusk: { readonly day: number; readonly sunset: number | undefined } | undefined

/** Whether UTC second `t` falls in the fireflies' hours: an hour after sunset to 23:30, Rome time. */
const inHours = (t: number): boolean => {
  const { day, second } = romeDay(t)
  if (dusk?.day !== day) dusk = { day, sunset: sunTimes(t)?.sunset }
  return dusk.sunset !== undefined && t >= dusk.sunset + HOURS.afterSunset && second < HOURS.until
}

/** The night's weather the fireflies read at the player's ground: the regime's rain or snow (mm/h, before the height's share), the wind there (m/s, `windAt`) and the air (`airAt`). */
export interface FireflyWeather {
  readonly precip: number
  readonly wind: { readonly x: number; readonly y: number }
  readonly air: Air
}

/**
 * Whether the fireflies fly at UTC second `t` in `weather` at `z` m a.s.l. (the player's ground):
 * in their hours, no rain or snow falling there, the wind under 4 m/s and the air at 15 °C or more.
 */
export const fireflyNight = (t: number, weather: FireflyWeather, z: number): boolean =>
  inHours(t) &&
  weather.precip * orographic(z) < NIGHT.trace &&
  Math.hypot(weather.wind.x, weather.wind.y) < NIGHT.wind &&
  celsiusAt(weather.air, z) >= NIGHT.celsius

/** Whether ground `z` m a.s.l. is in the fireflies' season on the Rome day of UTC second `t`. */
export const inFireflySeason = (t: number, z: number): boolean => {
  const today = romeDay(t).day,
    { year } = civilFromDays(today)
  const since =
    today - daysFromCivil(year, SEASON.from.month, SEASON.from.day) - (SEASON.perHundred * z) / 100
  return since >= 0 && since < SEASON.days
}

/** Whether the ground at (x, y) draws fireflies: an open cover (`OPEN`), or a wood's within `EDGE` m of one. */
const drawsThem = (x: number, y: number): boolean => {
  const cover = coverAt(x, y)
  if (OPEN.has(cover)) return true
  return isWood(cover) && ROUND.some(([a, b]) => OPEN.has(coverAt(x + a, y + b)))
}

/** A cell holding a firefly: its spot (map x, y), its ground (render y), its cell's hash (whole) and its distance from the player, m. */
export interface Firefly {
  readonly x: number
  readonly y: number
  readonly ground: number
  readonly seed: number
  readonly away: number
}

/** Scratch: the street lamps near the player, (x, y) each. */
const lit: Array<number> = []

/**
 * The cells within 50 m of (x, y) (their tiles in memory) that hold a firefly on the Rome day of
 * UTC second `t`, its nights aside (`fireflyNight`), nearest first: those whose hash falls under
 * `SHARE`, whose spot's ground draws them, in their season at its height and more than 25 m from
 * every street lamp `lamps` finds (`lampsIn`: lit all through the fireflies' hours, as the lamps
 * come on about 10 minutes after sunset).
 */
export const fireflyCells = (
  x: number,
  y: number,
  t: number,
  lamps: (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    visit: (id: number, lamp: StreetLamp) => void,
  ) => void = lampsIn,
): Array<Firefly> => {
  const reach = FIREFLY_REACH + CELL + LAMP
  lit.length = 0
  lamps(x - reach, y - reach, x + reach, y + reach, (_, lamp) => lit.push(lamp.x, lamp.y))
  const out: Array<Firefly> = []
  const i0 = Math.floor((x - FIREFLY_REACH - AX) / CELL),
    i1 = Math.floor((x + FIREFLY_REACH - AX) / CELL),
    j0 = Math.floor((y - FIREFLY_REACH - AY) / CELL),
    j1 = Math.floor((y + FIREFLY_REACH - AY) / CELL)
  for (let j = j0; j <= j1; j++)
    for (let i = i0; i <= i1; i++) {
      const away = Math.hypot(AX + (i + 0.5) * CELL - x, AY + (j + 0.5) * CELL - y)
      if (away > FIREFLY_REACH || hash01(i, j, 0) >= SHARE) continue
      const sx = AX + (i + hash01(i, j, 1)) * CELL,
        sy = AY + (j + hash01(i, j, 2)) * CELL
      if (!drawsThem(sx, sy)) continue
      const ground = terrainY(sx, sy)
      if (!inFireflySeason(t, zOf(ground))) continue
      let lamp = false
      for (let k = 0; k < lit.length && !lamp; k += 2)
        lamp = Math.hypot(lit[k]! - sx, lit[k + 1]! - sy) <= LAMP
      if (lamp) continue
      out.push({ x: sx, y: sy, ground, seed: Math.floor(hash01(i, j, 3) * 2 ** 31), away })
    }
  return out.sort((a, b) => a.away - b.away)
}

/** The flash (TUNED): every `period` s ± `spread` of it by its seed, lit for `on` s; under reduced motion a steady `steady`. */
const FLASH = { period: 1, spread: 0.15, on: 0.45, steady: 0.5 } as const

/**
 * How bright the firefly of `seed` glows at sim time `now` (s), 0 to 1: a flash about once a
 * second, rising and falling over `FLASH.on`, dark between; under reduced motion a steady glow.
 */
export const glowOf = (seed: number, now: number, reduced: boolean): number => {
  if (reduced) return FLASH.steady
  const period = FLASH.period * (1 + FLASH.spread * (2 * hash01(seed, 7) - 1)),
    into = (now / period + hash01(seed, 8)) % 1
  const lit = (into * period) / FLASH.on
  return lit < 1 ? Math.sin(Math.PI * lit) ** 2 : 0
}

/** The flight (TUNED): `low` to `high` m over the ground, wandering up to `wander` m from its spot, at `pace` rad/s. */
const FLIGHT = { low: 0.5, high: 2, wander: 1.5, pace: 0.4 } as const

/** A firefly's light on screen, linear, at full glow (TUNED): Luciola's yellow-green, past full brightness so the bloom spills it. */
const LIGHT = new Color(2.4, 5, 0.6)

/**
 * The points' material: two texels wide each, unlit, its light × its glow over the exposure (as the lit
 * windows'), so it shows alike at dusk and at midnight; added to the colour only, leaving the
 * target's alpha, depth-tested but writing no depth, so the outlines leave it alone.
 */
const material = new ShaderMaterial({
  uniforms: { uExposure: SKY_UNIFORMS.uExposure },
  vertexShader: /* glsl */ `
    attribute float glow;
    varying float vGlow;
    void main() {
      vGlow = glow;
      gl_PointSize = 2.0;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform float uExposure;
    varying float vGlow;
    void main() {
      gl_FragColor = vec4(vec3(${num(LIGHT.r)}, ${num(LIGHT.g)}, ${num(LIGHT.b)}) * vGlow / uExposure, 1.0);
    }
  `,
  transparent: true,
  depthWrite: false,
  blending: CustomBlending,
  blendSrc: SrcAlphaFactor,
  blendDst: OneFactor,
  blendSrcAlpha: ZeroFactor,
  blendDstAlpha: OneFactor,
})

/** The fireflies round the player: the nearest `FIREFLIES` cells' points. */
export class Fireflies {
  readonly points: Points
  private readonly position = new Float32BufferAttribute(new Float32Array(3 * FIREFLIES), 3)
  private readonly glow = new Float32BufferAttribute(new Float32Array(FIREFLIES), 1)
  /** Whether any was drawn last frame (none now and none then: nothing to upload). */
  private drawn = false

  constructor() {
    this.position.setUsage(DynamicDrawUsage)
    this.glow.setUsage(DynamicDrawUsage)
    const geometry = new BufferGeometry()
      .setAttribute("position", this.position)
      .setAttribute("glow", this.glow)
    geometry.setDrawRange(0, 0)
    this.points = new Points(geometry, material)
    this.points.renderOrder = DRAW_ORDER.fireflies
    this.points.frustumCulled = false // they move every frame
  }

  /** How many are drawn. */
  get count(): number {
    return this.points.geometry.drawRange.count
  }

  /** Draws none, as the switch turns off: none is left to show when it turns on again. */
  clear(): void {
    this.points.geometry.setDrawRange(0, 0)
    this.drawn = false
  }

  /** Flies the nearest `FIREFLIES` of `cells` (nearest first) at sim time `now` (s); `reduced`: they glow steadily. */
  update(cells: ReadonlyArray<Firefly>, now: number, reduced: boolean): void {
    const n = Math.min(FIREFLIES, cells.length)
    if (n === 0 && !this.drawn) return
    const p = this.position.array as Float32Array,
      g = this.glow.array as Float32Array
    for (let k = 0; k < n; k++) {
      const { x, y, ground, seed } = cells[k]!,
        a = FLIGHT.pace * now
      const h =
        FLIGHT.low +
        ((FLIGHT.high - FLIGHT.low) * (1 + Math.sin(a * 0.7 + 6.3 * hash01(seed, 4)))) / 2
      p[3 * k] = x + FLIGHT.wander * Math.sin(a + 6.3 * hash01(seed, 5))
      p[3 * k + 1] = ground + h
      p[3 * k + 2] = -(y + FLIGHT.wander * Math.sin(a * 1.3 + 6.3 * hash01(seed, 6)))
      g[k] = glowOf(seed, now, reduced)
    }
    this.points.geometry.setDrawRange(0, n)
    this.position.needsUpdate = true
    this.glow.needsUpdate = true
    this.drawn = n > 0
  }
}
