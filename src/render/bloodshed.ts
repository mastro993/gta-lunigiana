/**
 * What a bullet that hits a person or an animal leaves (the sim's `Shot` events): a spray thrown on
 * along the bullet's way, splats on a wall within `BEHIND` m behind them, and, from a person who runs on,
 * a drop on the ground at each step for a while. Splats and drops last `FADE` seconds of sim time, and
 * the rain washes them out faster; the pool under the dead is their node's (`render/blood`). Host
 * state for the page's life.
 *
 * @module render/bloodshed
 */
import type { Descriptor } from "@typeonce/ritmo"
import {
  CircleGeometry,
  Color,
  type InstancedMesh,
  Matrix4,
  OctahedronGeometry,
  Quaternion,
  Vector3,
} from "three"

import { type Shot, STEP } from "../sim/index.ts"
import { type Flying, MUZZLE, type WallPoint } from "../sim/shots.ts"
import { glassMaterial, paint } from "./geometry.ts"
import { yOf, zOf } from "./ground.ts"
import { FADE } from "./marks.ts"
import { PALETTE } from "./palette.ts"
import { type PersonNode, type Stride, strideOf } from "./people.ts"
import { Pool } from "./pool.ts"
import { type Flight, Shards } from "./shards.ts"
import { between } from "./smoke.ts"

/** How far short of a body's far side its blood leaves it, m: short of a wall they lean on too. */
const SHORT = 0.1
/** How far behind the victim's middle a wall still catches the blood, m. */
const BEHIND = 2
/** Splats thrown at the wall by a hit, and how far off the bullet's way they fly: to either side (rad) and up or down (m a metre). */
const THROWN = { count: 7, aside: 0.3, climb: [-0.35, 0.2] } as const
/** A splat's and a drop's radius, m. */
const SPLAT = [0.05, 0.16] as const
const DROP = [0.1, 0.18] as const
/** How long someone hurt goes on dropping blood, sim s, and how far to either side of them it falls, m (TUNED). */
const BLEEDS = 20
const ASIDE = 0.2
/** How far apart the ground's height is read for its slope, m. */
const SLOPE = 0.25
/** How many more seconds a mark ages in one for each mm/h of rain (TUNED): the game's rain, 2 mm/h, washes it out in 30 s, its storm, 5 mm/h, in 17. */
const WASH = 0.5
/** Over its last this share of its life a mark shrinks away. */
const SHRINK = 0.25
/** How far off its wall or the ground a mark lies, m. */
const PROUD = 0.03
/** As many of each at once: the newest takes the oldest's place. */
const MAX = { spray: 128, marks: 384 } as const
/** Drops of the spray a bullet throws. */
const SPRAYED = 12

const SPRAY = {
  speed: [1.5, 5],
  climb: [-0.1, 0.7],
  spread: 0.35,
  lie: [0.5, 1.5],
  size: [0.05, 0.1],
  spin: [0, 6],
} as const satisfies Flight

/** A splat 1 m in radius facing +x, its outline ragged by a fixed pattern: each is turned its own way. */
const splat = (() => {
  const shape = new CircleGeometry(1, 9),
    p = shape.getAttribute("position")
  ;[1, 0.6, 0.85, 0.5, 1, 0.7, 0.55, 0.95, 0.65, 1].forEach((r, i) =>
    p.setXY(i + 1, p.getX(i + 1) * r, p.getY(i + 1) * r),
  )
  return paint(shape.rotateY(Math.PI / 2), 0xffffff)
})()
const drop = paint(new OctahedronGeometry(1, 0), 0xffffff)

const matrix = new Matrix4(),
  at = new Vector3(),
  way = new Vector3(),
  size = new Vector3(),
  turn = new Quaternion(),
  roll = new Quaternion(),
  ahead = new Vector3(1, 0, 0),
  red = new Color(PALETTE.blood)

/** Floats per mark: its point and the unit way it faces (three space), its radius (m), its turn (rad) and its birth on the washed clock (s). */
const STRIDE = 9
const BORN = 8

/** What the blood reads of the place it falls in: the wall that catches what flies so, the ground's drawn height nearest a level (m a.s.l.) and whether water stands over it. */
export interface BloodScene {
  readonly behind: (way: Flying) => WallPoint | undefined
  readonly ground: (x: number, y: number, z: number) => number
  readonly flooded: (x: number, y: number, z: number) => boolean
}

/** All the blood the bullets have spilt, but for the pools under the dead. */
export class Bloodshed {
  readonly spray: Shards
  readonly marks = new Pool(splat, glassMaterial, MAX.marks, STRIDE, 0, BORN)
  private readonly random: () => number
  /** Each person hit while they bleed: until when (sim s), and their stride as last seen. */
  private readonly hurt = new Map<number, { readonly until: number; stride?: Stride | undefined }>()
  /** The last moment drawn, sim s, and the marks' own clock, which the rain runs faster. */
  private now = 0
  private washed = 0

  constructor(random: () => number = Math.random) {
    this.random = random
    this.spray = new Shards(SPRAY, random, MAX.spray, drop, glassMaterial, 0)
    this.marks.mesh.receiveShadow = true
  }

  /** Every kind's mesh, for the scene. */
  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.marks.mesh, this.spray.mesh]
  }

  /** Sheds the blood of whoever `shot` hit in `scene`. */
  shed(shot: Descriptor.Descriptor.Value<typeof Shot>, scene: BloodScene): void {
    const born = shot.step * STEP.dt
    for (const ray of shot.rays) {
      if (ray.met !== "person" && ray.met !== "animal") continue
      if (ray.met === "person" && ray.who !== undefined)
        this.hurt.set(ray.who, { until: born + BLEEDS })
      const angle = Math.atan2(ray.y - shot.y, ray.x - shot.x),
        through = ray.through ?? 0,
        out = Math.max(0, through - SHORT)
      this.spray.add(
        SPRAYED,
        ray.x + out * Math.cos(angle),
        yOf(ray.z),
        -ray.y - out * Math.sin(angle),
        (x, z) => yOf(scene.ground(x, -z, ray.z - MUZZLE)),
        angle,
        born,
        [PALETTE.blood],
      )
      for (let n = 0; n < THROWN.count; n++) {
        const wall = scene.behind({
          x: ray.x,
          y: ray.y,
          z: ray.z - MUZZLE,
          angle: angle + (2 * this.random() - 1) * THROWN.aside,
          climb: between(this.random, THROWN.climb),
          range: through / 2 + BEHIND,
        })
        if (wall === undefined) continue
        const wide = between(this.random, SPLAT)
        way.set(Math.cos(wall.faces), 0, -Math.sin(wall.faces))
        // What would fly over a low wall lands under its top.
        this.lay(at.set(wall.x, yOf(Math.min(wall.z, wall.top - wide)), -wall.y), wide)
      }
    }
  }

  /** The drop person `id` of `node`, as placed this frame at sim time `now` (s), leaves at a running step while they bleed: none once dead or in the water. */
  person(id: number, node: PersonNode, scene: BloodScene, now: number): void {
    const wound = this.hurt.get(id)
    if (wound === undefined) return
    if (now > wound.until || node.dead) {
      this.hurt.delete(id)
      return
    }
    const stride = node.visible && !node.wet ? strideOf(node) : undefined,
      last = wound.stride
    wound.stride = stride
    if (stride?.gait !== "run" || last?.gait !== "run" || stride.steps === last.steps) return
    const off = (2 * this.random() - 1) * ASIDE,
      x = node.position.x + off * Math.sin(node.rotation.y),
      y = -node.position.z + off * Math.cos(node.rotation.y),
      z = scene.ground(x, y, zOf(node.position.y))
    if (scene.flooded(x, y, z)) return
    // Facing off the ground as it slopes there; steeper than 45° it is no slope but an edge, as a bridge's.
    const east = scene.ground(x + SLOPE, y, z) - z,
      north = scene.ground(x, y + SLOPE, z) - z
    if (Math.max(Math.abs(east), Math.abs(north)) > SLOPE) return
    way.set(-east, SLOPE, north).normalize()
    this.lay(at.set(x, yOf(z), -y), between(this.random, DROP))
  }

  /** Moves everything to sim time `now` (s) under `rain` mm/h: the spray flies and lands, the old marks go. */
  update(now: number, rain: number): void {
    this.washed += Math.max(0, now - this.now) * (1 + rain * WASH)
    this.now = now
    this.spray.update(now)
    const { marks } = this
    if (marks.idle) return
    for (let i = 0; i < marks.mesh.count;) {
      const o = i * STRIDE,
        p = marks.data,
        left = 1 - (this.washed - p[o + BORN]!) / FADE
      if (left <= 0) {
        marks.drop(i)
        continue
      }
      const wide = p[o + 6]! * Math.min(1, left / SHRINK)
      turn
        .setFromUnitVectors(ahead, way.fromArray(p, o + 3))
        .multiply(roll.setFromAxisAngle(ahead, p[o + 7]!))
      marks.mesh.setMatrixAt(
        i++,
        matrix.compose(at.fromArray(p, o), turn, size.set(wide, wide, wide)),
      )
    }
    marks.upload()
  }

  /** A mark `wide` m in radius at `at`, facing `way`. */
  private lay(p: Vector3, wide: number): void {
    const i = this.marks.take()
    p.addScaledVector(way, PROUD)
    this.marks.data.set(
      [p.x, p.y, p.z, way.x, way.y, way.z, wide, this.random() * 2 * Math.PI, this.washed],
      i * STRIDE,
    )
    this.marks.mesh.setColorAt(i, red)
  }
}
