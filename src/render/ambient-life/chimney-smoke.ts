/**
 * Chimney smoke (the graphics settings' Ambient life): while the air at a chimney's cap is 12 °C or
 * colder, from 05:00 to 23:00, half the lived-in houses with a chimney near the player smoke, the
 * same ones every time by their id. A plume is puffs of the smoke's program in a pool of its own
 * (`render/smoke`), each leaving its cap and carried by the wind there: the harder it blows, the
 * flatter the plume lies and the sooner it thins away. The nearest `CHIMNEYS` smoke, which the pool
 * holds in full.
 *
 * The hours are those Italy allows heating in (DPR 74/2013, art. 4). The rule reads the air, not the
 * calendar, so a cold dawn outside the heating season smokes too.
 *
 * @module render/ambient-life/chimney-smoke
 */
import { Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three"

import { hash01 } from "../../sim/hash.ts"
import type { WeatherValue } from "../../sim/index.ts"
import type { Building } from "../../sim/map/index.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { residentsOf } from "../../sim/population/density.ts"
import { romeDay } from "../../sim/sky/calendar.ts"
import { type Air, celsiusAt } from "../../sim/sky/climate.ts"
import { windAt } from "../../sim/sky/local.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { type Chimney, chimneysOf } from "../buildings/chimneys.ts"
import { lookOf } from "../buildings/recipes.ts"
import { zOf } from "../ground.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import { Pool } from "../pool.ts"
import { between, puffMaterial, puffShape } from "../smoke.ts"

/** The share of the lived-in houses with a chimney that light a fire, by id. */
const SHARE = 0.5
/** What a house's id draws: whether it lights a fire, when in the beat each of its chimneys puffs, and how strongly. */
const DRAW = { lit: 51, beat: 52, strong: 53 } as const
/** The fires burn while the air at the cap is at `celsius` °C or under, from `from` to before `until` (s of Rome's day). */
const FIRE = { celsius: 12, from: 5 * 3600, until: 23 * 3600 } as const
/** How far from the player a chimney smokes, m: the view's reach, and as far again as the camera's 30° view shows the top of a 17 m house past its foot. */
export const CHIMNEY_REACH = VIEW_REACH + 30
/** The most chimneys that smoke at once, the nearest. */
export const CHIMNEYS = 48
/** Puffs a second from a chimney: under 3, so no texel one plume crosses flickers faster than WCAG 2.3.1 lets it. */
const RATE = 2.5
/**
 * A plume (TUNED on the previews). A puff leaves the cap at `rise` m/s and slows over `slows` s; the wind takes it up over
 * `takes` s to `carried` of its speed, and it lasts `life` s in still air. A wind of `flat` m/s halves the time it goes on
 * rising (which falls with its square), one of `thin` its life. It widens from `narrow` of its radius, `size` m, until
 * `widest` of its life, then thins to nothing. Drawn out along its way by `overlap` of the distance to the next as it leaves,
 * and by less as it ages, the puffs are one wisp at the cap at any speed and part toward the plume's end. Each chimney's are
 * `varies` more or fewer of that size and rise. [min, max]: a range drawn per puff.
 */
const PLUME = {
  rise: [1.5, 1.9],
  slows: 5,
  life: [5, 7],
  takes: 1,
  carried: 0.5,
  flat: 4,
  thin: 6,
  size: [0.4, 0.65],
  narrow: 0.35,
  widest: 0.6,
  overlap: 1.1,
  varies: 0.25,
} as const
/** Puffs in the air at most: every chimney that smokes, each puff living its longest. */
export const CHIMNEY_PUFFS = Math.ceil(CHIMNEYS * RATE * PLUME.life[1])
/** How much of what is behind a puff it hides. */
const OPACITY = 0.3

/** What a wind of `speed` m/s leaves of the time a puff goes on rising and of its life, 0 to 1: the harder it blows, the flatter the plume and the sooner it thins away. */
export const inWind = (speed: number): { readonly slows: number; readonly life: number } => ({
  slows: 1 / (1 + (speed / PLUME.flat) ** 2),
  life: 1 / (1 + speed / PLUME.thin),
})

/** Whether the people of `b` light a fire on a cold day: half the houses anyone lives in, by id. */
export const lightsFire = (b: Building): boolean =>
  hash01(b.id, DRAW.lit) < SHARE && residentsOf(b) > 0

/** Whether the fires burn at UTC second `t` under a cap `z` m a.s.l. in `air`. */
export const fireLit = (t: number, air: Air, z: number): boolean => {
  const { second } = romeDay(t)
  return second >= FIRE.from && second < FIRE.until && celsiusAt(air, z) <= FIRE.celsius
}

/** What is left at `u` (0 to 1) of its life of a puff thinning to nothing from its widest on, 1 to 0. */
const thinAt = (u: number): number => Math.min(1, (1 - u) / (1 - PLUME.widest))
/** How wide a puff is at `u` (0 to 1) of its life, of its radius. */
const widthAt = (u: number): number =>
  u < PLUME.widest ? PLUME.narrow + ((1 - PLUME.narrow) * u) / PLUME.widest : thinAt(u)

/** Where each of a puff's floats sits in its slot: its cap (three space), its drift (m/s, three x and z), its rise (m/s) as it leaves and the time it slows over (s), its birth and life (sim s), its radius (m) and its yaw. */
const F = {
  x: 0,
  y: 1,
  z: 2,
  vx: 3,
  vz: 4,
  rise: 5,
  slows: 6,
  born: 7,
  life: 8,
  size: 9,
  yaw: 10,
} as const
/** Floats per puff. */
const STRIDE = 11

const material = puffMaterial(OPACITY),
  TINT = new Color(PALETTE.marbleWhite),
  matrix = new Matrix4(),
  at = new Vector3(),
  way = new Vector3(),
  turn = new Quaternion(),
  spin = new Quaternion(),
  scale = new Vector3(),
  up = new Vector3(0, 1, 0)

/** A chimney of a house that lights a fire. */
interface Flue extends Chimney {
  /** When in each beat it puffs, 0 to 1. */
  readonly beat: number
  /** The size and the rise of its puffs, of the usual. */
  readonly strong: number
  /** The sim time its puffs are given off up to, s: long ago for one just come near, so it comes with its plume already in the air. */
  until: number
}

/** The smoke of the chimneys round the player. */
export class ChimneySmoke {
  private readonly random: () => number
  private readonly puffs: Pool
  /** The flues of each house near that lights a fire, by its index in the whole map (some houses share an id), kept between gatherings. */
  private readonly houses = new Map<number, ReadonlyArray<Flue>>()
  /** The flues within `CHIMNEY_REACH` of the player, the nearest first. */
  private near: ReadonlyArray<Flue> = []

  constructor(random: () => number = Math.random) {
    this.random = random
    // The oldest gives way: a jump across the map leaves the last place's plumes in the air, which would keep the new ones out.
    this.puffs = new Pool(puffShape, material, CHIMNEY_PUFFS, STRIDE, DRAW_ORDER.smoke, F.born)
  }

  /** The puffs' mesh, for the scene. */
  get mesh(): InstancedMesh {
    return this.puffs.mesh
  }

  /** Gathers the flues round the player at map (x, y) (their tiles in memory). */
  gather(x: number, y: number): void {
    const r = CHIMNEY_REACH,
      seen = new Set<number>(),
      found: Array<{ readonly flue: Flue; readonly away: number }> = []
    buildingsIn(x - r, y - r, x + r, y + r, (i, b, [x0, y0, x1, y1]) => {
      // The query visits whole cells: only the houses within reach, so a few new ones come at each step and not a cell's fifty.
      if (Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1)) > r) return
      if (!lightsFire(b)) return
      seen.add(i)
      let flues = this.houses.get(i)
      if (flues === undefined) {
        flues = chimneysOf(b, lookOf(b)).map((chimney, k) => ({
          ...chimney,
          beat: hash01(b.id, k, DRAW.beat),
          strong: 1 + PLUME.varies * (2 * hash01(b.id, k, DRAW.strong) - 1),
          until: Number.NEGATIVE_INFINITY,
        }))
        this.houses.set(i, flues)
      }
      for (const flue of flues) {
        const away = Math.hypot(flue.x - x, flue.y - y)
        if (away <= r) found.push({ flue, away })
      }
    })
    for (const i of this.houses.keys()) if (!seen.has(i)) this.houses.delete(i)
    this.near = found.sort((a, b) => a.away - b.away).map(({ flue }) => flue)
  }

  /**
   * Gives off the puffs due by sim time `now` (s) from the nearest `CHIMNEYS` flues whose fire
   * burns at game time `seconds` (UTC s) in `air`, each in the wind at its cap. One whose fire
   * has just been lit starts from its cap; one just come near, from a whole plume.
   */
  emit(
    seconds: number,
    weather: Pick<WeatherValue, "wind" | "windAngle">,
    air: Air,
    now: number,
  ): void {
    let smoking = 0
    for (const flue of this.near) {
      const z = zOf(flue.top)
      if (smoking < CHIMNEYS && fireLit(seconds, air, z)) {
        smoking++
        const from = Math.max(flue.until, now - PLUME.life[1]),
          first = Math.floor(from * RATE - flue.beat) + 1,
          last = Math.floor(now * RATE - flue.beat)
        if (first <= last) {
          const wind = windAt(weather, z)
          for (let n = first; n <= last; n++) this.puff(flue, wind, (n + flue.beat) / RATE)
        }
      }
      flue.until = now
    }
  }

  /** Moves every puff to sim time `now` (s). */
  update(now: number): void {
    const { mesh, data } = this.puffs
    // Nothing in the air now or last frame: nothing to upload.
    if (this.puffs.idle) return
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE,
        age = Math.max(0, now - data[o + F.born]!),
        u = age / data[o + F.life]!
      if (u >= 1) {
        this.puffs.drop(i)
        continue
      }
      const slows = data[o + F.slows]!,
        risen = Math.exp(-age / slows),
        taken = Math.exp(-age / PLUME.takes),
        rise = data[o + F.rise]!,
        vx = data[o + F.vx]!,
        vz = data[o + F.vz]!,
        along = age - PLUME.takes * (1 - taken)
      const climbed = rise * slows * (1 - risen)
      at.set(data[o + F.x]! + vx * along, data[o + F.y]! + climbed, data[o + F.z]! + vz * along)
      way.set(vx * (1 - taken), rise * risen, vz * (1 - taken))
      // Its tail never reaches back past the cap it left.
      const speed = way.length(),
        wide = data[o + F.size]! * widthAt(u),
        long = Math.min(
          (PLUME.overlap * (1 - u * u) * speed) / RATE,
          Math.hypot(climbed, vx * along, vz * along),
        )
      turn
        .setFromUnitVectors(up, way.divideScalar(speed))
        .multiply(spin.setFromAxisAngle(up, data[o + F.yaw]!))
      scale.set(wide, Math.max(wide, long), wide)
      mesh.setMatrixAt(i, matrix.compose(at, turn, scale))
      i++
    }
    this.puffs.upload()
  }

  /** One puff from `flue`, born at sim time `born` (s) in `wind` (m/s at its cap, map x east, y north). */
  private puff(flue: Flue, wind: { readonly x: number; readonly y: number }, born: number): void {
    const i = this.puffs.take(),
      r = this.random,
      { slows, life } = inWind(Math.hypot(wind.x, wind.y)),
      slot = this.puffs.data.subarray(i * STRIDE, (i + 1) * STRIDE)
    slot[F.x] = flue.x
    slot[F.y] = flue.top
    slot[F.z] = -flue.y
    slot[F.vx] = wind.x * PLUME.carried
    slot[F.vz] = -wind.y * PLUME.carried
    slot[F.rise] = between(r, PLUME.rise) * flue.strong
    slot[F.slows] = PLUME.slows * slows
    slot[F.born] = born
    slot[F.life] = between(r, PLUME.life) * life
    slot[F.size] = between(r, PLUME.size) * flue.strong
    slot[F.yaw] = r() * 2 * Math.PI
    this.puffs.mesh.setColorAt(i, TINT)
  }

  /** Lets every puff and flue go, as the switch turns off: none is left to show when it turns on again. */
  clear(): void {
    this.puffs.clear()
    this.houses.clear()
    this.near = []
  }
}
