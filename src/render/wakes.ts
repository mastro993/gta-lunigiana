/**
 * Wakes: what moving through water leaves on it. Behind a vehicle with the water over its wheels or a
 * swimmer, while it moves over the ground and through the water both faster than `LEAST`, foam trails
 * in a V that widens as it ages, with churned water down the middle, each fleck carried off by the
 * current and thinning to nothing. A vehicle going into the water fast throws up a splash where it
 * enters, once: drops that fly up and fall back and a ring of foam running outward. All of it lies on
 * the water's surface in the smoke's program, over the marks; what it covers mirrors nothing, as its
 * alpha covers the mirror share the water writes (`render/sky/water-shader`). Every preset draws it:
 * no graphics switch sets it. The effects host feeds it each frame (`DrawEffects`). It moves by sim
 * time, so it stands still while the game is paused. Host state for the page's life: nothing loads a
 * save in the browser.
 *
 * @module render/wakes
 */
import {
  Color,
  type InstancedMesh,
  Matrix4,
  OctahedronGeometry,
  PlaneGeometry,
  Quaternion,
  Vector3,
} from "three"

import type { WaterHere } from "../sim/water/rivers.ts"
import { paint } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { Pool } from "./pool.ts"
import { type Flight, Shards } from "./shards.ts"
import { between, puffMaterial } from "./smoke.ts"

/** Slower than this over the ground or through the water, m/s, nothing leaves a wake: a body held in a current or carried along by it. */
const LEAST = 0.5
/** A vehicle is in the water once it stands this far over its wheels' ground, m; less only wets its tyres. */
const AXLE = 0.15
/**
 * The V (TUNED by eye): its arms run outward at `spread` of the speed through the water, which opens it
 * 19° either side as a ship's (Kelvin's wedge), at most at `fastest` m/s.
 */
const ARMS = { spread: 0.34, fastest: 1.4, life: [2.2, 3.2], wide: 0.22 } as const
/** The churned water down the middle: flecks within `across` of the body's half width, `wide` of its width. */
const CHURN = { across: 0.6, life: [0.8, 1.5], wide: 0.2 } as const
/**
 * A splash: thrown by a vehicle entering water `deep` m over its wheels' ground or more, past any on a paved road (0.26 m at the
 * mean flow), at over `from` m/s, the most of it from `full`, by one that has been out of it for `dry` s, so one rocking on the
 * surface throws no second. `ring` flecks run outward; `drops` fly.
 */
const SPLASH = {
  deep: 0.3,
  from: 4,
  full: 12,
  dry: 1,
  ring: 24,
  out: [1.2, 2.8],
  life: [0.9, 1.6],
  wide: 0.45,
  churn: 16,
  drops: [72, 168],
} as const
/** How a splash's drops fly, gone as they fall back. */
const DROPS: Flight = {
  speed: [2.5, 6.5],
  climb: [0.9, 1.45],
  spread: Math.PI,
  lie: [0, 0],
  size: [0.07, 0.17],
  spin: [0, 0],
}
/** Over the water's level the foam lies, m: over the sea's and a river polygon's drawn surface (`render/water`'s OVER_BED). */
const LIFT = 0.09
/** Flecks of foam at most, and drops: about 20 wakes at once, and two splashes. */
const MAX = { foam: 640, drops: 336 } as const
/** A body not fed for this long (sim s) is forgotten: out of view, or gone. */
const FORGET = 1

/** Floats per fleck: where it was laid (three space), its velocity (m/s, x and z), birth and life (sim s), length, width (m) and yaw. */
const STRIDE = 10
const matrix = new Matrix4(),
  at = new Vector3(),
  turn = new Quaternion(),
  size = new Vector3(),
  up = new Vector3(0, 1, 0),
  foamed = new Color(PALETTE.foam)

/** A fleck's shape: a 1 m square lying flat. */
const fleckShape = paint(new PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 0xffffff)
const dropShape = paint(new OctahedronGeometry(1, 0), 0xffffff)
const dropMaterial = puffMaterial(0.7)
/** The foam's: pulled towards the camera in depth, farther than the water it lies on is, or the water hides it. */
const foamMaterial = puffMaterial(0.7)
foamMaterial.polygonOffset = true
foamMaterial.polygonOffsetFactor = -2
foamMaterial.polygonOffsetUnits = -4

/** A body that may be in the water this frame: a vehicle or a swimmer. */
export interface Mover {
  readonly id: number
  /** Map x, y and velocity (m/s; `vz` up). */
  readonly x: number
  readonly y: number
  readonly vx: number
  readonly vy: number
  readonly vz: number
  /** Map heading of its length (rad), and its length and width, m. */
  readonly angle: number
  readonly length: number
  readonly width: number
}

/** What is kept of a body from frame to frame: what it owes of its next flecks (0 to 1), whether it was in water deep enough to splash into, since when it has been out of it, and when it was last fed (sim s). */
interface Wet {
  owed: number
  deep: boolean
  since: number
  seen: number
}

/** The wakes and splashes of every body in view. */
export class Wakes {
  private readonly random: () => number
  private readonly foam: Pool
  private readonly drops: Shards
  private readonly bodies = new Map<number, Wet>()

  constructor(random: () => number = Math.random) {
    this.random = random
    this.foam = new Pool(fleckShape, foamMaterial, MAX.foam, STRIDE, DRAW_ORDER.wakes, 5)
    this.drops = new Shards(DROPS, random, MAX.drops, dropShape, dropMaterial, DRAW_ORDER.smoke)
  }

  /** The foam's mesh and the drops', for the scene. */
  get meshes(): readonly [InstancedMesh, InstancedMesh] {
    return [this.foam.mesh, this.drops.mesh]
  }

  /** A vehicle over `dt` s up to sim time `now` (s), in `water` over its wheels' ground (undefined: none there). */
  vehicle(body: Mover, water: WaterHere | undefined, now: number, dt: number): void {
    const deep = water !== undefined && water.depth >= SPLASH.deep,
      was = this.body(body.id, deep, now)
    if (deep && !was.deep && now - was.since >= SPLASH.dry) {
      const speed = Math.hypot(body.vx - water.vx, body.vy - water.vy, body.vz)
      if (speed > SPLASH.from) this.splash(body, water, speed, now)
    }
    if (!deep && was.deep) was.since = now
    was.deep = deep
    if (water !== undefined && water.depth >= AXLE) this.trail(body, water, was, now, dt)
  }

  /** A swimmer over `dt` s up to sim time `now` (s), in `water`. */
  swimmer(body: Mover, water: WaterHere, now: number, dt: number): void {
    this.trail(body, water, this.body(body.id, true, now), now, dt)
  }

  /** Moves the foam and the drops to sim time `now` (s). */
  update(now: number): void {
    for (const [id, { seen }] of this.bodies) if (now - seen > FORGET) this.bodies.delete(id)
    this.drops.update(now)
    if (this.foam.idle) return
    const { mesh, data: p } = this.foam
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE,
        age = Math.max(0, now - p[o + 5]!),
        left = 1 - age / p[o + 6]!
      if (left <= 0) {
        this.foam.drop(i)
        continue
      }
      at.set(p[o]! + p[o + 3]! * age, p[o + 1]!, p[o + 2]! + p[o + 4]! * age)
      turn.setFromAxisAngle(up, p[o + 9]!)
      // It thins slowly at first, then goes.
      mesh.setMatrixAt(
        i,
        matrix.compose(
          at,
          turn,
          size.set(p[o + 7]! * Math.sqrt(left), 1, p[o + 8]! * Math.sqrt(left)),
        ),
      )
      i++
    }
    this.foam.upload()
  }

  /** What is kept of body `id`, fed at `now`: one first seen in `deep` water did not enter it here, one first seen out of it may enter it at once. */
  private body(id: number, deep: boolean, now: number): Wet {
    let kept = this.bodies.get(id)
    if (kept === undefined)
      this.bodies.set(id, (kept = { owed: 0, deep, since: -Infinity, seen: now }))
    kept.seen = now
    return kept
  }

  /** The flecks `body` leaves over `dt` s: a pair of arms and a fleck of churn each step through the water, each where it was then. */
  private trail(body: Mover, water: WaterHere, kept: Wet, now: number, dt: number): void {
    const rx = body.vx - water.vx,
      ry = body.vy - water.vy,
      speed = Math.hypot(rx, ry)
    if (speed <= LEAST || Math.hypot(body.vx, body.vy) <= LEAST) return
    const step = 0.25 + body.width / 4,
      hx = rx / speed,
      hy = ry / speed,
      out = Math.min(ARMS.fastest, ARMS.spread * speed),
      // How far the body reaches along its way and to its sides: a car sliding sideways ploughs with its side.
      along = Math.abs(hx * Math.cos(body.angle) + hy * Math.sin(body.angle)),
      across = Math.sqrt(1 - Math.min(1, along * along)),
      ahead = (body.length * along + body.width * across) / 2,
      side = (body.width * along + body.length * across) / 2
    kept.owed += (speed * dt) / step
    for (; kept.owed >= 1; kept.owed--) {
      const ago = Math.min(dt, ((kept.owed - 1) * step) / speed),
        x = body.x - body.vx * ago,
        y = body.y - body.vy * ago,
        born = now - ago
      for (const hand of [1, -1]) {
        // `hand` 1 is the left of its way.
        const nx = -hy * hand,
          ny = hx * hand
        this.fleck(
          x + hx * ahead * 0.6 + nx * side,
          y + hy * ahead * 0.6 + ny * side,
          water,
          nx * out,
          ny * out,
          // Along the arm: back from the body and outward.
          Math.atan2(ny * out - hy * speed, nx * out - hx * speed),
          step * 1.1,
          ARMS.wide,
          ARMS.life,
          born,
        )
      }
      const off = (2 * this.random() - 1) * side * CHURN.across
      this.fleck(
        x - hx * ahead - hy * off,
        y - hy * ahead + hx * off,
        water,
        0,
        0,
        Math.atan2(hy, hx),
        step * 0.9,
        CHURN.wide * (0.5 + this.random()),
        CHURN.life,
        born,
      )
    }
  }

  /** A fleck of foam laid on `water` at map (x, y) at sim time `born` (s), running at (vx, vy) m/s over it and carried by its current, `angle` (map) along its length. */
  private fleck(
    x: number,
    y: number,
    water: WaterHere,
    vx: number,
    vy: number,
    angle: number,
    length: number,
    width: number,
    life: readonly [number, number],
    born: number,
  ): void {
    const i = this.foam.take()
    this.foam.data.set(
      [
        x,
        yOf(water.level) + LIFT,
        -y,
        vx + water.vx,
        -(vy + water.vy),
        born,
        between(this.random, life),
        length,
        width,
        angle,
      ],
      i * STRIDE,
    )
    this.foam.mesh.setColorAt(i, foamed)
  }

  /** The splash of `body` entering `water` at `speed` m/s. */
  private splash(body: Mover, water: WaterHere, speed: number, now: number): void {
    const hard = Math.min(1, (speed - SPLASH.from) / (SPLASH.full - SPLASH.from)),
      c = Math.cos(body.angle),
      s = Math.sin(body.angle),
      y = yOf(water.level),
      drops = Math.round(
        (SPLASH.drops[0] + (SPLASH.drops[1] - SPLASH.drops[0]) * hard) / SPLASH.ring,
      )
    for (let n = 0; n < SPLASH.ring; n++) {
      // Round the body's outline, as an ellipse.
      const round = ((n + this.random()) / SPLASH.ring) * 2 * Math.PI,
        f = (Math.cos(round) * body.length) / 2,
        l = (Math.sin(round) * body.width) / 2,
        px = body.x + f * c - l * s,
        py = body.y + f * s + l * c,
        away = Math.atan2(py - body.y, px - body.x),
        out = between(this.random, SPLASH.out) * (0.6 + 0.4 * hard)
      this.fleck(
        px,
        py,
        water,
        Math.cos(away) * out,
        Math.sin(away) * out,
        away + Math.PI / 2,
        1.1,
        SPLASH.wide,
        SPLASH.life,
        now,
      )
      this.drops.add(drops, px, y, -py, () => y, away, now, [PALETTE.foam])
    }
    // The water it went into, white for a while.
    for (let n = 0; n < SPLASH.churn; n++) {
      const f = (this.random() - 0.5) * body.length * 1.2,
        l = (this.random() - 0.5) * body.width * 1.6
      this.fleck(
        body.x + f * c - l * s,
        body.y + f * s + l * c,
        water,
        0,
        0,
        this.random() * Math.PI,
        0.9,
        SPLASH.wide,
        ARMS.life,
        now,
      )
    }
  }
}
