/**
 * Falling leaves (the graphics settings' Ambient life): the broadleaf trees round the player give
 * off their autumn leaves from each tree's colouring day to its leaf fall, more as the fall nears
 * and in a gust, and a marcescent oak a tenth as many of its dead ones from its fall to its
 * leaf-out (`leafRate`, the days as `leavesOf` meets them in sim/sky/leaves). A leaf is one small
 * quad of its tree's colour in a pool of its own in the smoke's program: it flutters down
 * drifting with the wind, lies on the ground where it comes down for a few seconds and shrinks
 * away, all by sim time, so it hangs still while the game is paused; one the wind carries out of
 * view, or still in the air after a minute, shrinks away there. Host state for the page's life.
 *
 * @module render/ambient-life/leaves
 */
import {
  BufferGeometry,
  Color,
  CustomBlending,
  Float32BufferAttribute,
  type InstancedMesh,
  Matrix4,
  MaxEquation,
  MeshLambertMaterial,
  OneMinusSrcAlphaFactor,
  Quaternion,
  SrcAlphaFactor,
  Vector3,
} from "three"

import { crownOf, heightOf, treesIn } from "../../sim/map/index.ts"
import { leavesOf, type Season, type Seasonal, seasonal, since } from "../../sim/sky/leaves.ts"
import { VIEW_REACH } from "../../sim/view.ts"
import { drawnY, terrainY } from "../ground.ts"
import { DRAW_ORDER } from "../order.ts"
import { PALETTE } from "../palette.ts"
import { Pool } from "../pool.ts"
import { weatherMaterial } from "../sky/surface.ts"
import { crownHex } from "../tree-models.ts"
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
 * The wind's part (TUNED): each m/s at the player's ground adds `perMs` to the rate at a gust's
 * peak, the gusts rolling downwind `wave` m long at the wind's speed: the length and pace of the
 * crowns' first gust (render/sky/surface), not in step with it.
 */
const GUST = { perMs: 0.25, wave: 40 } as const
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
 * one read as 2–3 texels at the 5–8 texels a metre of a picture 270 texels tall; 4–6 at 540).
 */
const SIZE = { long: 0.4, wide: 0.25 } as const
/** Spawns a frame stands for at most, s: a stalled tab does not dump a shower. */
const LONGEST = 0.25
/**
 * How a leaf's landing is found as it is born: its fall is marched in steps of at most `step` s
 * and `metres` m of travel, so no rise of the ground between two reads is missed, then the step
 * that meets the drawn ground is halved `halves` times. A leaf still in the air after `longest` s
 * (one drifting down a slope as steep as its fall), or `reach` m from the player where it was born,
 * past the farthest ground the view shows (`VIEW_REACH`), shrinks away there over its fall's last
 * `FALL.shrink` s; so the ground it reads stays within `reach` of the player, well inside the tiles
 * in memory (`STEP_REACH`, 600 m), and the pool holds no leaf long out of view.
 */
const MARCH = { step: 0.5, metres: 2, halves: 6, longest: 60, reach: VIEW_REACH } as const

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

/**
 * The colour of the leaves `tree` holds in `season`, as its crown shows them: its kind's own in
 * leaf (an evergreen's all year), its autumn colour from its colouring day, a marcescent oak's
 * dead ones out of leaf; none when it is bare.
 */
export const leafHex = (season: Season, tree: TreeSeason): number | undefined => {
  const { kind, phase, draw } = tree
  if (!seasonal(kind)) return crownHex(kind)
  const crown = leavesOf(season, kind, phase, draw, tree.marcescent)
  if (crown === "bare") return undefined
  if (crown === "dead") return PALETTE.oakDead
  return since(season.colour, phase, draw) >= 0 ? AUTUMN[kind] : crownHex(kind)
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
 * The trees within `LEAF_REACH` of (x, y) (their tiles in memory) giving off leaves in `season`,
 * each its leaves' colour and rate (`leafRate`). `seasons` keeps each tree's season by id (null:
 * a snag) for the next call; trees no longer near are dropped from it.
 */
export const leafTrees = (
  x: number,
  y: number,
  season: Season,
  seasons: Map<number, TreeSeason | null>,
): Array<LeafTree> => {
  found.length = 0
  treesIn(x - LEAF_REACH, y - LEAF_REACH, x + LEAF_REACH, y + LEAF_REACH, (tx, ty, size, id) => {
    if (Math.hypot(tx - x, ty - y) <= LEAF_REACH) found.push(tx, ty, size, id)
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
 * snow), transparent and writing no depth, so the outlines draw no line round a leaf in the air,
 * but opaque to the eye. The target's alpha keeps the higher of the leaf's 1 and its own, so a
 * leaf over the ground cover (`COVER_ALPHA`) or an actor (2) keeps their mark and the outlines and
 * the rain splashes leave it as they leave them, one over the water hides its
 * mirror, and one over wet paving keeps its share (`PAVED_MARK`). Its
 * program is the smoke's (the blend is the GPU's state, not the program's): nothing new compiles.
 */
const material = weatherMaterial(
  new MeshLambertMaterial({
    vertexColors: true,
    flatShading: true,
    transparent: true,
    opacity: 1,
    depthWrite: false,
    blending: CustomBlending,
    blendSrc: SrcAlphaFactor,
    blendDst: OneMinusSrcAlphaFactor,
    blendEquationAlpha: MaxEquation,
  }),
  "actor",
)

/**
 * Where each of a leaf's floats sits in its slot: its spawn (three space: x, the height it falls
 * from, z), its drift (m/s, three x and z), the height it ends its fall at, its birth (sim s), the
 * age it ends its fall at (s), its swing (m) and beat (rad/s), its tumble's axis (three floats, a
 * unit vector) and rate (rad/s), its yaw lying down, its size (× `SIZE`), its swing's phase (rad)
 * and whether it lies on the ground at the end of its fall (1) or shrinks away in the air (0).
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
  lies: 17,
} as const
/** Floats per leaf. */
const STRIDE = 18

const matrix = new Matrix4(),
  at = new Vector3(),
  axis = new Vector3(),
  turn = new Quaternion(),
  scale = new Vector3(),
  up = new Vector3(0, 1, 0),
  tint = new Color(),
  spot = { x: 0, y: 0 }

/** A draw from `random` in [min, max). */
const between = (random: () => number, [min, max]: readonly [number, number]): number =>
  min + (max - min) * random()

/** The falling leaves round the player. */
export class Leaves {
  private readonly random: () => number
  private readonly pool: Pool
  private last: number | undefined
  /** How far the wind has carried the gusts, rad of their wave, in [0, 2π). */
  private gust = 0

  /** `max` leaves at most; `oldest`: when every one is out, the oldest gives way to a new one (else the new one waits). */
  constructor(random: () => number = Math.random, max = LEAVES, oldest = false) {
    this.random = random
    this.pool = new Pool(
      leafShape(),
      material,
      max,
      STRIDE,
      DRAW_ORDER.leaves,
      oldest ? F.born : undefined,
    )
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
   * (m/s, map x east, y north), more as a gust rolls downwind through each tree's crown, for the
   * player at `player` (map x, y).
   */
  emit(
    trees: ReadonlyArray<LeafTree>,
    wind: { readonly x: number; readonly y: number },
    now: number,
    player: { readonly x: number; readonly y: number },
  ): void {
    const dt = this.last === undefined ? 0 : Math.min(LONGEST, Math.max(0, now - this.last))
    this.last = now
    if (dt === 0) return
    const speed = Math.hypot(wind.x, wind.y),
      ex = speed > 0 ? wind.x / speed : 0,
      ey = speed > 0 ? wind.y / speed : 0,
      perMetre = (2 * Math.PI) / GUST.wave
    this.gust = (this.gust + perMetre * speed * dt) % (2 * Math.PI)
    for (const tree of trees) {
      const along = tree.x * ex + tree.y * ey,
        wave = 0.5 + 0.5 * Math.sin(this.gust - perMetre * along),
        owed = tree.rate * (1 + GUST.perMs * speed * wave) * dt
      for (let n = Math.floor(owed + this.random()); n > 0; n--) this.leaf(tree, wind, now, player)
    }
  }

  /** Shakes `count` leaves at once out of `tree`'s crown at sim time `now`, falling in `wind`, for the player at `player`. */
  shed(
    tree: LeafTree,
    count: number,
    wind: { readonly x: number; readonly y: number },
    now: number,
    player: { readonly x: number; readonly y: number },
  ): void {
    for (let n = 0; n < count; n++) this.leaf(tree, wind, now, player)
  }

  /** Lets every leaf go, as the switch turns off: none is left to show when it turns on again. */
  clear(): void {
    this.pool.clear()
    this.last = undefined
  }

  /**
   * One leaf from `tree`'s crown at sim time `now`, falling in `wind`, for the player at `player`:
   * none when the pool is full and none gives way, nor where its crown's spot is under the ground of a steep slope. Its
   * fall is marched until it meets the drawn ground (`MARCH`), where it will lie, or until it ends
   * in the air.
   */
  private leaf(
    tree: LeafTree,
    wind: { readonly x: number; readonly y: number },
    now: number,
    player: { readonly x: number; readonly y: number },
  ): void {
    if (this.pool.full) return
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
    // Where it is `t` s after its birth (map x, y, into `spot`): drifted, and swung to and fro.
    const place = (t: number): void => {
      const off = swing * Math.sin(beat * t + phase)
      spot.x = x + vx * t + off * Math.cos(phase)
      spot.y = y + vy * t - off * Math.sin(phase)
    }
    // How far over the drawn ground at `spot` it is `t` s after its birth, m.
    const over = (t: number): number =>
      from - fall * t - drawnY(spot.x, spot.y, tree.ground) - FALL.lift
    place(0)
    if (over(0) <= 0) return
    const step = Math.min(MARCH.step, MARCH.metres / (Math.hypot(vx, vy) + swing * beat))
    let lands = 0,
      lies = false
    for (let t = 0; ; t += step) {
      const next = t + step
      place(next)
      if (next > MARCH.longest || Math.hypot(spot.x - player.x, spot.y - player.y) > MARCH.reach) {
        lands = t
        break
      }
      if (over(next) > 0) continue
      // It meets the ground within this step: halve it.
      let high = t,
        low = next
      for (let k = 0; k < MARCH.halves; k++) {
        const mid = (high + low) / 2
        place(mid)
        if (over(mid) > 0) high = mid
        else low = mid
      }
      lands = low
      lies = true
      break
    }
    place(lands)
    const i = this.pool.take(),
      slot = this.pool.data.subarray(i * STRIDE, (i + 1) * STRIDE)
    axis.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize()
    slot[F.x] = x
    slot[F.from] = from
    slot[F.z] = -y
    slot[F.vx] = vx
    slot[F.vz] = -vy
    slot[F.lie] = lies ? drawnY(spot.x, spot.y, tree.ground) + FALL.lift : from - fall * lands
    slot[F.born] = now
    slot[F.lands] = lands
    slot[F.swing] = swing
    slot[F.beat] = beat
    axis.toArray(slot, F.axis)
    slot[F.spin] = between(r, FALL.spin)
    slot[F.yaw] = r() * 2 * Math.PI
    slot[F.size] = 0.8 + 0.4 * r()
    slot[F.phase] = phase
    slot[F.lies] = lies ? 1 : 0
    this.pool.mesh.setColorAt(i, tint.setHex(tree.hex).multiplyScalar(0.85 + 0.3 * r()))
  }

  /**
   * Moves every leaf to sim time `now` (s): falling, lying, shrinking; lets go the ones gone, a fall
   * that ends in the air at its end.
   */
  update(now: number): void {
    if (this.pool.idle) return
    const { mesh, data: p } = this.pool
    for (let i = 0; i < mesh.count;) {
      const o = i * STRIDE,
        age = Math.max(0, now - p[o + F.born]!),
        lands = p[o + F.lands]!,
        gone = age - lands - FALL.rest
      const lies = p[o + F.lies] === 1
      if (lies ? gone >= FALL.shrink : age >= lands) {
        this.pool.drop(i)
        continue
      }
      // Drifting with the wind and swinging to and fro as it sinks to where its fall ends, then lying
      // there; shrinking away once it has lain `rest` s, or over the end of a fall that ends in the air.
      const t = Math.min(age, lands),
        phase = p[o + F.phase]!,
        size =
          p[o + F.size]! *
          (lies ? Math.min(1, 1 - gone / FALL.shrink) : Math.min(1, (lands - age) / FALL.shrink)),
        swing = p[o + F.swing]! * Math.sin(p[o + F.beat]! * t + phase),
        from = p[o + F.from]!,
        lie = p[o + F.lie]!
      at.set(
        p[o + F.x]! + p[o + F.vx]! * t + swing * Math.cos(phase),
        age < lands ? from + ((lie - from) * age) / lands : lie,
        p[o + F.z]! + p[o + F.vz]! * t + swing * Math.sin(phase),
      )
      // Tumbling in the air, flat on the ground.
      if (age < lands) turn.setFromAxisAngle(axis.fromArray(p, o + F.axis), p[o + F.spin]! * age)
      else turn.setFromAxisAngle(up, p[o + F.yaw]!)
      mesh.setMatrixAt(i, matrix.compose(at, turn, scale.set(size, size, size)))
      i++
    }
    this.pool.upload()
  }
}
