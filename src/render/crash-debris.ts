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
import { BoxGeometry, Color, type InstancedMesh } from "three"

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
import { fireMaterial, fireShape, HOT, hot } from "./fire.ts"
import { glassMaterial, paint } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { type Flight, type Ground, type Range, Shards } from "./shards.ts"
import { type PuffLook, Smoke } from "./smoke.ts"
import { treeSeason } from "./tree-species.ts"

/**
 * How hard a hit must be to throw anything, and to burst a face's glass, m/s (the Impact's closing
 * speed). `hard` lies past what traffic does to walls on its own: in two minutes round Monzone
 * station (`?seed=3`) AI cars brush the walls 129 times, none over 3 m/s, and throw nothing,
 * while a car driven into a wall at 8 m/s (29 km/h) does.
 */
export const CRASH = { hard: 7.5, glass: 10 } as const
/** Past `hard` by this much (m/s) a hit throws the most of every kind. */
const FULL = 12.5

/** One Impact event. */
type ImpactValue = Descriptor.Descriptor.Value<typeof Impact>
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
/** How high over a vehicle's centre of mass its windows' glass is, m. */
const WINDOWS = 0.45
/** A hedge's crown, m: how far its leaves come from the point struck. */
const HEDGE_REACH = 0.5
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
