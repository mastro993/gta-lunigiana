/**
 * Falling leaves (the graphics settings' Ambient life): the broadleaf trees round the player give
 * off their autumn leaves from each tree's colouring day to its leaf fall, more as the fall nears
 * and in a gust, and a marcescent oak a tenth as many of its dead ones from its fall to its
 * leaf-out (`leafRate`, the days as `leavesOf` meets them in sim/sky/leaves). A leaf is one small
 * quad of its tree's colour in a pool of its own in the smoke's program: it flutters down
 * drifting with the wind, lies on the ground under it for a few seconds and shrinks away, all by
 * sim time, so it hangs still while the game is paused. Host state for the page's life.
 *
 * @module render/ambient-life/leaves
 */
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  type InstancedMesh,
  Matrix4,
  MeshLambertMaterial,
  Quaternion,
  Vector3,
} from "three"

import { crownOf, heightOf, treesIn } from "../../sim/map/index.ts"
import { leavesOf, type Season, type Seasonal, seasonal, since } from "../../sim/sky/leaves.ts"
import { drawnY, terrainY } from "../ground.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import { Pool } from "../pool.ts"
import { weatherMaterial } from "../sky/surface.ts"
import { type TreeSeason, treeSeason } from "../trees.ts"

/** How far from the player a tree's leaves fall, m. */
export const LEAF_REACH = 40
/** Leaves in the air or on the ground at most: when the pool is full, a tree's next leaf waits. */
const LEAVES = 128
/**
 * How many leaves a tree gives off (TUNED on the previews): `peak` a second on its fall day, `first`
 * of that on its colouring day, rising straight between; a marcescent oak in its dead leaves `dead`
 * of the mean between them.
 */
const RATE = { peak: 0.1, first: 0.15, dead: 0.1 } as const
/**
 * The wind's part (TUNED): each m/s at the focus adds `perMs` to the rate at a gust's peak, the
 * gusts rolling downwind `wave` m long at `omega` rad/s, the crowns' first gust's.
 */
const GUST = { perMs: 0.25, wave: 40, omega: 1.7 } as const
/**
 * How a leaf falls (TUNED): at about `fall` m/s, drifting `drift` of the wind's speed, swinging `swing` m
 * either way at `beat` rad/s and tumbling at `spin` rad/s; it lies `rest` s on the ground, `lift` m
 * over it, then shrinks away over `shrink` s. Each a [min, max] range drawn per leaf.
 */
const FALL = {
  fall: [0.8, 1.4],
  drift: 0.6,
  swing: [0.15, 0.4],
  beat: [2, 4],
  spin: [3, 7],
  rest: 3,
  lift: 0.03,
  shrink: 0.5,
} as const
/**
 * A leaf's size, m along and across, drawn × 0.8–1.2 (TUNED: about twice a chestnut's 15–25 cm, so
 * one reads as 2–3 texels at the 5–8 texels a metre the view draws).
 */
const SIZE = { long: 0.4, wide: 0.25 } as const
/** Spawns a frame stands for at most, s: a stalled tab does not dump a shower. */
const LONGEST = 0.25

/** Each falling kind's autumn colour, as its crown's (render/sky/season); a marcescent oak's dead leaves `oakDead`. */
const AUTUMN = {
  beech: PALETTE.autumnBeech,
  broadleaf: PALETTE.autumnBroadleaf,
  oak: PALETTE.autumnOak,
  poplar: PALETTE.autumnPoplar,
  willow: PALETTE.autumnWillow,
} as const satisfies Record<Seasonal, number>

/**
 * Leaves a second the tree gives off in `season`, before the wind: none from an evergreen; in
 * leaf (`leavesOf`), none before its colouring day, then from `first` of the peak rising to all of
 * it at its fall; out of leaf, none, but a marcescent oak in its dead leaves (from its fall to its
 * leaf-out) `dead` of the mean between them.
 */
export const leafRate = (season: Season, tree: TreeSeason): number => {
  const { kind, phase, draw } = tree
  if (!seasonal(kind)) return 0
  const crown = leavesOf(season, kind, phase, draw, tree.marcescent)
  if (crown === "bare") return 0
  if (crown === "dead") return (RATE.dead * RATE.peak * (1 + RATE.first)) / 2
  const colour = since(season.colour, phase, draw),
    fall = since(season.fall, phase, draw)
  if (colour < 0) return 0
  const u = Math.min(1, colour / (colour - fall))
  return RATE.peak * (RATE.first + (1 - RATE.first) * u)
}

/** A tree giving off leaves now: its trunk (map x, y), its ground (render y), its height and crown's radius (m), its leaves' colour and rate (a second, before the wind). */
export interface LeafTree {
  readonly x: number
  readonly y: number
  readonly ground: number
  readonly height: number
  readonly crown: number
  readonly hex: number
  readonly rate: number
}

/** Scratch: the trees a query found, (x, y, size, id) each, read after it (a tree's season reads its tile). */
const found: Array<number> = []

/**
 * The trees within `reach` m of (x, y) (their tiles in memory) giving off leaves in `season`,
 * each its leaves' colour and rate (`leafRate`). `seasons` keeps each tree's season by id (null:
 * a snag) for the next call; trees no longer near are dropped from it.
 */
export const leafTrees = (
  x: number,
  y: number,
  season: Season,
  seasons: Map<number, TreeSeason | null>,
  reach = LEAF_REACH,
): Array<LeafTree> => {
  found.length = 0
  treesIn(x - reach, y - reach, x + reach, y + reach, (tx, ty, size, id) => {
    if (Math.hypot(tx - x, ty - y) <= reach) found.push(tx, ty, size, id)
  })
  const out: Array<LeafTree> = [],
    near = new Set<number>()
  for (let k = 0; k < found.length; k += 4) {
    const tx = found[k]!,
      ty = found[k + 1]!,
      size = found[k + 2]!,
      id = found[k + 3]!
    near.add(id)
    let tree = seasons.get(id)
    if (tree === undefined) seasons.set(id, (tree = treeSeason(tx, ty, id) ?? null))
    if (tree === null || !seasonal(tree.kind)) continue
    const rate = leafRate(season, tree)
    if (rate <= 0) continue
    const dead = leavesOf(season, tree.kind, tree.phase, tree.draw, tree.marcescent) === "dead"
    out.push({
      x: tx,
      y: ty,
      ground: terrainY(tx, ty),
      height: heightOf(size),
      crown: crownOf(size),
      hex: dead ? PALETTE.oakDead : AUTUMN[tree.kind],
      rate,
    })
  }
  for (const id of seasons.keys()) if (!near.has(id)) seasons.delete(id)
  return out
}

/** A leaf: a quad lying in the x-z plane, `SIZE` long along x, drawn on both faces, white (tinted per leaf). */
const leafShape = (): BufferGeometry => {
  const l = SIZE.long / 2,
    w = SIZE.wide / 2
  const up = [-l, 0, -w, -l, 0, w, l, 0, w, -l, 0, -w, l, 0, w, l, 0, -w]
  // The underside: the same corners, wound the other way.
  const down = [-l, 0, -w, l, 0, w, -l, 0, w, -l, 0, -w, l, 0, -w, l, 0, w]
  const normal = Array.from({ length: 12 }, (_, k) => [0, k < 6 ? 1 : -1, 0]).flat()
  return new BufferGeometry()
    .setAttribute("position", new Float32BufferAttribute([...up, ...down], 3))
    .setAttribute("normal", new Float32BufferAttribute(normal, 3))
    .setAttribute("color", new Float32BufferAttribute(new Float32Array(36).fill(1), 3))
}

/**
 * The leaves' material: the smoke's (`render/smoke`), lit by the actor variant (cloud shadows, no
 * snow), transparent and writing no depth, so the outlines leave a leaf in the air alone, but
 * opaque to the eye. Its program is the smoke's: nothing new compiles.
 */
const material = weatherMaterial(
  new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
  }),
  "actor",
)

/**
 * Where each of a leaf's floats sits in its slot: its spawn (three space: x, the height it falls
 * from, z), its drift (m/s, three x and z), the height it lies at, its birth (sim s), the age it
 * lands at (s), its swing (m) and beat (rad/s), its tumble's axis (three floats, a unit vector) and rate (rad/s),
 * its yaw lying down, its size (× `SIZE`) and its swing's phase (rad).
 */
const F = {
  x: 0,
  from: 1,
  z: 2,
  vx: 3,
  vz: 4,
  lie: 5,
  born: 6,
  lands: 7,
  swing: 8,
  beat: 9,
  axis: 10,
  spin: 13,
  yaw: 14,
  size: 15,
  phase: 16,
} as const
/** Floats per leaf. */
const STRIDE = 17

const matrix = new Matrix4(),
  at = new Vector3(),
  axis = new Vector3(),
  turn = new Quaternion(),
  scale = new Vector3(),
  up = new Vector3(0, 1, 0),
  tint = new Color()

/** A draw from `random` in [min, max). */
const between = (random: () => number, [min, max]: readonly [number, number]): number =>
  min + (max - min) * random()

/** The falling leaves round the player. */
export class Leaves {
  private readonly random: () => number
  private readonly pool: Pool
  private last: number | undefined

  constructor(random: () => number = Math.random) {
    this.random = random
    this.pool = new Pool(leafShape(), material, LEAVES, STRIDE, DRAW_ORDER.leaves)
  }

  /** The leaves' mesh, for the scene. */
  get mesh(): InstancedMesh {
    return this.pool.mesh
  }

  /** Leaves in the air or on the ground now. */
  get count(): number {
    return this.pool.mesh.count
  }

  /**
   * Gives off the leaves `trees` owe since the last frame, at sim time `now` (s), in the wind
   * (m/s, map x east, y north), more as a gust rolls downwind through each tree's crown.
   */
  emit(
    trees: ReadonlyArray<LeafTree>,
    wind: { readonly x: number; readonly y: number },
    now: number,
  ): void {
    const dt = this.last === undefined ? 0 : Math.min(LONGEST, Math.max(0, now - this.last))
    this.last = now
    if (dt === 0) return
    const speed = Math.hypot(wind.x, wind.y),
      ex = speed > 0 ? wind.x / speed : 0,
      ey = speed > 0 ? wind.y / speed : 0
    for (const tree of trees) {
      const along = tree.x * ex + tree.y * ey,
        wave = 0.5 + 0.5 * Math.sin(GUST.omega * now - (2 * Math.PI * along) / GUST.wave),
        owed = tree.rate * (1 + GUST.perMs * speed * wave) * dt
      for (let n = Math.floor(owed + this.random()); n > 0; n--) this.leaf(tree, wind, now)
    }
  }

  /** One leaf from `tree`'s crown at sim time `now`, falling in `wind`; none when the pool is full. */
  private leaf(
    tree: LeafTree,
    wind: { readonly x: number; readonly y: number },
    now: number,
  ): void {
    const i = this.pool.take()
    if (i < 0) return
    const r = this.random,
      round = r() * 2 * Math.PI,
      out = tree.crown * Math.sqrt(r()) * 0.9,
      x = tree.x + Math.cos(round) * out,
      y = tree.y + Math.sin(round) * out,
      from = tree.ground + tree.height * (0.55 + 0.4 * r()),
      fall = between(r, FALL.fall),
      vx = wind.x * FALL.drift,
      vy = wind.y * FALL.drift,
      swing = between(r, FALL.swing),
      beat = between(r, FALL.beat),
      phase = r() * 2 * Math.PI
    // Where it comes down at `t` s: drifted and swung across.
    const down = (t: number) => {
      const off = swing * Math.sin(beat * t + phase)
      return drawnY(
        x + vx * t + off * Math.cos(phase),
        y + vy * t - off * Math.sin(phase),
        tree.ground,
      )
    }
    // When it lands: on the ground where it comes down, found twice (a slope moves it); then it
    // sinks to the ground found there over its fall, so it lands on it.
    let lands = Math.max(0, from - drawnY(x, y, tree.ground)) / fall
    lands = Math.max(0, from - down(lands)) / fall
    const slot = this.pool.data.subarray(i * STRIDE, (i + 1) * STRIDE)
    axis.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize()
    slot[F.x] = x
    slot[F.from] = from
    slot[F.z] = -y
    slot[F.vx] = vx
    slot[F.vz] = -vy
    slot[F.lie] = down(lands) + FALL.lift
    slot[F.born] = now
    slot[F.lands] = lands
    slot[F.swing] = swing
    slot[F.beat] = beat
    axis.toArray(slot, F.axis)
    slot[F.spin] = between(r, FALL.spin)
    slot[F.yaw] = r() * 2 * Math.PI
    slot[F.size] = 0.8 + 0.4 * r()
    slot[F.phase] = phase
    this.pool.mesh.setColorAt(i, tint.setHex(tree.hex).multiplyScalar(0.85 + 0.3 * r()))
  }

  /** Moves every leaf to sim time `now` (s): falling, lying, shrinking; lets the ones gone go. */
  update(now: number): void {
    if (this.pool.idle) return
    const { mesh, data: p } = this.pool
    for (let i = 0; i < mesh.count;) {
      const leaf = p.subarray(i * STRIDE, (i + 1) * STRIDE),
        age = Math.max(0, now - leaf[F.born]!),
        lands = leaf[F.lands]!,
        gone = age - lands - FALL.rest
      if (gone >= FALL.shrink) {
        this.pool.drop(i)
        continue
      }
      // Drifting with the wind and swinging to and fro as it sinks to where it lies, then lying there.
      const t = Math.min(age, lands),
        size = leaf[F.size]! * (gone > 0 ? 1 - gone / FALL.shrink : 1),
        swing = leaf[F.swing]! * Math.sin(leaf[F.beat]! * t + leaf[F.phase]!),
        from = leaf[F.from]!,
        lie = leaf[F.lie]!
      at.set(
        leaf[F.x]! + leaf[F.vx]! * t + swing * Math.cos(leaf[F.phase]!),
        age < lands ? from + ((lie - from) * age) / lands : lie,
        leaf[F.z]! + leaf[F.vz]! * t + swing * Math.sin(leaf[F.phase]!),
      )
      // Tumbling in the air, flat on the ground.
      if (age < lands) turn.setFromAxisAngle(axis.fromArray(leaf, F.axis), leaf[F.spin]! * age)
      else turn.setFromAxisAngle(up, leaf[F.yaw]!)
      mesh.setMatrixAt(i, matrix.compose(at, turn, scale.set(size, size, size)))
      i++
    }
    this.pool.upload()
  }
}
