/**
 * What the wheels leave in the weather (the graphics settings' Weather detail): from Low, tracks
 * behind every wheel that rolls where snow lies on the ground (the sim's `groundAt`, as the grip
 * reads it), in a second ring of the tyre marks' program, so they never evict a skid mark; at High,
 * also spray behind a car on a wet road and dust behind it on a dry unpaved one, a pool of puffs of
 * their own in the smoke's program, so they never starve the tyre smoke. The effects host feeds
 * them each frame from every vehicle in view (`DrawEffects`); Off hides both and feeds neither.
 * Host state for the page's life: nothing loads a save in the browser.
 *
 * @module render/trails
 */
import { RIGS } from "../sim/chassis.ts"
import type { Surface } from "../sim/map/surface.ts"
import type { GroundWeather } from "../sim/sky/local.ts"
import type { VehicleModel } from "../sim/vehicles.ts"
import { linear } from "./geometry.ts"
import type { WeatherDetail } from "./graphics.ts"
import { yOf } from "./ground.ts"
import { FADE, Marks, TREAD } from "./marks.ts"
import { PALETTE } from "./palette.ts"
import { type PuffLook, Smoke } from "./smoke.ts"

/**
 * The snow tracks (TUNED by eye): a wheel lays a point every `spacing` m it rolls; one farther than
 * `gap` m from its track's end (a teleport, a long frame) starts a new track, as does landing from
 * a jump; ground at least `snow` covered takes one, the slush rut's colour at `alpha` × the cover.
 * A track's end is kept as long as the track takes to fade, so a car stopped in the snow carries
 * its tracks on when it moves off.
 */
const TRACK = { spacing: 0.3, gap: 2, snow: 0.1, alpha: 0.45 } as const
const RUT = linear(PALETTE.snowRut)

/**
 * The spray and dust (TUNED by eye): thrown by the wheels behind the centre of mass of a vehicle
 * rolling faster than `from` m/s, puffs a second per m/s over it: spray × the road's wet, dust on
 * each unpaved surface × how dry it is.
 */
const THROWN = { from: 4, spray: 2.5, dust: { gravel: 1.5, dirt: 2, sand: 2.5 } } as const
/** A wet road's spray: fine pale droplets, low and quickly gone. */
const SPRAY: PuffLook = { drift: [0.3, 1], rise: [0.2, 0.6], life: [0.5, 1], size: [0.4, 0.9] }
/** A dry track's dust: in its ground's colour, billowing up and hanging. */
const DUST: PuffLook = { drift: [0.2, 0.6], rise: [0.3, 0.7], life: [1.5, 3], size: [0.6, 1.2] }
const DUST_HEX = {
  gravel: PALETTE.stoneLight,
  dirt: PALETTE.dirtTrack,
  sand: PALETTE.sand,
} as const satisfies Partial<Record<Surface, number>>
/** Spray and dust are thrown for no frame longer than this, s: a stalled tab does not dump a burst. */
const LONGEST = 0.25

/** A vehicle the trails read: its entity id, model, where it stands (map x, y and heading), its wheels' ground (m a.s.l.) and its speed (m/s). */
export interface Rolling {
  readonly car: number
  readonly model: VehicleModel
  readonly x: number
  readonly y: number
  readonly angle: number
  readonly level: number
  readonly speed: number
}

/** The ground at (x, y) on the level nearest `level` (m a.s.l.): its height (m a.s.l.), its weather and its surface, and whether water covers it there. */
export interface Underfoot {
  readonly ground: (x: number, y: number, level: number) => number
  readonly weather: (x: number, y: number, level: number) => GroundWeather
  readonly surface: (x: number, y: number, level: number) => Surface
  readonly flooded: (x: number, y: number, level: number) => boolean
}

const isDusty = (surface: Surface): surface is keyof typeof DUST_HEX =>
  Object.hasOwn(DUST_HEX, surface)

/** The snow tracks, and the spray and dust, of the vehicles in view. */
export class Trails {
  readonly tracks = new Marks(4096, { spacing: TRACK.spacing, hold: FADE })
  readonly spray: Smoke
  private level: WeatherDetail = "off"
  /** Puffs each wheel owes but has not thrown yet (a fraction of a puff a frame still throws, every few frames), and when it last threw. */
  private readonly owed = new Map<number, { readonly puffs: number; readonly time: number }>()
  private last: number | undefined

  constructor(random: () => number = Math.random) {
    this.spray = new Smoke(random, 256)
    this.detail("off")
  }

  /** The Weather detail level (graphics settings): Off hides and feeds neither, Low the tracks, High the spray and dust too. */
  detail(level: WeatherDetail): void {
    this.level = level
    this.tracks.mesh.visible = level !== "off"
    this.spray.mesh.visible = level === "high"
  }

  /** Starts a frame at sim time `now` (s): the time to throw spray and dust for, since the last frame (none on the first, at most LONGEST). */
  frame(now: number): number {
    const dt = this.last === undefined ? 0 : Math.min(LONGEST, Math.max(0, now - this.last))
    this.last = now
    return dt
  }

  /**
   * What `car`'s wheels leave this frame at sim time `now` (s), `dt` s after the last, on the ground
   * `under` says: nothing while it is in the air, its wheels' ground over the ground under its middle
   * by more than its springs' sag (where a wheel there would carry no load), which ends its tracks.
   */
  roll(car: Rolling, under: Underfoot, now: number, dt: number): void {
    if (this.level === "off") return
    const rig = RIGS[car.model]
    if (car.level - under.ground(car.x, car.y, car.level) > rig.sag) {
      for (const i of rig.wheels.keys()) this.tracks.cut(car.car * 16 + i)
      return
    }
    const c = Math.cos(car.angle),
      s = Math.sin(car.angle),
      over = this.level === "high" ? Math.abs(car.speed) - THROWN.from : 0
    for (const [i, wheel] of rig.wheels.entries()) {
      const x = car.x + wheel.at.f * c - wheel.at.l * s,
        y = car.y + wheel.at.f * s + wheel.at.l * c,
        key = car.car * 16 + i,
        ground = under.weather(x, y, car.level)
      if (ground.snow >= TRACK.snow) this.track(key, x, y, car, ground.snow, now)
      else this.tracks.cut(key)
      if (over > 0 && wheel.at.f < 0)
        this.throw(key, x, y, car.level, ground, under, over * dt, now)
    }
  }

  /** Wheel `key`'s track on to (x, y) of `car` at sim time `now`, as dark as the snow under it is deep. */
  private track(key: number, x: number, y: number, car: Rolling, snow: number, now: number): void {
    this.tracks.lay(
      key,
      { x, y, z: car.level, colour: [RUT[0], RUT[1], RUT[2], TRACK.alpha * snow], time: now },
      TREAD[car.model],
      (end) => Math.hypot(x - end.x, y - end.y) <= TRACK.gap,
    )
  }

  /**
   * Wheel `key`'s spray (on a wet road) or dust (off a dry unpaved one) at (x, y), on ground
   * `level`, for `metres` m/s·s of speed over THROWN.from; none from under water.
   */
  private throw(
    key: number,
    x: number,
    y: number,
    level: number,
    ground: GroundWeather,
    under: Underfoot,
    metres: number,
    now: number,
  ): void {
    const surface = under.surface(x, y, level),
      dusty = isDusty(surface) ? surface : undefined,
      spray = THROWN.spray * ground.wet,
      dust = dusty === undefined ? 0 : THROWN.dust[dusty] * (1 - ground.wet) * (1 - ground.snow)
    const puffs = (this.owed.get(key)?.puffs ?? 0) + Math.max(spray, dust) * metres
    if (puffs >= 1 && !under.flooded(x, y, level)) {
      const [hex, look] =
        dusty === undefined || spray >= dust ? [PALETTE.fog, SPRAY] : [DUST_HEX[dusty], DUST]
      for (let n = Math.floor(puffs); n > 0; n--)
        this.spray.puff(x, yOf(level) + 0.2, -y, now, hex, look)
    }
    this.owed.set(key, { puffs: puffs % 1, time: now })
  }

  /** Fades the tracks and moves the puffs to sim time `now` (s); forgets what a wheel owed once it has thrown nothing for a second. */
  update(now: number): void {
    this.tracks.update(now)
    this.spray.update(now)
    for (const [key, { time }] of this.owed) if (time < now - 1) this.owed.delete(key)
  }
}
