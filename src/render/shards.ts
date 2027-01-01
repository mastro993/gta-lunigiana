/**
 * Shards: small pieces thrown through the air that arc down under gravity onto the ground they come
 * down on, lie there for a time or are gone at once (a crash's sparks and glass, `render/crash-debris`;
 * a splash's drops, `render/wakes`). Each kind is one `Pool` whose oldest piece gives way to a new one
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
/**
 * Times a shard's landing is found, each on the ground found where the time before came down: the
 * ground under a long throw is a slope's or a road ribbon's, not the contact's, and a shard lying on
 * the contact's ground sank into a rising road or floated over a falling one (14 of 42 under it).
 */
const LANDINGS = 3

/** The ground under three-space (x, z): its three y. */
export type Ground = (x: number, z: number) => number

/** Floats per shard: launch point (three space), velocity (m/s), birth and life (sim s), size (m), spin axis, angle and rate, floor (three y), landing and lying times (s). */
const STRIDE = 17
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
   * `ground` where it lands (never over its launch), aimed along map heading `aim` (rad; undefined:
   * every way round), shard i tinted `tints[i % tints.length]` (sRGB hex) when the flight has no ramp.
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
  ): void {
    const r = this.random,
      flight = this.flight,
      foot = Math.min(ground(x, z), y)
    for (let n = 0; n < count; n++) {
      const i = this.pieces.take()
      const heading = aim === undefined ? r() * 2 * Math.PI : aim + (2 * r() - 1) * flight.spread,
        climb = between(r, flight.climb),
        speed = between(r, flight.speed)
      const flat = Math.cos(climb) * speed,
        vx = Math.cos(heading) * flat,
        vy = Math.sin(climb) * speed,
        vz = -Math.sin(heading) * flat,
        fly = (on: number) => (vy + Math.sqrt(vy * vy + 2 * GRAVITY * (y - on))) / GRAVITY,
        lie = between(r, flight.lie),
        tilt = 2 * r() - 1,
        round = r() * 2 * Math.PI,
        across = Math.sqrt(1 - tilt * tilt)
      let floor = foot
      for (let pass = 0; pass < LANDINGS; pass++) {
        const t = fly(floor)
        floor = Math.min(ground(x + vx * t, z + vz * t), y)
      }
      const lands = fly(floor)
      this.pieces.data.set(
        [
          x,
          y,
          z,
          vx,
          vy,
          vz,
          born,
          flight.life === undefined ? lands + lie : Math.min(between(r, flight.life), lands + lie),
          between(r, flight.size),
          across * Math.cos(round),
          tilt,
          across * Math.sin(round),
          r() * 2 * Math.PI,
          between(r, flight.spin),
          floor,
          lands,
          lie,
        ],
        i * STRIDE,
      )
      if (flight.ramp === undefined)
        this.pieces.mesh.setColorAt(i, tint.setHex(tints[n % tints.length]!))
    }
  }

  /** Moves every shard to sim time `now` (s): flying and falling, then lying flat where it landed; burnt out, landed with no time to lie, or done lying, it goes. */
  update(now: number): void {
    if (this.pieces.idle) return
    const { mesh, data: p } = this.pieces,
      { ramp } = this.flight
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE,
        age = Math.max(0, now - p[o + 6]!),
        life = p[o + 7]!,
        lands = p[o + 15]!,
        lie = p[o + 16]!
      if (age >= life || (age >= lands && lie === 0)) {
        this.pieces.drop(i)
        continue
      }
      const t = Math.min(age, lands),
        size = p[o + 8]!
      at.set(
        p[o]! + p[o + 3]! * t,
        Math.max(p[o + 14]!, p[o + 1]! + p[o + 4]! * t - (GRAVITY * t * t) / 2),
        p[o + 2]! + p[o + 5]! * t,
      )
      let s: number
      if (age < lands) {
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
}
