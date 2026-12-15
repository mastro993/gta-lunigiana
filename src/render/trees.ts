/**
 * Trees as drawn: each tree its kind's variant (render/tree-models) picked by its seed, standing its
 * canopy height with its crown at the canopy's width and its variant's proportions within the
 * crown's share of its height (`CROWN_SHARE`), its trunk taking the rest; leaning up to `LEAN`,
 * turned and tinted by its seed; one InstancedMesh per model a chunk holds, built when the chunk
 * streams in. Which kind stands where is render/tree-species's. Trees near the map edge are mirrored
 * into the apron so the forest does not stop at the bounds. Each tree's look is drawn from its seed,
 * three times its id (a mirror's one more; the id is its lattice cell's number, fixed as parts are
 * added: src/tools/trees.ts), so a tree looks the same whichever tile brought it. A bank tree's
 * seeds pass int32 and an olive's mostly 2^32: `hash01` wraps them (ToInt32), and the ids keep any
 * two trees' apart but an olive's mirror's, which may meet a wood's tree's 38 km away (`oliveId` in
 * src/tools/trees.ts).
 *
 * @module render/trees
 */
import {
  type BufferGeometry,
  Color,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshDepthMaterial,
  Quaternion,
  Vector3,
} from "three"

import { crownOf, heightOf, MAP } from "../sim/map/index.ts"
import { CROWN_RADII, TALLEST_TREE } from "../sim/map/kinds.ts"
import { tileTrees } from "../sim/map/tiles.ts"
import { hash01 } from "../tools/geometry.ts"
import { APRON, chunkOf } from "./chunks.ts"
import { terrainY, zOf } from "./ground.ts"
import type { Crown, Crowns } from "./leaves.ts"
import { TRUNK_CODE, TRUNK_GLSL } from "./sky/surface.ts"
import { DEPTH, inHull, SNAGS, type Variant, variantOf } from "./tree-models.ts"
import { cornerHeight, siteAt, type TreeKind, type TreeSite } from "./tree-species.ts"

/**
 * Of the oaks out of leaf, the share that holds its dead leaves: the downy oak's marcescence (the Turkey oak's grown trees
 * mostly shed theirs). A design value: the IFT lumps the two oaks, so each is taken as half.
 */
const MARCESCENT = 0.5
/** Every tree in leaf: what a chunk wears unless told the season (`crownsOn` in render/leaves.ts). */
const IN_LEAF = (): Crown => "leafy"

/**
 * The look the tree of `variant` and `kind`, seed `seed`, standing at height `z` (m a.s.l.) wears:
 * what `crowns` says, an oak's dead leaves at `MARCESCENT` (else bare); leafy where the variant has
 * no twin for it (the evergreens). Only the worn look's model is ever built.
 */
const lookOf = (
  variant: Variant,
  kind: TreeKind,
  z: number,
  seed: number,
  crowns: Crowns,
): Crown => {
  const crown = crowns(kind, z)
  const worn = crown === "dead" && hash01(seed, 17) >= MARCESCENT ? "bare" : crown
  return variant.has[worn] ? worn : "leafy"
}

/**
 * The crown's share of a tree's height: never less than `wood` in a wood (`open` out of one) nor
 * more than `most`; between them its variant's proportions at the canopy's crown width set it (the
 * user's choice, 2026-12-14, issue #147).
 */
const CROWN_SHARE = { wood: 0.35, open: 0.5, most: 0.8 } as const
/** How far a tree leans at most, radians (4°, a design value), its trunk's base standing. */
const LEAN = (4 * Math.PI) / 180

/** Linear multipliers on the canopy colour. */
const SHADED = new Color(0.75, 0.78, 0.72),
  MID = new Color(1, 1, 1),
  SUNLIT = new Color(1.35, 1.3, 1.1)
/**
 * The oak's on the broadleaf's crown (linear): the medians of the Turkey and downy oak woods below
 * 400 m over the chestnut woods' (400–800 m) on Regione Toscana's 2023 summer flight (rt_ofc.5k23,
 * CC BY 4.0), 111 oak patches against 122 chestnut ones, each pair as `PALETTE.conifer`'s.
 */
const OAK = new Color(0.9, 0.95, 1.11)
const tintOf = (seed: number, oak: boolean, out: Color): Color => {
  const u = hash01(seed, 13)
  if (u < 0.5) out.lerpColors(SHADED, MID, 2 * u)
  else out.lerpColors(MID, SUNLIT, 2 * u - 1)
  return oak ? out.multiply(OAK) : out
}

/** How far a tree's trunk base stands in the ground, m, so no slope shows under it. */
const SINK = 0.2
/** Render y of a tree's trunk base at (x, y): SINK into the ground. */
const baseY = (x: number, y: number): number => terrainY(x, y) - SINK
/** How far under its base a tree's trunk ends, m: the ground falls about this much across a thick trunk's foot on a steep slope. */
const BURY = 1

/** How far from its trunk a crown reaches at most, m: the widest crown, and the tallest tree's lean. */
export const CROWN_REACH = CROWN_RADII.most + (TALLEST_TREE + SINK) * Math.sin(LEAN)

const crownHeight = (variant: Variant, crown: number, height: number, wood: boolean): number =>
  Math.min(
    CROWN_SHARE.most * height,
    Math.max((wood ? CROWN_SHARE.wood : CROWN_SHARE.open) * height, variant.aspect * crown),
  )

const turn = new Quaternion(),
  tilt = new Quaternion(),
  axis = new Vector3(),
  up = new Vector3(0, 1, 0),
  at = new Vector3(),
  rise = new Vector3(),
  stretch = new Vector3()
/**
 * Into `out`, the matrix that stands the tree at (x, y), of size `size` (`treeSize`) and seed
 * `seed`, its trunk's base at render y `base`: `variant`'s crown (in its crown space) its crown's
 * radius wide and `crownHeight` tall, its top at most the tree's height over the ground, its trunk ending
 * `BURY` under its base (its length carried as `TRUNK_CODE` says); or a snag (in its tree space,
 * `variant` undefined) as tall as the tree. Turned by the seed and leaning up to `LEAN` about its
 * trunk's base, then lowered by as much as the leaning crown's shoulder could rise past the
 * tree's top, so no point of it stands over the tree's height (#145's size).
 */
const placement = (
  variant: Variant | undefined,
  wood: boolean,
  x: number,
  y: number,
  size: number,
  seed: number,
  base: number,
  out: Matrix4,
): Matrix4 => {
  const height = heightOf(size),
    crown = crownOf(size)
  const toward = hash01(seed, 31) * Math.PI * 2
  turn.setFromAxisAngle(up, hash01(seed, 5) * Math.PI * 2)
  const lean = LEAN * hash01(seed, 29)
  tilt.setFromAxisAngle(axis.set(Math.cos(toward), 0, Math.sin(toward)), lean)
  tilt.multiply(turn)
  if (variant === undefined) {
    stretch.set(crown, height + SINK, crown)
    rise.set(0, 0, 0)
  } else {
    const tall = crownHeight(variant, crown, height, wood)
    const trunk = Math.min(DEPTH, (SINK + height - tall + BURY) / tall)
    stretch.set(crown, tall, crown * (1 - TRUNK_CODE * trunk))
    rise.set(0, SINK + height - tall, 0).applyQuaternion(tilt)
  }
  // The top, `SINK + height` over the base, falls and the shoulder, `crown` out, rises as it leans.
  const top = SINK + height,
    lower = Math.max(0, top * Math.cos(lean) + crown * Math.sin(lean) - top)
  return out.compose(at.set(x, base - lower, -y).add(rise), tilt, stretch)
}

/** The trees' shadow: their depth, each trunk cut where its tree's is drawn (`TRUNK_GLSL`). */
const SHADOW = new MeshDepthMaterial()
SHADOW.onBeforeCompile = (shader) => {
  shader.vertexShader = shader.vertexShader.replace(
    "#include <begin_vertex>",
    `#include <begin_vertex>\n${TRUNK_GLSL}`,
  )
}
SHADOW.customProgramCacheKey = () => "tree-shadow"

const inverse = new Matrix4(),
  point = new Vector3()
/**
 * Whether the point (x, y) at render height `h` lies in the crown of the tree at (tx, ty) of size
 * `size` and index `id` (as `treesIn` gives them; its tile in memory): its variant's hull, as drawn
 * with its lean. A snag's has none, nor has a tree wearing its bare twin (`crowns` says, all in
 * leaf by default, as `treeMeshes` does): its twigs hide nothing.
 */
export const inCrown = (
  tx: number,
  ty: number,
  size: number,
  id: number,
  x: number,
  y: number,
  h: number,
  crowns: Crowns = IN_LEAF,
): boolean => {
  if (Math.hypot(x - tx, y - ty) >= crownOf(size) + (heightOf(size) + SINK) * Math.sin(LEAN))
    return false
  const seed = 3 * id,
    { kind, wood, snag } = siteAt(tx, ty, seed)
  if (snag) return false
  const variant = variantOf(kind, hash01(seed, 7)),
    base = baseY(tx, ty)
  if (lookOf(variant, kind, zOf(base), seed, crowns) === "bare") return false
  placement(variant, wood, tx, ty, size, seed, base, inverse).invert()
  point.set(x, h, -y).applyMatrix4(inverse)
  return inHull(variant.hull, point.x, point.y, point.z)
}

/** One chunk's trees: flat (x, y, size, seed) quadruples, in seed order. */
type ChunkTrees = ArrayLike<number>

/**
 * The trees of tile `key` (in memory) bucketed by chunk, each tree within the apron width of a map
 * edge with its mirror images across it: the whole map's buckets cut by tile.
 */
export const bucketTileTrees = (key: string): Map<number, ChunkTrees> => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  const reach = APRON * MAP.heightmap.cell
  const { trees, ids } = tileTrees(key)
  const chunks = new Map<number, Array<number>>()
  const visit = (x: number, y: number, size: number, seed: number) => {
    const chunk = chunkOf(x, y)
    let bucket = chunks.get(chunk)
    if (bucket === undefined) chunks.set(chunk, (bucket = []))
    bucket.push(x, y, size, seed)
  }
  for (let k = 0; k < ids.length; k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!,
      size = trees[3 * k + 2]!,
      seed = 3 * ids[k]!
    visit(x, y, size, seed)
    // Most trees are far from every edge: no mirrors, so skip building the lists below.
    if (x - minX >= reach && maxX - x >= reach && y - minY >= reach && maxY - y >= reach) continue
    const xs = [
      x,
      ...(x - minX < reach ? [2 * minX - x] : []),
      ...(maxX - x < reach ? [2 * maxX - x] : []),
    ]
    const ys = [
      y,
      ...(y - minY < reach ? [2 * minY - y] : []),
      ...(maxY - y < reach ? [2 * maxY - y] : []),
    ]
    for (const mx of xs)
      for (const my of ys) if (mx !== x || my !== y) visit(mx, my, size, seed + 1)
  }
  // Packed: a bucket is read, never grown again.
  return new Map([...chunks].map(([chunk, bucket]) => [chunk, Float64Array.from(bucket)]))
}

/** `a`'s and `b`'s (x, y, size, seed) quadruples merged in seed order (a tree's mirrors share its seed and stay in their order). */
const mergeBySeed = (a: ArrayLike<number>, b: ArrayLike<number>): Float64Array => {
  const out = new Float64Array(a.length + b.length)
  let i = 0,
    j = 0,
    o = 0
  while (i < a.length || j < b.length) {
    const fromA = j >= b.length || (i < a.length && a[i + 3]! <= b[j + 3]!)
    const from = fromA ? a : b,
      k = fromA ? i : j
    for (let n = 0; n < 4; n++) out[o + n] = from[k + n]!
    o += 4
    if (fromA) i += 4
    else j += 4
  }
  return out
}

/** A chunk's trees from its buckets in the tiles it draws trees from (`bucketTileTrees`), in seed order as one whole-map bucket holds them; undefined when it has none. */
export const chunkTrees = (
  buckets: ReadonlyArray<ChunkTrees | undefined>,
): ChunkTrees | undefined => {
  let merged: ChunkTrees | undefined
  for (const bucket of buckets) {
    if (bucket === undefined) continue
    merged = merged === undefined ? bucket : mergeBySeed(merged, bucket)
  }
  return merged
}

/**
 * The site of each of `trees` (`siteAt`), a mirror's its tree's: a mirror stands past a map edge
 * (seed 3 × id + 1), so its tree stands at its image back across the edge, with seed 3 × id. The
 * squares' corner heights are read once each.
 */
const sitesOf = (trees: ChunkTrees): Array<TreeSite> => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  const heights = new Map<string, number>()
  const height = (i: number, j: number, a: number, b: number) => {
    const key = `${i}_${j}_${a}_${b}`
    let h = heights.get(key)
    if (h === undefined) heights.set(key, (h = cornerHeight(i, j, a, b)))
    return h
  }
  const back = (v: number, min: number, max: number) =>
    v < min ? 2 * min - v : v > max ? 2 * max - v : v
  return Array.from({ length: trees.length / 4 }, (_, n) => {
    const seed = trees[4 * n + 3]!
    return siteAt(
      back(trees[4 * n]!, minX, maxX),
      back(trees[4 * n + 1]!, minY, maxY),
      seed - (seed % 3),
      height,
    )
  })
}

const NEEDLES: ReadonlySet<TreeKind> = new Set(["conifer", "pine"])

const matrix = new Matrix4(),
  colour = new Color()
/**
 * The tree meshes of one chunk, one per model it holds: each tree its variant (`variantOf`, drawn
 * by its seed) wearing what `crowns` says for its kind at its height (all in leaf by default; an oak
 * out of leaf holds its dead leaves at `MARCESCENT`, else is bare), or its snag; `sites` says each
 * tree's kind, wood and snag (`siteAt` by default, which reads their tiles); each tree's trunk base
 * `base(x, y)` (render y; a little into the terrain there by default). Dispose them with
 * `InstancedMesh.dispose` (the models are shared).
 */
export const treeMeshes = (
  trees: ChunkTrees,
  material: Material,
  base: (x: number, y: number) => number = baseY,
  sites: ReadonlyArray<TreeSite> = sitesOf(trees),
  crowns: Crowns = IN_LEAF,
): Array<InstancedMesh> => {
  const models = new Map<BufferGeometry, Array<number>>(),
    variants: Array<Variant | undefined> = [],
    leafy: Array<boolean> = []
  sites.forEach(({ kind, snag }, n) => {
    const seed = trees[4 * n + 3]!
    const variant = snag ? undefined : variantOf(kind, hash01(seed, 7))
    let model: BufferGeometry
    if (variant === undefined) model = SNAGS[NEEDLES.has(kind) ? "conifer" : "broadleaf"]
    else {
      const look = lookOf(variant, kind, zOf(base(trees[4 * n]!, trees[4 * n + 1]!)), seed, crowns)
      model = variant[look]!
      leafy[n] = look === "leafy"
    }
    variants[n] = variant
    const list = models.get(model)
    if (list === undefined) models.set(model, [n])
    else list.push(n)
  })
  const meshes: Array<InstancedMesh> = []
  for (const [model, list] of models) {
    const mesh = new InstancedMesh(model, material, list.length)
    list.forEach((n, i) => {
      const x = trees[4 * n]!,
        y = trees[4 * n + 1]!,
        seed = trees[4 * n + 3]!,
        site = sites[n]!
      mesh.setMatrixAt(
        i,
        placement(variants[n], site.wood, x, y, trees[4 * n + 2]!, seed, base(x, y), matrix),
      )
      // Out of leaf no kind's green tint applies.
      mesh.setColorAt(i, tintOf(seed, site.kind === "oak" && leafy[n] === true, colour))
    })
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere() // after setMatrixAt, or culling keeps a stale sphere
    mesh.castShadow = true
    mesh.customDepthMaterial = SHADOW
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    meshes.push(mesh)
  }
  return meshes
}
