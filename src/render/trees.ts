/**
 * Trees as drawn: each tree its kind's variant (render/tree-models) picked by its seed, standing its
 * canopy height with its crown at the canopy's width and its variant's proportions within the
 * crown's share of its height (`CROWN_SHARE`), its trunk taking the rest, flatter and wider where
 * its site says (render/tree-shape); leaning up to `LEAN` by its seed and its site, turned and
 * tinted by its seed; one InstancedMesh per model a chunk holds, built when the chunk
 * streams in, each tree carrying its phase through the year, its ground's face and its exposure to a
 * drought in its instance colour (`treeValues`: the tree shader wears the day's season, the snow at
 * its face and the summer's drought, render/sky/season). Which kind stands where is render/tree-species's. Trees near the map edge are mirrored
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
  InstancedBufferAttribute,
  InstancedMesh,
  type Material,
  Matrix4,
  MeshDepthMaterial,
  Quaternion,
  Vector3,
} from "three"

import { finished } from "../sim/map/format/sections.ts"
import { crownOf, heightOf, MAP } from "../sim/map/index.ts"
import { CROWN_RADII, TALLEST_TREE } from "../sim/map/kinds.ts"
import { tileTrees } from "../sim/map/tiles.ts"
import { leavesOf, type Season } from "../sim/sky/leaves.ts"
import { hash01 } from "../tools/geometry.ts"
import { APRON, chunkOf } from "./chunks.ts"
import { terrainY, zOf } from "./ground.ts"
import { flatFromFirst } from "./provoking.ts"
import { GHOST_LAYER } from "./see-through.ts"
import { BURNS_PARS, BURNS_TREE_SHAPE, BURNS_TREE_TWIGS, BURNS_UNIFORMS } from "./sky/burns.ts"
import {
  narrowing,
  SEASON_UNIFORMS,
  seasonCode,
  TREE_SEASON_PARS,
  TREE_SEASON_SHAPE,
  treeValues,
} from "./sky/season.ts"
import { TRUNK_CODE, TRUNK_GLSL } from "./sky/trunk.ts"
import { SKY_UNIFORMS } from "./sky/uniforms.ts"
import { DEPTH, inHull, SNAGS, type Variant, variantOf } from "./tree-models.ts"
import { edgeOf, FLATTEN, standOver } from "./tree-shape.ts"
import {
  cornerHeight,
  drawOf,
  exposureOf,
  marcescentOf,
  siteAt,
  type TreeKind,
  type TreeSite,
} from "./tree-species.ts"

/** The season code of the tree of `site`, seed `seed`, its ground at `z` m a.s.l. (`seasonCode`): a snag has none. */
const codeOf = (site: TreeSite, seed: number, z: number): number =>
  site.snag
    ? 0
    : seasonCode(
        site.kind,
        marcescentOf(site, seed),
        exposureOf(z, site.north, site.kind, site.wood),
      )

/**
 * The crown's share of a tree's height: never less than `wood` in a wood (`open` out of one) nor
 * more than `most`; between them its variant's proportions at the canopy's crown width set it (the
 * user's choice, 2026-12-14, issue #147).
 */
const CROWN_SHARE = { wood: 0.35, open: 0.5, most: 0.8 } as const
/** How far a tree leans at most, radians (4°, a design value), its trunk's base standing. */
const LEAN = (4 * Math.PI) / 180

/** How far a tree's trunk base stands in the ground, m, so no slope shows under it. */
export const SINK = 0.2
/** Render y of a tree's trunk base at (x, y): SINK into the ground. */
const baseY = (x: number, y: number): number => terrainY(x, y) - SINK
/** How far under its base a tree's trunk ends, m: the ground falls about this much across a thick trunk's foot on a steep slope. */
export const BURY = 1

/** How far from its trunk a crown of radius `crown` m on a tree `height` m tall reaches at most, m: widened as far as `FLATTEN` does, and leaning all `LEAN`. */
const reachOf = (crown: number, height: number): number =>
  crown * (1 + FLATTEN.wide) + (height + SINK) * Math.sin(LEAN)
/** How far from its trunk a crown reaches at most, m: the widest crown, and the tallest tree's lean. */
export const CROWN_REACH = reachOf(CROWN_RADII.most, TALLEST_TREE)
/** How far from its trunk the crown of a tree of size `size` reaches at most, m. */
export const crownReach = (size: number): number => reachOf(crownOf(size), heightOf(size))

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
 * `seed`, on `site`, its trunk's base at render y `base`: `variant`'s crown (in its crown space) its
 * crown's radius wide and `crownHeight` tall, wider and lower as far as its site flattens it
 * (`FLATTEN`), its top at most the tree's height over the ground, its trunk ending `BURY` under
 * its base (its length carried as `TRUNK_CODE` says); or a snag (in its tree space, `variant`
 * undefined) as tall as the tree. Turned by the seed and leaning about its trunk's base by the
 * seed's lean, up to `LEAN` its way, and its site's (`TreeSite.lean`) added, held within `LEAN`;
 * then lowered by as much as the leaning crown's shoulder could rise past the tree's top, so no
 * point of it stands over the tree's height (#145's size).
 */
const placement = (
  variant: Variant | undefined,
  site: TreeSite,
  x: number,
  y: number,
  size: number,
  seed: number,
  base: number,
  out: Matrix4,
): Matrix4 => {
  const height = heightOf(size),
    flat = variant === undefined ? 0 : site.flat,
    crown = crownOf(size) * (1 + FLATTEN.wide * flat)
  turn.setFromAxisAngle(up, hash01(seed, 5) * Math.PI * 2)
  // The leans east and north, shares of LEAN: the top tips toward (east, north) about the three
  // axis (−north, 0, −east).
  const toward = hash01(seed, 31) * Math.PI * 2,
    drawn = hash01(seed, 29),
    east = site.lean[0] - drawn * Math.sin(toward),
    north = site.lean[1] - drawn * Math.cos(toward),
    share = Math.hypot(east, north),
    lean = LEAN * Math.min(1, share)
  tilt.setFromAxisAngle(
    share === 0 ? axis.set(1, 0, 0) : axis.set(-north / share, 0, -east / share),
    lean,
  )
  tilt.multiply(turn)
  if (variant === undefined) {
    stretch.set(crown, height + SINK, crown)
    rise.set(0, 0, 0)
  } else {
    const tall = crownHeight(variant, crownOf(size), height, site.wood) * (1 - FLATTEN.tall * flat)
    const trunk = Math.min(DEPTH, (SINK + height - tall + BURY) / tall)
    stretch.set(crown, tall, crown * (1 - TRUNK_CODE * trunk))
    rise.set(0, SINK + height - tall, 0).applyQuaternion(tilt)
  }
  // The top, `SINK + height` over the base, falls and the shoulder, `crown` out, rises as it leans.
  const top = SINK + height,
    lower = Math.max(0, top * Math.cos(lean) + crown * Math.sin(lean) - top)
  return out.compose(at.set(x, base - lower, -y).add(rise), tilt, stretch)
}

/**
 * The trees' shadow: their depth, each trunk cut where its tree's is drawn (`TRUNK_GLSL`), no leaves out of leaf and an
 * evergreen bowed under heavy snow (`TREE_SEASON_SHAPE`).
 */
const SHADOW = new MeshDepthMaterial()
SHADOW.onBeforeCompile = (shader) => {
  Object.assign(shader.uniforms, SEASON_UNIFORMS, BURNS_UNIFORMS, {
    uSnowLineY: SKY_UNIFORMS.uSnowLineY,
    uSnowAspect: SKY_UNIFORMS.uSnowAspect,
  })
  shader.vertexShader = shader.vertexShader
    .replace("#include <common>", `#include <common>\n${TREE_SEASON_PARS}\n${BURNS_PARS}`)
    .replace(
      "#include <begin_vertex>",
      `#include <begin_vertex>\n${BURNS_TREE_TWIGS}\n${TRUNK_GLSL}\n${TREE_SEASON_SHAPE}\n${BURNS_TREE_SHAPE}`,
    )
}
SHADOW.customProgramCacheKey = () => "tree-shadow"

const point = new Vector3()
/**
 * The test whether a point (x, y) at render height `h` lies in the crown of the tree at (tx, ty) of
 * size `size` and seed `seed` as a chunk draws it (3 × the id `treesIn` gives; a mirror's one more, past
 * a map edge): its variant's hull, as drawn with its leans and its site's flattening. Its site and
 * the trees round it are read (`drawnSite`), their tiles in memory, and kept in `sites` by seed
 * when given, for a caller that tests a tree again. A snag's has none, nor has a tree out of leaf
 * in `season` (every tree in leaf when none is given): its twigs hide nothing. The tree is placed
 * once, on the first point asked of it that its crown can reach.
 */
export const inCrown = (
  tx: number,
  ty: number,
  size: number,
  seed: number,
  season?: Season,
  sites?: Map<number, TreeSite>,
): ((x: number, y: number, h: number) => boolean) => {
  const reach = crownReach(size)
  /** The way into the crown's space and its hull; null for a tree with no crown to hide in. */
  let crown:
    | { readonly into: Matrix4; readonly hull: Variant["hull"]; readonly kind: TreeSite["kind"] }
    | null
    | undefined
  const placed = () => {
    let site = sites?.get(seed)
    if (site === undefined) {
      site = drawnSite(tx, ty, seed)
      sites?.set(seed, site)
    }
    if (site.snag) return null
    if (
      season !== undefined &&
      leavesOf(season, site.kind, site.phase, drawOf(seed), marcescentOf(site, seed)) === "bare"
    )
      return null
    const variant = variantOf(site.kind, hash01(seed, 7)),
      into = placement(variant, site, tx, ty, size, seed, baseY(tx, ty), new Matrix4()).invert()
    return { into, hull: variant.hull, kind: site.kind }
  }
  return (x, y, h) => {
    if ((x - tx) ** 2 + (y - ty) ** 2 >= reach * reach) return false
    if (crown === undefined) crown = placed()
    if (crown === null) return false
    point.set(x, h, -y).applyMatrix4(crown.into)
    return inHull(crown.hull, point.x, point.y, point.z, narrowing(crown.kind, point.y))
  }
}

/** One chunk's trees: flat (x, y, size, seed) quadruples, in seed order. */
type ChunkTrees = ArrayLike<number>

/**
 * A tile's trees in one chunk (`bucketTileTrees`), one code a tree: tree k of its tile's list (`tileTrees`) as `IMAGES` × k
 * plus which image of it stands in the chunk: 3 × its x image plus its y image, each 0 (where it stands), 1 (mirrored
 * across the map's low edge) or 2 (across its high one).
 */
type Bucket = Int32Array
/** How many images of a tree a bucket's code tells apart (`Bucket`). */
const IMAGES = 9

/** Image `image` (0, 1 or 2: `Bucket`) of coordinate `v`, the map's edges at `min` and `max`. */
const imageOf = (v: number, image: number, min: number, max: number): number =>
  image === 0 ? v : image === 1 ? 2 * min - v : 2 * max - v

/**
 * The trees of tile `key` (in memory) bucketed by chunk, each tree within the apron width of a map
 * edge with its mirror images across it: the whole map's buckets cut by tile, a code a tree (`Bucket`).
 */
export const bucketTileTrees = (key: string): Map<number, Bucket> => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  const reach = APRON * MAP.heightmap.cell
  const { trees, ids } = tileTrees(key)
  const chunks = new Map<number, Array<number>>()
  const visit = (x: number, y: number, code: number) => {
    const chunk = chunkOf(x, y)
    let bucket = chunks.get(chunk)
    if (bucket === undefined) chunks.set(chunk, (bucket = []))
    bucket.push(code)
  }
  for (let k = 0; k < ids.length; k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!
    visit(x, y, IMAGES * k)
    // Most trees are far from every edge: no mirrors, so skip building the lists below.
    if (x - minX >= reach && maxX - x >= reach && y - minY >= reach && maxY - y >= reach) continue
    const xs = [0, ...(x - minX < reach ? [1] : []), ...(maxX - x < reach ? [2] : [])]
    const ys = [0, ...(y - minY < reach ? [1] : []), ...(maxY - y < reach ? [2] : [])]
    for (const ix of xs) {
      const mx = imageOf(x, ix, minX, maxX)
      for (const iy of ys) {
        const my = imageOf(y, iy, minY, maxY)
        if (mx !== x || my !== y) visit(mx, my, IMAGES * k + 3 * ix + iy)
      }
    }
  }
  // Packed: a bucket is read, never grown again.
  return new Map([...chunks].map(([chunk, bucket]) => [chunk, Int32Array.from(bucket)]))
}

/** The (x, y, size, seed) quadruples of tile `key`'s bucket `codes`, in its order: a mirror's seed is its tree's (3 × its id) plus one. */
const decodeBucket = (key: string, codes: Bucket): Float64Array => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  const { trees, ids } = tileTrees(key)
  const out = new Float64Array(4 * codes.length)
  for (let n = 0; n < codes.length; n++) {
    const k = Math.floor(codes[n]! / IMAGES),
      image = codes[n]! % IMAGES
    out[4 * n] = imageOf(trees[3 * k]!, Math.floor(image / 3), minX, maxX)
    out[4 * n + 1] = imageOf(trees[3 * k + 1]!, image % 3, minY, maxY)
    out[4 * n + 2] = trees[3 * k + 2]!
    out[4 * n + 3] = 3 * ids[k]! + (image === 0 ? 0 : 1)
  }
  return out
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

/**
 * A chunk's trees from its buckets in the tiles it draws trees from (`bucketTileTrees`), each beside its tile's key, in
 * seed order as one whole-map bucket holds them; undefined when it has none.
 */
export const chunkTrees = (
  buckets: ReadonlyArray<readonly [tile: string, bucket: Bucket | undefined]>,
): ChunkTrees | undefined => {
  let merged: ChunkTrees | undefined
  for (const [tile, bucket] of buckets) {
    if (bucket === undefined) continue
    const trees = decodeBucket(tile, bucket)
    merged = merged === undefined ? trees : mergeBySeed(merged, trees)
  }
  return merged
}

/** `v` back across the map's edge at `min` or `max` when it lies past it. */
const back = (v: number, min: number, max: number): number =>
  v < min ? 2 * min - v : v > max ? 2 * max - v : v

/**
 * The site of the tree drawn at (x, y) with seed `seed` (`siteAt`), a mirror's its tree's: a mirror
 * stands past a map edge (seed 3 × id + 1), so its tree stands at its image back across the edge,
 * with seed 3 × id, and its leans are mirrored with it. `height` and `edge` read the ground and
 * the trees round it as `siteAt`'s do.
 */
const drawnSite = (
  x: number,
  y: number,
  seed: number,
  height?: (i: number, j: number, a: number, b: number) => number,
  edge?: (x: number, y: number) => number,
): TreeSite => {
  const { minX, minY, maxX, maxY } = MAP.bounds,
    bx = back(x, minX, maxX),
    by = back(y, minY, maxY)
  const site = siteAt(bx, by, seed - (seed % 3), height, edge)
  if (bx === x && by === y) return site
  const [east, north] = site.lean
  return { ...site, lean: [bx === x ? east : -east, by === y ? north : -north] }
}

/** Trees whose sites are read, or that are placed, between two pauses (`treeSteps`). */
const STEP_TREES = 128

/**
 * The site of each of `trees` (`drawnSite`), pausing every `STEP_TREES`. The squares' corner heights are read once each, and
 * the trees round them once, over the box the trees stand in (back across the map's edges).
 */
const sitesOf = function* (trees: ChunkTrees): Generator<void, Array<TreeSite>> {
  const { minX, minY, maxX, maxY } = MAP.bounds
  const heights = new Map<number, number>()
  const height = (i: number, j: number, a: number, b: number) => {
    // A square has at most 101 corners a side; tiles stand within 64 of (0, 0).
    const key = ((i + 64) * 128 + j + 64) * 10201 + a * 101 + b
    let h = heights.get(key)
    if (h === undefined) heights.set(key, (h = cornerHeight(i, j, a, b)))
    return h
  }
  const box = [Infinity, Infinity, -Infinity, -Infinity] as [number, number, number, number]
  for (let n = 0; n < trees.length; n += 4) {
    const x = back(trees[n]!, minX, maxX),
      y = back(trees[n + 1]!, minY, maxY)
    box[0] = Math.min(box[0], x)
    box[1] = Math.min(box[1], y)
    box[2] = Math.max(box[2], x)
    box[3] = Math.max(box[3], y)
  }
  // A step of its own: the first read of a tile's trees buckets them.
  const stand = standOver(...box),
    edge = (x: number, y: number) => edgeOf(stand, x, y)
  yield
  const sites: Array<TreeSite> = []
  for (let n = 0; n < trees.length / 4; n++) {
    sites.push(drawnSite(trees[4 * n]!, trees[4 * n + 1]!, trees[4 * n + 3]!, height, edge))
    // After the first too, whose lookup indexes a place's banks.
    if (n % STEP_TREES === 0) yield
  }
  return sites
}

const NEEDLES: ReadonlySet<TreeKind> = new Set(["conifer", "pine"])

/** A chunk's trees of one model, each instance's seed beside it (ascending), by which a felled tree is found (render/felled). */
export class TreeMesh extends InstancedMesh {
  readonly seeds: Float64Array
  constructor(model: BufferGeometry, material: Material, seeds: Float64Array) {
    super(model, material, seeds.length)
    this.seeds = seeds
    this.layers.enable(GHOST_LAYER)
  }
}

const matrix = new Matrix4()
/**
 * The tree meshes of one chunk, one per model it holds: each tree its variant (`variantOf`, drawn
 * by its seed), or its snag, with its phase through the year, its ground's face, its exposure to a
 * drought and its tint in its instance colour (`treeValues`); `known` says each tree's kind, wood,
 * snag, phase height and face (`siteAt` by default, which reads their tiles); each tree's trunk
 * base `base(x, y)` (render y; a little into the terrain there by default).
 */
export const treeMeshes = (...of: Parameters<typeof treeSteps>): Array<TreeMesh> =>
  finished(treeSteps(...of))

/** `treeMeshes`, pausing every `STEP_TREES` trees, after each model it first meets and after each mesh. */
export const treeSteps = function* (
  trees: ChunkTrees,
  material: Material,
  base: (x: number, y: number) => number = baseY,
  known?: ReadonlyArray<TreeSite>,
): Generator<void, Array<TreeMesh>> {
  const sites = known ?? (yield* sitesOf(trees))
  const models = new Map<BufferGeometry, Array<number>>(),
    variants: Array<Variant | undefined> = []
  for (const [n, { kind, snag }] of sites.entries()) {
    const variant = snag ? undefined : variantOf(kind, hash01(trees[4 * n + 3]!, 7))
    const model = variant?.model ?? SNAGS[NEEDLES.has(kind) ? "conifer" : "broadleaf"]
    variants[n] = variant
    const list = models.get(model)
    if (list === undefined) {
      models.set(model, [n])
      // A model is built the first time a tree wears it.
      yield
    } else list.push(n)
  }
  const meshes: Array<TreeMesh> = []
  for (const [model, list] of models) {
    const values = new Float32Array(3 * list.length)
    const mesh = new TreeMesh(
      model,
      material,
      Float64Array.from(list, (n) => trees[4 * n + 3]!),
    )
    mesh.instanceColor = new InstancedBufferAttribute(values, 3)
    for (const [i, n] of list.entries()) {
      if (i % STEP_TREES === STEP_TREES - 1) yield
      const x = trees[4 * n]!,
        y = trees[4 * n + 1]!,
        seed = trees[4 * n + 3]!,
        site = sites[n]!,
        at = base(x, y)
      mesh.setMatrixAt(i, placement(variants[n], site, x, y, trees[4 * n + 2]!, seed, at, matrix))
      const code = codeOf(site, seed, zOf(at + SINK))
      treeValues(values, i, site.phase, site.north, drawOf(seed), code, hash01(seed, 13))
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere() // after setMatrixAt, or culling keeps a stale sphere
    mesh.castShadow = true
    mesh.customDepthMaterial = SHADOW
    mesh.receiveShadow = true
    mesh.matrixAutoUpdate = false
    flatFromFirst(mesh)
    meshes.push(mesh)
    yield
  }
  return meshes
}
