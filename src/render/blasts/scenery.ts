/**
 * What a blast does to the light things round it, as it is drawn: the crowns and the grass are
 * thrown away from it (`render/sky/shoves`), the trees shed leaves in their season's colour, a fence
 * it takes flies off in rails and lumps of its kerb and a hedge in leaves. What it takes, the sim
 * says (src/sim/felling.ts); the trees it fells fall in render/felled. Host state for the page's life.
 *
 * @module render/blasts/scenery
 */
import { BoxGeometry, type InstancedMesh } from "three"

import { segT } from "../../sim/collide.ts"
import { treesIn, WALL, type Wall } from "../../sim/map/index.ts"
import type { Season } from "../../sim/sky/leaves.ts"
import { Leaves } from "../ambient-life/leaves.ts"
import { thrownBy } from "../crash-debris.ts"
import { actorMaterial, paint } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { type Flight, type Ground, Shards } from "../shards.ts"
import { shove } from "../sky/shoves.ts"

/** A fence's rails and posts, and lumps of its kerb, thrown off the blast and lying where they stop. */
const FLUNG = {
  speed: [5, 12],
  climb: [0.35, 1.1],
  spread: 0.5,
  spin: [3, 10],
  bounces: 1,
  lie: [9, 16],
} as const
const RAILS = { ...FLUNG, size: [0.7, 1.7] } as const satisfies Flight
const LUMPS = { ...FLUNG, size: [0.15, 0.4] } as const satisfies Flight
/** Rails and lumps for each metre of fence, and leaves for each of hedge. */
const PER_METRE = { rails: 1.4, lumps: 2, leaves: 6 } as const
/** Trees within this far of the blast shed leaves, m, and how many each at most, right by it. */
const SHEDS = { within: 15, leaves: 46 } as const
/** Pieces of each kind at most: a later blast's take the oldest's places. */
const MAX = { rails: 96, lumps: 128, leaves: 384 } as const

const railShape = paint(new BoxGeometry(1, 0.1, 0.07), 0xffffff),
  lumpShape = paint(new BoxGeometry(1, 0.7, 0.8), 0xffffff)

/** A blast, as it meets what stands round it: map x, y, the ground round it, the season and the wind (m/s, map). */
interface Gust {
  readonly x: number
  readonly y: number
  readonly ground: Ground
  readonly season: Season
  readonly wind: { readonly x: number; readonly y: number }
  /** How far it takes the fences and hedges, m: 0 when it took none. */
  readonly takes: number
  /** The trees already down before it, by id. */
  readonly down: ReadonlySet<number>
  /** The drive walls round it that stood until it. */
  readonly walls: ReadonlyArray<Wall>
  readonly player: { readonly x: number; readonly y: number }
}

/** The pieces and leaves of every blast in view. */
export class Scenery {
  private readonly rails: Shards
  private readonly lumps: Shards
  private readonly leaves: Leaves

  constructor(random: () => number = Math.random) {
    this.rails = new Shards(RAILS, random, MAX.rails, railShape, actorMaterial, 0)
    this.lumps = new Shards(LUMPS, random, MAX.lumps, lumpShape, actorMaterial, 0)
    this.leaves = new Leaves(random, MAX.leaves, true)
  }

  get meshes(): ReadonlyArray<InstancedMesh> {
    return [this.rails.mesh, this.lumps.mesh, this.leaves.mesh]
  }

  /** What the blast `gust` throws at sim time `now` (s). */
  hit({ x, y, ground, season, wind, takes, down, walls, player }: Gust, now: number): void {
    shove(x, -y, now)
    const { within } = SHEDS
    treesIn(x - within, y - within, x + within, y + within, (tx, ty, size, id) => {
      if (down.has(id)) return
      const near = 1 - Math.hypot(tx - x, ty - y) / within,
        { leaves } = thrownBy({ kind: "tree", x: tx, y: ty, size, id }, tx, ty, season)
      if (near > 0 && leaves !== undefined)
        this.leaves.shed(leaves, Math.ceil(SHEDS.leaves * near), wind, now, player)
    })
    for (const { ax, ay, bx, by, flags } of walls) {
      const hedge = (flags & WALL.hedge) !== 0
      if (!hedge && (flags & WALL.fence) === 0) continue
      const length = Math.hypot(bx - ax, by - ay),
        // The half metre steps along it that the blast takes.
        steps = Math.max(1, Math.round(2 * length)),
        nearest = segT(x, y, ax, ay, bx, by)
      if (Math.hypot(ax + (bx - ax) * nearest - x, ay + (by - ay) * nearest - y) >= takes) continue
      let taken = 0
      for (let k = 0; k < steps; k++) {
        const t = (k + 0.5) / steps,
          px = ax + (bx - ax) * t,
          py = ay + (by - ay) * t
        if (Math.hypot(px - x, py - y) >= takes) continue
        taken += length / steps
        const foot = terrainY(px, py),
          away = Math.atan2(py - y, px - x),
          due = (perMetre: number) =>
            Math.floor(taken * perMetre) - Math.floor((taken - length / steps) * perMetre)
        if (hedge)
          this.leaves.shed(
            { x: px, y: py, ground: foot, height: 1.4, crown: 0.5, hex: PALETTE.forest, rate: 0 },
            due(PER_METRE.leaves),
            wind,
            now,
            player,
          )
        else {
          this.rails.add(due(PER_METRE.rails), px, foot + 0.9, -py, ground, away, now, [
            PALETTE.railingIron,
          ])
          this.lumps.add(due(PER_METRE.lumps), px, foot + 0.3, -py, ground, away, now, [
            PALETTE.concrete,
            PALETTE.stoneLight,
          ])
        }
      }
    }
  }

  /** Moves everything to sim time `now` (s). */
  update(now: number): void {
    this.rails.update(now)
    this.lumps.update(now)
    this.leaves.update(now)
  }
}
