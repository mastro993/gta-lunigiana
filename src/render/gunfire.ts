/**
 * What a shot shows (the sim's `Shot` events): a flash at the muzzle and a streak to where each bullet
 * ended, both gone within a tenth of a second, and there a mark. A wall keeps a dark hole for `FADE`
 * seconds, as the ground does, and gives off a puff of its dust; a vehicle and a train throw sparks.
 * Everything moves by sim time, so a shot hangs in the air while the game is paused. Host state for the page's life.
 *
 * @module render/gunfire
 */
import type { Descriptor } from "@typeonce/ritmo"
import { BoxGeometry, Color, type InstancedMesh, Matrix4, Quaternion, Vector3 } from "three"

import { GUN_CLASSES, GUNS } from "../sim/guns.ts"
import { type Shot, STEP } from "../sim/index.ts"
import type { Struck } from "../sim/map/struck.ts"
import type { Surface } from "../sim/map/surface.ts"
import type { Season } from "../sim/sky/leaves.ts"
import { thrownBy } from "./crash-debris.ts"
import { fireMaterial, fireShape, HOT, hot } from "./fire.ts"
import { glassMaterial, paint } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { isLong } from "./gun-in-hand.ts"
import { FADE } from "./marks.ts"
import { DRAW_ORDER } from "./order.ts"
import { PALETTE } from "./palette.ts"
import { Pool } from "./pool.ts"
import { type Flight, Shards } from "./shards.ts"
import { PUFF, type PuffLook, Smoke } from "./smoke.ts"

/** A Shot event. */
type ShotValue = Descriptor.Descriptor.Value<typeof Shot>

/** Sim seconds the flash and the streak last, and the cross over the crosshair after a hit. */
const FLASH = 0.05
const STREAK = 0.08
const STRUCK = 0.12
/** How far before the shooter the muzzle is drawn, m: arm's length and the gun's, a long one's; and how far to their right, the hand that holds it. */
const REACH = { short: 0.85, long: 1.3 } as const
const ASIDE = 0.3
/** The flash's length and width, and the streak's width, m. */
const FLASH_SIZE = { long: 0.34, wide: 0.13 } as const
const STREAK_WIDE = 0.05
/** A bullet hole's width, m: two texels on foot, and how far off the face it stands. */
const HOLE = 0.13
const PROUD = 0.03
/** As many of each at once: the newest hole takes the oldest's place. */
const MAX = { flashes: 16, streaks: 48, holes: 256, sparks: 96, dust: 48 } as const

const SPARKS = {
  speed: [2, 5],
  climb: [0.1, 1],
  spread: 1,
  life: [0.15, 0.35],
  lie: [0, 0],
  size: [0.04, 0.07],
  spin: [0, 0],
  ramp: [hot(PALETTE.marbleWhite), ...HOT],
} as const satisfies Flight
/** The puff a bullet knocks off a wall or the ground: small and quick. */
const DUST: PuffLook = {
  drift: [0.1, 0.4],
  rise: [0.2, 0.5],
  life: [0.4, 0.8],
  size: [0.1, 0.2],
  scatter: 0.05,
}

/** A beam and a chip 1 m along each side they have, along +x: a streak's length, a hole's depth. */
const beam = paint(new BoxGeometry(1, 1, 1).translate(0.5, 0, 0), 0xffffff)
const chip = paint(new BoxGeometry(0.2, 1, 1), 0xffffff)

const matrix = new Matrix4(),
  at = new Vector3(),
  way = new Vector3(),
  size = new Vector3(),
  turn = new Quaternion(),
  ahead = new Vector3(1, 0, 0),
  white = hot(PALETTE.marbleWhite),
  yellow = hot(PALETTE.signYellow),
  dark = new Color(PALETTE.outline)

/** Floats per flash, streak and hole: its point and the unit way it lies (three space), its length (m), and its birth (sim s). */
const STRIDE = 8
const BORN = 7

/** What a shot reads of the place it lands in: what a wall is part of, what the ground is, its drawn height (m a.s.l.), whether water stands over it and the season. */
export interface GunfireScene {
  readonly struck: (x: number, y: number) => Struck
  readonly surface: (x: number, y: number, z: number) => Surface
  readonly ground: (x: number, y: number, z: number) => number
  readonly flooded: (x: number, y: number, z: number) => boolean
  readonly season: Season
}

/** Every shot in the air, and the marks of those before. */
export class Gunfire {
  private readonly flashes = new Pool(
    fireShape,
    fireMaterial,
    MAX.flashes,
    STRIDE,
    DRAW_ORDER.sparks,
    BORN,
  )
  private readonly streaks = new Pool(
    beam,
    fireMaterial,
    MAX.streaks,
    STRIDE,
    DRAW_ORDER.sparks,
    BORN,
  )
  readonly holes = new Pool(chip, glassMaterial, MAX.holes, STRIDE, 0, BORN)
  readonly sparks: Shards
  readonly dust: Smoke
  /** When a bullet last struck a body, and the last moment drawn, sim s. */
  private hit = -Infinity
  private now = 0

  constructor(random: () => number = Math.random) {
    this.sparks = new Shards(SPARKS, random, MAX.sparks, fireShape, fireMaterial, DRAW_ORDER.sparks)
    this.dust = new Smoke(random, MAX.dust, true)
  }

  /** Every kind's mesh, for the scene. */
  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.holes.mesh, this.dust.mesh, this.sparks.mesh, this.streaks.mesh, this.flashes.mesh]
  }

  /** Whether a bullet struck someone or something that moves just now. */
  struck(): boolean {
    return this.now - this.hit < STRUCK
  }

  /** Draws `shot` in `scene`: one flash, and each bullet's streak and marks, through what it pierced too. */
  fired(shot: ShotValue, scene: GunfireScene): void {
    const born = shot.step * STEP.dt,
      reach = isLong(shot.gun) ? REACH.long : REACH.short
    // A launcher's round flies on, drawn by `Rockets`: only its flash is the shot's.
    const { launches } = GUN_CLASSES[GUNS[shot.gun].class]
    shot.rays.forEach(({ passed = [], ...ray }, i) => {
      const from = new Vector3(shot.x, yOf(shot.z), -shot.y),
        to = new Vector3(ray.x, yOf(ray.z), -ray.y),
        far = from.distanceTo(to)
      way.subVectors(to, from).normalize()
      // Nearer than the gun's own length, the bullet ends where it starts.
      const share = Math.min(1, far / reach),
        muzzle = from.addScaledVector(way, reach * share)
      muzzle.x -= way.z * ASIDE * share
      muzzle.z += way.x * ASIDE * share
      if (i === 0) this.lay(this.flashes, white, muzzle, way, FLASH_SIZE.long, born)
      if (launches) return
      way.subVectors(to, muzzle).normalize()
      this.lay(this.streaks, yellow, muzzle, way, muzzle.distanceTo(to), born)
      for (const end of [...passed, ray]) this.mark(shot, end, scene, born)
    })
  }

  /** What a bullet of `shot` leaves where it met `ray`'s end. */
  private mark(
    shot: ShotValue,
    ray: ShotValue["rays"][number],
    scene: GunfireScene,
    born: number,
  ): void {
    const to = new Vector3(ray.x, yOf(ray.z), -ray.y),
      back = Math.atan2(shot.y - ray.y, shot.x - ray.x)
    switch (ray.met) {
      case "wall": {
        const faces = ray.faces ?? back
        way.set(Math.cos(faces), 0, -Math.sin(faces))
        this.lay(this.holes, dark, to.addScaledVector(way, PROUD), way, HOLE, born)
        const { dust } = thrownBy(scene.struck(ray.x, ray.y), ray.x, ray.y, scene.season)
        if (dust !== undefined) this.puff(to, dust, born)
        break
      }
      case "ground":
        to.y = yOf(scene.ground(ray.x, ray.y, ray.z)) + PROUD
        this.lay(this.holes, dark, to, way.set(0, 1, 0), HOLE, born)
        // The water holds its bed down.
        if (!scene.flooded(ray.x, ray.y, ray.z))
          this.puff(to, PUFF[scene.surface(ray.x, ray.y, ray.z)].hex, born)
        break
      case "vehicle":
      case "train":
        this.hit = born
        this.sparks.add(5, to.x, to.y, to.z, () => to.y - 1, back, born)
        break
      case "person":
      case "animal":
        this.hit = born
        break
      case undefined:
    }
  }

  /** Moves everything to sim time `now` (s): the flash dies, the streak's tail runs after its head, the old holes go. */
  update(now: number): void {
    this.now = now
    this.sparks.update(now)
    this.dust.update(now)
    this.place(this.flashes, now, FLASH, (_, long) =>
      size.set(long, FLASH_SIZE.wide, FLASH_SIZE.wide),
    )
    this.place(this.streaks, now, STREAK, (u, long) => {
      at.addScaledVector(way, long * u)
      return size.set(long * (1 - u), STREAK_WIDE, STREAK_WIDE)
    })
    this.place(this.holes, now, FADE, (_, wide) => size.set(wide, wide, wide))
  }

  private puff(p: Vector3, hex: number, born: number): void {
    for (let n = 0; n < 2; n++) this.dust.puff(p.x, p.y, p.z, born, hex, DUST)
  }

  private lay(
    pool: Pool,
    tint: Color,
    p: Vector3,
    along: Vector3,
    long: number,
    born: number,
  ): void {
    const i = pool.take()
    pool.data.set([p.x, p.y, p.z, along.x, along.y, along.z, long, born], i * STRIDE)
    pool.mesh.setColorAt(i, tint)
  }

  /** Places each piece of `pool` younger than `life` s, as large as `shape` says `u` (0 to 1) of the way through it, and lets the others go. */
  private place(
    pool: Pool,
    now: number,
    life: number,
    shape: (u: number, long: number) => Vector3,
  ): void {
    if (pool.idle) return
    for (let i = 0; i < pool.mesh.count;) {
      const o = i * STRIDE,
        p = pool.data,
        u = Math.max(0, now - p[o + BORN]!) / life
      if (u >= 1) {
        pool.drop(i)
        continue
      }
      at.fromArray(p, o)
      way.fromArray(p, o + 3)
      const scale = shape(u, p[o + 6]!)
      pool.mesh.setMatrixAt(i++, matrix.compose(at, turn.setFromUnitVectors(ahead, way), scale))
    }
    pool.upload()
  }
}
