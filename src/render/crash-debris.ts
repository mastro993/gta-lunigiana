/**
 * Crash debris: what a hard impact (the sim's Impact events) throws, by what was struck and how
 * hard. Metal on a wall, on rock or on another vehicle throws sparks from the point of contact; a
 * wall gives off dust in its colour; a tree sheds leaves in its crown's colour, a hedge in its
 * green; and a hit over `CRASH.glass` on a face with glass bursts it once, its shards falling to the
 * ground and lying there some seconds. A hit softer than `CRASH.hard`, as traffic brushing a house
 * wall, throws nothing, and a person or an animal struck throws nothing. Each kind is a pool of its
 * own whose oldest piece gives way to a new one when it is full, and every piece moves by sim time,
 * so the debris stands still while the game is paused. Host state for the page's life.
 *
 * @module render/crash-debris
 */
import type { Descriptor } from "@typeonce/ritmo"
import {
  BoxGeometry,
  type BufferGeometry,
  Color,
  type InstancedMesh,
  type Material,
  Matrix4,
  Quaternion,
  Vector3,
} from "three"

import type { Impact } from "../sim/index.ts"
import { crownOf, heightOf } from "../sim/map/index.ts"
import { ENCLOSURE_HEIGHTS } from "../sim/map/kinds.ts"
import type { Struck } from "../sim/map/struck.ts"
import type { Season } from "../sim/sky/leaves.ts"
import type { VehicleModel } from "../sim/vehicles.ts"
import { type Zone, zoneOf } from "../sim/zones.ts"
import { type LeafTree, Leaves, leafHex } from "./ambient-life/leaves.ts"
import { lookOf } from "./buildings/recipes.ts"
import { enclosureHex } from "./enclosures.ts"
import { along, fireMaterial, fireShape, HOT, hot } from "./fire.ts"
import { glassMaterial, paint } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { Pool } from "./pool.ts"
import { between, type PuffLook, Smoke } from "./smoke.ts"
import { treeSeason } from "./trees.ts"

/**
 * How hard a hit must be to throw anything, and to burst a face's glass, m/s (the Impact's closing
 * speed). `hard` started at 5 and was raised past what traffic does on its own: in two minutes
 * round Monzone station (`?seed=3`) AI cars touch house walls and each other 231 times, all but 4
 * under 5 m/s and none over 7.1, where a lane runs into a house corner; at 7.5 none of them throws
 * anything, while a car driven into a wall at 8 m/s (29 km/h) does.
 */
export const CRASH = { hard: 7.5, glass: 10 } as const
/** Past `hard` by this much (m/s) a hit throws the most of every kind. */
const FULL = 12.5

/** One Impact event. */
type ImpactValue = Descriptor.Descriptor.Value<typeof Impact>
/** A [min, max] range, drawn per piece. */
type Range = readonly [number, number]

/** How one kind of shard flies: thrown from a point within `spread` rad either way of its aim. */
interface Flight {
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

/** Sparks: hot specks thrown back off the contact, arcing down, white hot to red as they burn out within half a second. */
const SPARKS = {
  speed: [2.5, 7],
  climb: [0.1, 0.9],
  spread: 1.2,
  life: [0.25, 0.55],
  lie: [0, 0],
  size: [0.05, 0.1],
  spin: [0, 0],
  ramp: [hot(PALETTE.marbleWhite), ...HOT],
} as const satisfies Flight
/** Glass: pale shards bursting out of the face, falling to the ground and lying there for 6–10 s. */
export const GLASS = {
  speed: [2, 5],
  climb: [0.2, 1],
  spread: 1.5,
  lie: [6, 10],
  size: [0.16, 0.26],
  spin: [5, 14],
} as const satisfies Flight
/** Dust: puffs of the wall's colour rolling off it. */
const DUST: PuffLook = { drift: [0.3, 1], rise: [0.2, 0.6], life: [1.2, 2.4], size: [0.35, 0.8] }

/** How many of each a hit throws, from just past `CRASH.hard` (or `CRASH.glass`, for a face's glass) to `FULL` past it. */
const COUNT = {
  sparks: [10, 36],
  glass: [12, 24],
  dust: [5, 14],
  leaves: [8, 30],
} as const satisfies Record<string, Range>
/** Pieces of each kind at most: a pile-up's newest pieces take the oldest's places. */
const MAX = { sparks: 256, glass: 192, dust: 96, leaves: 96 } as const
/** The glass shards' two pale tints: a window's glass in the light. */
const GLASS_TINTS = [0.55, 0.75].map((by) =>
  new Color(PALETTE.windowGlass).lerp(new Color(PALETTE.marbleWhite), by).getHex(),
)
/** Over its last this many seconds on the ground a shard shrinks away. */
const SHRINK = 0.5
/** How far over the ground a lying shard is drawn, m: clear of the ground's own faces. */
const LIFT = 0.04
/** How high over a vehicle's centre of mass its windows' glass is, m. */
const WINDOWS = 0.45
/** A hedge's crown, m: how far its leaves come from the point struck. */
const HEDGE_REACH = 0.5
const GRAVITY = 9.81
/**
 * Times a shard's landing is found, each on the ground found where the time before came down: the
 * ground under a long throw is a slope's or a road ribbon's, not the contact's, and a shard lying on
 * the contact's ground sank into a rising road or floated over a falling one (14 of 42 under it).
 */
const LANDINGS = 3

/** The ground under three-space (x, z): its three y. */
type Ground = (x: number, z: number) => number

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

/** One kind of shard of every crash in view: one InstancedMesh, its live pieces packed at the front, the oldest giving way. */
class Shards {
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

/**
 * A shard of glass: a flat chip, 1 long, 0.8 wide and 0.15 thick, white (tinted per shard). Lying
 * on the ground under the 30° view its width shows at half, so the smallest (0.16 m, 2.6 texels
 * long) is still a texel deep; at 0.1 m and 0.7 wide most never drew.
 */
const glassShape = paint(new BoxGeometry(1, 0.15, 0.8), 0xffffff)

/** What a hard hit against what was `struck` throws besides glass: sparks, dust of a colour (sRGB hex), leaves from a crown. */
export interface Thrown {
  readonly sparks: boolean
  readonly dust?: number
  readonly leaves?: LeafTree
}

/** Barriers by what a car striking them throws: sparks off metal and stone, a wall's dust (a garden wall's and a hedge's own colours are their line's). */
const BARRIER = {
  guard_rail: { sparks: true },
  fence: { sparks: true },
  wall: { sparks: true },
  hedge: { sparks: false },
  city_wall: { sparks: true, dust: PALETTE.stoneMid },
  cliff: { sparks: true, dust: PALETTE.stoneGrey },
  breakwater: { sparks: true, dust: PALETTE.stoneGrey },
} as const satisfies Record<Extract<Struck, { kind: "barrier" }>["barrier"]["kind"], Thrown>
/** A bank's covers of bare stone, which spark and give off grey dust; any other bank is earth, which gives off its dust alone. */
const ROCK = new Set(["rock", "quarry", "scree"])

/**
 * What a hard hit at map (x, y) against what was `struck` there throws in `season`: a building or a
 * wall sparks and gives off dust in its colour, a fence or a guard rail sparks, rock sparks and
 * gives off grey dust, an earth bank its brown dust; a tree sheds leaves in its crown's colour
 * (none when it is bare, nor from a dead snag) and a hedge in its green.
 */
export const thrownBy = (struck: Struck, x: number, y: number, season: Season): Thrown => {
  switch (struck.kind) {
    case "building":
      return { sparks: true, dust: lookOf(struck.building).wallHex }
    case "bank":
      return ROCK.has(struck.cover)
        ? { sparks: true, dust: PALETTE.stoneGrey }
        : { sparks: false, dust: PALETTE.dirtTrack }
    case "barrier": {
      const { barrier } = struck
      if (barrier.kind === "wall") return { sparks: true, dust: enclosureHex("wall", barrier.pts) }
      if (barrier.kind !== "hedge") return BARRIER[barrier.kind]
      const hex = enclosureHex("hedge", barrier.pts)
      return {
        sparks: false,
        leaves: {
          x,
          y,
          ground: terrainY(x, y),
          height: barrier.height ?? ENCLOSURE_HEIGHTS.hedge,
          crown: HEDGE_REACH,
          hex,
          rate: 0,
        },
      }
    }
    case "tree": {
      const tree = treeSeason(struck.x, struck.y, struck.id),
        hex = tree === undefined ? undefined : leafHex(season, tree)
      if (hex === undefined) return { sparks: false }
      return {
        sparks: false,
        leaves: {
          x: struck.x,
          y: struck.y,
          ground: terrainY(struck.x, struck.y),
          height: heightOf(struck.size),
          crown: crownOf(struck.size),
          hex,
          rate: 0,
        },
      }
    }
  }
}

/** A vehicle as a crash reads it: its model, where it stands (map x, y and heading), its centre of mass's three y, and whether it has glass (a burnt-out shell has none). */
export interface CrashBody {
  readonly model: VehicleModel
  readonly x: number
  readonly y: number
  readonly angle: number
  readonly centre: number
  readonly glass: boolean
}

/** What a crash reads besides the hit: the vehicles by id, what a wall hit struck, the season, the wind (m/s), the player (map x, y) and the ground. */
export interface CrashScene {
  readonly body: (id: number) => CrashBody | undefined
  readonly struck: (x: number, y: number) => Struck
  readonly season: Season
  readonly wind: { readonly x: number; readonly y: number }
  readonly player: { readonly x: number; readonly y: number }
  /** What shows on top at map (x, y) on the level nearest three y `near` (the ground, or a road ribbon over it), three y. */
  readonly ground: (x: number, y: number, near: number) => number
}

/** The debris of every crash in view: sparks, glass, dust and leaves. */
export class CrashDebris {
  readonly sparks: Shards
  readonly glass: Shards
  readonly dust: Smoke
  readonly leaves: Leaves
  private readonly random: () => number
  /** Each vehicle's faces whose glass is gone: a face bursts once. */
  private readonly burst = new Map<number, Set<Zone>>()

  constructor(random: () => number = Math.random) {
    this.random = random
    this.sparks = new Shards(
      SPARKS,
      random,
      MAX.sparks,
      fireShape,
      fireMaterial,
      DRAW_ORDER.fireball,
    )
    // Lit like the cars it came off (shaded by the clouds, not snowed on), drawn over the road it lies on.
    this.glass = new Shards(GLASS, random, MAX.glass, glassShape, glassMaterial, 0)
    this.dust = new Smoke(random, MAX.dust, true)
    this.leaves = new Leaves(random, MAX.leaves, true)
  }

  /** Every kind's mesh, for the scene. */
  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.dust.mesh, this.leaves.mesh, this.glass.mesh, this.sparks.mesh]
  }

  /**
   * Throws what `hit` throws at sim time `now`, in `scene`: nothing from a person or an animal
   * struck, nor from a hit softer than `CRASH.hard`, nor from one whose vehicle is not drawn; else
   * sparks off another vehicle (or a train), what the wall struck throws (`thrownBy`), and, over
   * `CRASH.glass`, the glass of each face struck that still has it. A ground hit throws only glass;
   * a fence or a hedge the car broke through crushes its glass by the speed it cost it alone.
   */
  impact(hit: ImpactValue, scene: CrashScene, now: number): void {
    if (hit.hit === "person" || hit.hit === "animal" || hit.speed < CRASH.hard) return
    const car = scene.body(hit.car)
    if (car === undefined) return
    const ground: Ground = (gx, gz) => scene.ground(gx, -gz, car.centre),
      x = hit.x,
      y = car.centre,
      z = -hit.y,
      past = Math.min(1, (hit.speed - CRASH.hard) / FULL),
      count = ([low, high]: Range, u = past) => Math.round(low + (high - low) * u)
    // Back off the wall struck, toward the car; off another vehicle every way round.
    const back = hit.hit === "wall" ? Math.atan2(car.y - hit.y, car.x - hit.x) : undefined
    // What broke and let the car through crushes it by the speed it cost it, as the damage reads it.
    const crush = hit.broke?.lost ?? hit.speed
    if (crush >= CRASH.glass) {
      const u = Math.min(1, (crush - CRASH.glass) / FULL)
      for (const id of hit.other === undefined ? [hit.car] : [hit.car, hit.other]) {
        const body = id === hit.car ? car : scene.body(id)
        if (body === undefined || !body.glass) continue
        const zone = zoneOf(body.model, body, hit.x, hit.y, hit.face),
          gone = this.burst.get(id) ?? new Set<Zone>()
        if (zone === "under" || gone.has(zone)) continue
        this.burst.set(id, gone.add(zone))
        // Out of the face struck, away from the vehicle's centre; a wall throws it back.
        const out = back ?? Math.atan2(hit.y - body.y, hit.x - body.x)
        this.glass.add(
          count(COUNT.glass, u),
          x,
          body.centre + WINDOWS,
          z,
          ground,
          out,
          now,
          GLASS_TINTS,
        )
      }
    }
    if (hit.hit === "ground") return
    const thrown: Thrown =
      hit.hit === "wall"
        ? thrownBy(scene.struck(hit.x, hit.y), hit.x, hit.y, scene.season)
        : { sparks: true }
    if (thrown.sparks) this.sparks.add(count(COUNT.sparks), x, y, z, ground, back, now)
    if (thrown.dust !== undefined)
      for (let n = count(COUNT.dust); n > 0; n--) this.dust.puff(x, y, z, now, thrown.dust, DUST)
    if (thrown.leaves !== undefined)
      this.leaves.shed(thrown.leaves, count(COUNT.leaves), scene.wind, now, scene.player)
  }

  /** Forgets the glass of the vehicles `live` no longer holds (despawned: an id may come back as another vehicle). */
  keep(live: (id: number) => boolean): void {
    for (const id of this.burst.keys()) if (!live(id)) this.burst.delete(id)
  }

  /** Moves every piece to sim time `now` (s). */
  update(now: number): void {
    this.sparks.update(now)
    this.glass.update(now)
    this.dust.update(now)
    this.leaves.update(now)
  }
}
