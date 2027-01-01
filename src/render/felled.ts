/**
 * Felled trees: the trees the blasts took (`Breach.trees` in src/sim/breaches.ts), toppling away from
 * the blast over a second or two and lying there, a broken stump where each stood. A felled tree stays
 * the instance its chunk drew it as: its matrix is turned about the break, its trunk cut there, so it
 * keeps its kind, its season and its snow, and its chunk is not built again. A chunk built while it
 * lies takes it as it lies then. All move by sim time.
 *
 * @module render/felled
 */
import {
  CylinderGeometry,
  DynamicDrawUsage,
  InstancedMesh,
  Matrix4,
  type Mesh,
  Quaternion,
  Vector3,
} from "three"

import type { Felled, Made } from "../sim/breaches.ts"
import { downIn } from "../sim/felling.ts"
import { STEP } from "../sim/index.ts"
import { crownOf, heightOf } from "../sim/map/index.ts"
import { chunkOf } from "./chunks.ts"
import { actorMaterial, merge, paint } from "./geometry.ts"
import { farTerrainY, terrainY } from "./ground.ts"
import { PALETTE } from "./palette.ts"
import { TRUNK_CODE } from "./sky/surface.ts"
import { BURY, SINK, TreeMesh } from "./trees.ts"

/** How long a tree takes to fall, s: `least` and `perRoot` for each √m of its height (a pole falls as its height's root). TUNED. */
const FALL = { least: 0.35, perRoot: 0.42 } as const
/** It settles once it has hit the ground: how far it bounces, a share of its fall, and for how long, s. */
const BOUNCE = { share: 0.07, lasts: 0.7 } as const
/** Where a trunk breaks, m over the ground, and its stump's girth over its crown's reach, held between two radii, m. */
const BREAK = 0.45,
  STUMP = { girth: 0.1, least: 0.14, most: 0.45 } as const
/** A crown gives this share of its width as the tree comes to lie on it. */
const CRUSHED = 0.25
/** Stumps drawn at once: the last trees felled keep theirs. */
const STUMPS = 256

/** How far a tree `height` m tall has fallen `age` s after the blast, 0 standing to 1 on the ground: slow at first, then faster, and a small bounce. */
export const fallenBy = (height: number, age: number): number => {
  const lasts = FALL.least + FALL.perRoot * Math.sqrt(height),
    u = age / lasts
  if (u <= 0) return 0
  if (u < 1) return u ** 2.4
  const after = (age - lasts) / BOUNCE.lasts
  return after >= 1 ? 1 : 1 - BOUNCE.share * Math.sin(Math.PI * after) * (1 - after)
}
/** Whether a tree that tall lies still by then. */
const restsBy = (height: number, age: number): boolean =>
  age >= FALL.least + FALL.perRoot * Math.sqrt(height) + BOUNCE.lasts

/** A stump: bark to the break, and the pale splintered wood standing out of it, 1 m in radius and 1 m tall. */
const stumpShape = (() => {
  const bark = new CylinderGeometry(0.95, 1.25, 1.6, 7, 1, true).translate(0, 0.2, 0),
    top = new CylinderGeometry(0.1, 0.95, 0.45, 7, 1, true).translate(0.2, 1.2, 0),
    splinter = new CylinderGeometry(0, 0.34, 1.1, 4, 1, true).translate(-0.5, 1.35, 0.25)
  return merge([
    paint(bark, PALETTE.woodBrown),
    paint(top, PALETTE.grassDry),
    paint(splinter, PALETTE.grassDry),
  ])
})()

const fell = new Matrix4(),
  axis = new Vector3(),
  foot = new Vector3(),
  x = new Vector3(),
  y = new Vector3(),
  z = new Vector3(),
  turn = new Quaternion(),
  size = new Vector3()

/**
 * Turns the standing tree `rest` (its instance matrix) into `out`, fallen `share` of its way toward
 * the three-space unit (`dx`, `dz`): about the break in its trunk, `BREAK` over the ground, until it
 * lies along the ground `ground` gives (three y at three x, z) on its crushed crown.
 */
export const topple = (
  rest: Matrix4,
  height: number,
  crown: number,
  dx: number,
  dz: number,
  share: number,
  ground: (x: number, z: number) => number,
  out: Matrix4,
): Matrix4 => {
  const e = rest.elements
  x.set(e[0], e[1], e[2])
  y.set(e[4], e[5], e[6])
  z.set(e[8], e[9], e[10])
  // The trunk's length under the crown's base as the matrix codes it, crown heights, and where it breaks.
  const tall = y.length(),
    trunk = (1 - z.length() / x.length()) / TRUNK_CODE,
    whole = trunk < 0.01,
    at = whole ? 0 : -Math.max(0, trunk - (BURY + SINK + BREAK) / tall)
  foot.set(e[12], e[13], e[14]).addScaledVector(y, at)
  // It comes to rest on its crown, a third of it crushed under the trunk, on the slope it falls along.
  const long = Math.max(1, height - BREAK),
    there = ground(foot.x + dx * long * 0.7, foot.z + dz * long * 0.7),
    lies = Math.PI / 2 - Math.atan2(there + 0.35 * crown - foot.y, long * 0.7)
  turn.setFromAxisAngle(axis.set(dz, 0, -dx), Math.min(2.3, Math.max(0.5, lies)) * share)
  fell.makeRotationFromQuaternion(turn)
  out.copy(rest)
  // The stump keeps what stood under the break.
  if (!whole) {
    z.multiplyScalar((x.length() * (1 + TRUNK_CODE * at)) / z.length())
    out.elements[8] = z.x
    out.elements[9] = z.y
    out.elements[10] = z.z
  }
  // As wide across either way, so the matrix still codes its trunk.
  out.scale(size.set(1 - CRUSHED * share, 1, 1 - CRUSHED * share))
  out.setPosition(out.elements[12] - foot.x, out.elements[13] - foot.y, out.elements[14] - foot.z)
  out.premultiply(fell)
  return out.setPosition(
    out.elements[12] + foot.x,
    out.elements[13] + foot.y,
    out.elements[14] + foot.z,
  )
}

/** A felled tree drawn in its chunk: its instance, its matrix as it stood, and whether it lies still. */
interface Falling {
  readonly tree: Felled
  readonly mesh: TreeMesh
  readonly index: number
  readonly rest: Matrix4
  still: boolean
}

/** Where `seed` is in `seeds` (ascending), or -1. */
const indexOf = (seeds: Float64Array, seed: number): number => {
  let lo = 0,
    hi = seeds.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (seeds[mid]! < seed) lo = mid + 1
    else hi = mid
  }
  return seeds[lo] === seed ? lo : -1
}

const pose = new Matrix4()

/** The felled trees of the built chunks, and their stumps: a chunk out of memory has neither, nor the ground to stand one on. */
export class FelledTrees {
  readonly stumps: InstancedMesh
  /** The trees down, in a built chunk or not, by id. */
  down: ReadonlySet<number> = new Set()
  private readonly loaded: ReadonlyMap<number, ReadonlyArray<Mesh>>
  /** By tree id. */
  private readonly falling = new Map<number, Falling>()
  private breaches: ReadonlyArray<Made> = []
  /** Whether a tree came into `falling` or left it since the stumps were placed. */
  private moved = false

  /** `loaded`: the built chunks' meshes, by key, as the world keeps them. */
  constructor(loaded: ReadonlyMap<number, ReadonlyArray<Mesh>>) {
    this.loaded = loaded
    this.stumps = new InstancedMesh(stumpShape, actorMaterial, STUMPS)
    this.stumps.instanceMatrix.setUsage(DynamicDrawUsage)
    this.stumps.count = 0
    this.stumps.castShadow = true
    this.stumps.receiveShadow = true
    this.stumps.frustumCulled = false // spread round the player
  }

  /** Lays the trees of `breaches` as they have fallen by sim time `now` (s), and stands those mended since the last call again. */
  update(breaches: ReadonlyArray<Made>, now: number): void {
    if (breaches !== this.breaches) {
      this.breaches = breaches
      this.down = downIn(breaches)
      for (const [id, { mesh, index, rest }] of this.falling) {
        if (this.down.has(id)) continue
        mesh.setMatrixAt(index, rest)
        mesh.instanceMatrix.needsUpdate = true
        this.falling.delete(id)
        this.moved = true
      }
    }
    for (const breach of breaches)
      for (const tree of breach.trees ?? []) this.lay(tree, breach, now - breach.since * STEP.dt)
    if (this.moved) this.standStumps()
    this.moved = false
  }

  private lay(tree: Felled, from: Made, age: number): void {
    const meshes = this.loaded.get(chunkOf(tree.x, tree.y))
    let falling = this.falling.get(tree.id)
    if (falling !== undefined && meshes?.includes(falling.mesh) !== true) {
      this.falling.delete(tree.id)
      this.moved = true
      falling = undefined
    }
    if (meshes === undefined || falling?.still === true) return
    const height = heightOf(tree.size)
    if (falling === undefined) {
      const seed = 3 * tree.id
      for (const mesh of meshes) {
        if (!(mesh instanceof TreeMesh)) continue
        const index = indexOf(mesh.seeds, seed)
        if (index < 0) continue
        const rest = new Matrix4()
        mesh.getMatrixAt(index, rest)
        falling = { tree, mesh, index, rest, still: false }
        // Lying, it reaches past the trees that stood round it.
        mesh.boundingSphere!.radius += height
        break
      }
      if (falling === undefined) return
      this.falling.set(tree.id, falling)
      this.moved = true
    }
    const dx = tree.x - from.x,
      dz = from.y - tree.y,
      away = Math.hypot(dx, dz)
    topple(
      falling.rest,
      height,
      crownOf(tree.size),
      away > 0 ? dx / away : 1,
      away > 0 ? dz / away : 0,
      fallenBy(height, age),
      // Its crown may come down past the edge of the tiles in memory.
      (px, pz) => farTerrainY(px, -pz),
      pose,
    )
    falling.mesh.setMatrixAt(falling.index, pose)
    falling.mesh.instanceMatrix.needsUpdate = true
    falling.still = restsBy(height, age)
  }

  private standStumps(): void {
    const trees = [...this.falling.values()].slice(-STUMPS)
    trees.forEach(({ tree }, k) => {
      const r = Math.min(STUMP.most, Math.max(STUMP.least, STUMP.girth * crownOf(tree.size)))
      turn.setFromAxisAngle(axis.set(0, 1, 0), tree.id % 6.28)
      this.stumps.setMatrixAt(
        k,
        pose.compose(
          foot.set(tree.x, terrainY(tree.x, tree.y), -tree.y),
          turn,
          size.set(r, BREAK, r),
        ),
      )
    })
    this.stumps.count = trees.length
    this.stumps.instanceMatrix.needsUpdate = true
  }
}
