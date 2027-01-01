/**
 * Shards: small pieces thrown through the air that arc down under gravity onto the ground they come
 * down on, bounce or not, and lie there for a time or are gone at once (a crash's sparks and glass,
 * `render/crash-debris`; a splash's drops, `render/wakes`; a blast's sparks, car parts and clods of earth, `render/blasts`). Each kind is one `Pool` whose oldest piece gives way to a new one
 * when it is full, and every piece moves by sim time. Host state for the page's life.
 *
 * @module render/shards
 */
import {
  type BufferGeometry,
  Color,
  type InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from "three"

import { along } from "./fire.ts"
import { Pool } from "./pool.ts"
import { between } from "./smoke.ts"

/** A [min, max] range, drawn per piece. */
export type Range = readonly [number, number]

/** How one kind of shard flies: thrown from a point within `spread` rad either way of its aim. */
export interface Flight {
  /** Launch speed (m/s) and angle over the horizontal (rad). */
  readonly speed: Range
  readonly climb: Range
  readonly spread: number
  /** Times it bounces before it lies, each throwing it up with `BOUNCE.up` of the speed it came down with; without, none. */
  readonly bounces?: number
  /** Most time in the air (sim s): a spark burns out; without, it flies till it lands. */
  readonly life?: Range
  /** Time lying where it lands (sim s), shrinking away over its last `SHRINK`; 0: gone as it lands. */
  readonly lie: Range
  /** Size (m: a spark's radius, a shard's length) and spin (rad/s). */
  readonly size: Range
  readonly spin: Range
  /** Its colours over its life; without, each piece keeps the colour it was given. */
  readonly ramp?: ReadonlyArray<Color>
}

/** Over its last this many seconds on the ground a shard shrinks away. */
const SHRINK = 0.5
/** How far over the ground a lying shard is drawn, m: clear of the ground's own faces. */
const LIFT = 0.04
const GRAVITY = 9.81
/** Share of its speed a shard keeps along the ground at each bounce, and of its fall it is thrown back up with. */
const BOUNCE = { along: 0.55, up: 0.4 } as const
/**
 * A shard's landing is looked for this many times at most, until it is within `NEAR` m of the ground it comes down on: the
 * ground under a long throw is a slope's or a road ribbon's, not the contact's, and a shard lying on the contact's ground sank
 * into a rising road or floated over a falling one (14 of 42 under it).
 */
const LANDINGS = 8
const NEAR = 0.005

/** How fast a shard launched at `vy` m/s upward is thrown back up as it lands after `lands` s: not at all off a slope it runs into on its way up. */
const bounceUp = (vy: number, lands: number): number =>
  BOUNCE.up * Math.max(0, GRAVITY * lands - vy)

/** The ground under three-space (x, z): its three y. */
export type Ground = (x: number, z: number) => number

/** Floats per shard: launch point (three space), velocity (m/s), birth and life (sim s), size (m), spin axis, angle and rate, floor where it first lands (three y), landing and lying times (s), when it stops (s: its last bounce over), and the ground's rise from the landing per metre it bounces on. */
const STRIDE = 19
const F = { born: 6 } as const

const matrix = new Matrix4(),
  at = new Vector3(),
  axis = new Vector3(),
  turn = new Quaternion(),
  scale = new Vector3(),
  up = new Vector3(0, 1, 0),
  tint = new Color()

/** One kind of shard of every crash or splash in view: one InstancedMesh, its live pieces packed at the front, the oldest giving way. */
export class Shards {
  private readonly flight: Flight
  private readonly random: () => number
  private readonly pieces: Pool

  constructor(
    flight: Flight,
    random: () => number,
    max: number,
    shape: BufferGeometry,
    material: Material,
    order: number,
  ) {
    this.flight = flight
    this.random = random
    this.pieces = new Pool(shape, material, max, STRIDE, order, F.born)
  }

  get mesh(): InstancedMesh {
    return this.pieces.mesh
  }

  /**
   * `count` shards from (x, y, z) in three space at sim time `born` (s), each coming down on
   * `ground` where it lands, aimed along map heading `aim` (rad; undefined:
   * every way round), shard i tinted `tints[i % tints.length]` (sRGB hex) when the flight has no ramp,
   * thrown `force` times as fast as the flight says.
   */
  add(
    count: number,
    x: number,
    y: number,
    z: number,
    ground: Ground,
    aim: number | undefined,
    born: number,
    tints: ReadonlyArray<number> = [],
    force = 1,
  ): void {
    const r = this.random,
      flight = this.flight,
      foot = Math.min(ground(x, z), y),
      bounces = flight.bounces ?? 0
    this.pieces.makeRoom(count)
    for (let n = 0; n < count; n++) {
      const i = this.pieces.take()
      const heading = aim === undefined ? r() * 2 * Math.PI : aim + (2 * r() - 1) * flight.spread,
        climb = between(r, flight.climb),
        speed = between(r, flight.speed) * force
      const flat = Math.cos(climb) * speed,
        vx = Math.cos(heading) * flat,
        vy = Math.sin(climb) * speed,
        vz = -Math.sin(heading) * flat,
        fly = (on: number) =>
          (vy + Math.sqrt(Math.max(0, vy * vy + 2 * GRAVITY * (y - on)))) / GRAVITY,
        lie = between(r, flight.lie),
        tilt = 2 * r() - 1,
        round = r() * 2 * Math.PI,
        across = Math.sqrt(1 - tilt * tilt)
      // Where its arc meets the ground: where it would come down on the ground found last, until it was once seen over the
      // ground and once under it, then where the line between those two crosses it.
      let lands = fly(foot),
        floor = foot,
        over = { at: 0, gap: y - foot },
        under: typeof over | undefined
      for (let pass = 0; pass < LANDINGS; pass++) {
        floor = ground(x + vx * lands, z + vz * lands)
        const seen = {
          at: lands,
          gap: y + vy * lands - (GRAVITY * lands * lands) / 2 - floor,
        }
        if (Math.abs(seen.gap) < NEAR) break
        if (seen.gap > 0) over = seen
        else under = seen
        lands =
          under === undefined
            ? fly(floor)
            : over.at + ((under.at - over.at) * over.gap) / (over.gap - under.gap)
      }
      // The bounces follow the ground from where it lands to where it stops, up or down a hillside.
      let stops = lands,
        run = 0,
        rise = bounceUp(vy, lands),
        kept = BOUNCE.along
      for (let b = 0; b < bounces; b++, rise *= BOUNCE.up, kept *= BOUNCE.along) {
        const hop = (2 * rise) / GRAVITY
        stops += hop
        run += kept * hop
      }
      const end = lands + run,
        lean = run * flat > 0 ? (ground(x + vx * end, z + vz * end) - floor) / (run * flat) : 0
      this.pieces.data.set(
        [
          x,
          y,
          z,
          vx,
          vy,
          vz,
          born,
          flight.life === undefined ? stops + lie : Math.min(between(r, flight.life), stops + lie),
          between(r, flight.size),
          across * Math.cos(round),
          tilt,
          across * Math.sin(round),
          r() * 2 * Math.PI,
          between(r, flight.spin),
          floor,
          lands,
          lie,
          stops,
          lean,
        ],
        i * STRIDE,
      )
      if (flight.ramp === undefined)
        this.pieces.mesh.setColorAt(i, tint.setHex(tints[n % tints.length]!))
    }
  }

  /** Moves every shard to sim time `now` (s): flying, falling and bouncing, then lying flat where it stopped; burnt out, landed with no time to lie, or done lying, it goes. */
  update(now: number): void {
    if (this.pieces.idle) return
    const { mesh, data: p } = this.pieces,
      { ramp } = this.flight
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE,
        age = Math.max(0, now - p[o + 6]!),
        life = p[o + 7]!,
        lands = p[o + 15]!,
        lie = p[o + 16]!,
        stops = p[o + 17]!
      if (age >= life || (age >= stops && lie === 0)) {
        this.pieces.drop(i)
        continue
      }
      const t = Math.min(age, lands),
        size = p[o + 8]!
      at.set(
        p[o]! + p[o + 3]! * t,
        age < lands ? p[o + 1]! + p[o + 4]! * t - (GRAVITY * t * t) / 2 : p[o + 14]!,
        p[o + 2]! + p[o + 5]! * t,
      )
      if (age > lands && stops > lands) this.bounce(o, Math.min(age, stops) - lands)
      let s: number
      if (age < stops) {
        turn.setFromAxisAngle(
          axis.set(p[o + 9]!, p[o + 10]!, p[o + 11]),
          p[o + 12]! + p[o + 13]! * age,
        )
        // A spark shrinks to half as it burns out.
        s = ramp === undefined ? size : size * (1 - (0.5 * age) / life)
      } else {
        // Lying flat on the ground, turned the way it came down, shrinking away at the end.
        at.y += LIFT
        turn.setFromAxisAngle(up, p[o + 12]!)
        s = size * Math.min(1, (life - age) / SHRINK)
      }
      scale.set(s, s, s)
      mesh.setMatrixAt(i, matrix.compose(at, turn, scale))
      if (ramp !== undefined) mesh.setColorAt(i, along(ramp, age / life, tint))
      i++
    }
    this.pieces.upload()
  }

  /** Moves `at`, where the shard whose floats start at `o` landed, on through its bounces to `t` s after the landing. */
  private bounce(o: number, t: number): void {
    const p = this.pieces.data,
      vx = p[o + 3]!,
      vz = p[o + 5]!
    let left = t,
      run = 0,
      rise = bounceUp(p[o + 4]!, p[o + 15]!),
      kept = BOUNCE.along
    for (let b = this.flight.bounces ?? 0; b > 0; b--, rise *= BOUNCE.up, kept *= BOUNCE.along) {
      const hop = (2 * rise) / GRAVITY,
        on = Math.min(left, hop)
      run += kept * on
      left -= on
      if (on < hop) {
        at.y += rise * on - (GRAVITY * on * on) / 2
        break
      }
    }
    at.x += vx * run
    at.z += vz * run
    at.y += p[o + 18]! * Math.hypot(vx, vz) * run
  }
}
