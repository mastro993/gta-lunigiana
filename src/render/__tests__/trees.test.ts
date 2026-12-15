import assert from "node:assert/strict"
import { test } from "node:test"

import {
  type BufferGeometry,
  Color,
  type InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  Vector3,
} from "three"

import { heightOf, MAP, TILE, treeSize } from "../../sim/map/index.ts"
import { tilesOver, tileTrees } from "../../sim/map/tiles.ts"
import { hash01 } from "../../tools/geometry.ts"
import { APRON } from "../chunks.ts"
import { terrainY } from "../ground.ts"
import type { Crowns } from "../leaves.ts"
import { TRUNK_CODE } from "../sky/surface.ts"
import { SNAGS, VARIANTS, variantOf } from "../tree-models.ts"
import { KINDS, siteAt, type TreeKind, type TreeSite } from "../tree-species.ts"
import { bucketTileTrees, inCrown, treeMeshes } from "../trees.ts"
import { assertChunkTrees } from "./chunk-trees.ts"

/**
 * Where two listed tiles meet on the map's west edge, the bounds' (the apron mirrors trees across
 * it): the seam nearest Monzone's row (y 0), found by geometry, as the box grows with parts. Not
 * the southmost: since Sarzana's part the box's south-west corner lies in the Gulf of La Spezia,
 * whose two tiles on the edge hold no tree.
 */
const WEST_SEAM = (() => {
  const { minX } = MAP.bounds,
    i = Math.floor(minX / TILE),
    listed = (j: number) => MAP.tiles.some((t) => t.i === i && t.j === j),
    seams = MAP.tiles.flatMap((t) => (t.i === i && listed(t.j - 1) ? [t.j] : []))
  assert.ok(seams.length > 0, "two listed tiles on the west edge")
  const j = seams.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a))
  return { x: minX, y: j * TILE }
})()

/** A tree's size where the test cares for no other: 12 m tall, a 3.5 m crown. */
const SIZE = treeSize({ height: 12, crown: 3.5 })

/** How far the apron mirrors trees in from the bounds, m. */
const REACH = APRON * MAP.heightmap.cell

// trees.map-test.ts (pnpm test:map) checks every tile and every chunk; this, the tiles round Monzone and on the west edge.
test("trees: each chunk's from the tiles it reads are the whole map's bucket for it, by Monzone and in the west edge's apron", () => {
  const keys = [
    ...new Set([
      // The four tiles meeting at (0, 0), by Monzone.
      ...tilesOver(-1, -1, 1, 1),
      // Those meeting at the west edge's seam, whose apron chunks hold the trees mirrored across
      // it, out to the apron's reach in from the edge: the next column's two tiles too where the
      // edge lies within that reach of its tile's east side (x −22100 did, 100 m short of it;
      // x −23100, 1,100 m short of it, does not).
      ...tilesOver(WEST_SEAM.x, WEST_SEAM.y - 1, WEST_SEAM.x + REACH, WEST_SEAM.y + 1),
    ]),
  ]
  const columns = Math.floor((WEST_SEAM.x + REACH) / TILE) - Math.floor(WEST_SEAM.x / TILE) + 1
  assert.equal(keys.length, 4 + 2 * columns, keys.join(" "))
  const { checked, mirrored } = assertChunkTrees(keys)
  assert.ok(checked > 500, `${checked} chunks hold trees`)
  assert.ok(mirrored > 30, `${mirrored} apron chunks hold mirrored trees`)
})

const siteOf = (kind: TreeKind, wood = true): TreeSite => ({ kind, wood, snag: false })

const modelOf = ({ kind, snag }: TreeSite, seed: number): BufferGeometry =>
  snag
    ? SNAGS[kind === "conifer" || kind === "pine" ? "conifer" : "broadleaf"]
    : variantOf(kind, hash01(seed, 7)).leafy

test("treeMeshes: a chunk draws each tree as its site (siteAt), and a tree mirrored into the apron as the tree", () => {
  const material = new MeshBasicMaterial()
  // The west edge's tile north of its seam, and the chunks holding its trees and their mirrors past the edges (the west
  // one, and the south one too where the seam lies within the apron's reach of the bounds' corner).
  const [key] = tilesOver(WEST_SEAM.x, WEST_SEAM.y + 1, WEST_SEAM.x, WEST_SEAM.y + 1)
  // Each of the tile's trees where it stands, by its seed (3 × its id): a mirror (its seed + 1) is drawn as that tree.
  const { trees: own, ids } = tileTrees(key!)
  const where = new Map(Array.from(ids, (id, k) => [3 * id, k]))
  let mirrors = 0
  for (const trees of bucketTileTrees(key!).values()) {
    const sites: Array<TreeSite> = []
    for (let n = 0; n < trees.length; n += 4) {
      const seed = trees[n + 3]!,
        tree = seed - (seed % 3),
        k = where.get(tree)!
      if (seed % 3 === 1) mirrors++
      sites.push(siteAt(own[3 * k]!, own[3 * k + 1]!, tree))
    }
    const drawn = treeMeshes(trees, material),
      expected = treeMeshes(trees, material, undefined, sites)
    const look = (meshes: typeof drawn) =>
      meshes.map((m) => [
        m.geometry.uuid,
        m.count,
        Array.from(m.instanceMatrix.array),
        Array.from(m.instanceColor!.array),
      ])
    assert.deepEqual(look(drawn), look(expected))
    assert.equal(
      drawn.reduce((n, m) => n + m.count, 0),
      trees.length / 4,
    )
  }
  assert.ok(mirrors > 100, `${mirrors} mirrors`)
})

test("treeMeshes: a tree's variant and variations are drawn from its seed, whichever chunk draws it; a mirror's from its own", () => {
  const material = new MeshBasicMaterial()
  const [key] = tilesOver(WEST_SEAM.x, WEST_SEAM.y + 1, WEST_SEAM.x, WEST_SEAM.y + 1)
  const { trees, ids } = tileTrees(key!)
  let apart = 0
  for (let k = 0; k < 300; k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!,
      size = trees[3 * k + 2]!,
      seed = 3 * ids[k]!,
      site = siteAt(x, y, seed)
    const [alone] = treeMeshes(Float64Array.of(x, y, size, seed), material)
    const beside = treeMeshes(Float64Array.of(x, y, size, seed, x + 5, y, size, seed + 3), material)
    const [mirror] = treeMeshes(
      Float64Array.of(2 * MAP.bounds.minX - x, y, size, seed + 1),
      material,
    )
    assert.equal(alone!.geometry, modelOf(site, seed))
    assert.equal(mirror!.geometry, modelOf(site, seed + 1))
    const first = beside.find((m) => m.geometry === alone!.geometry)!
    const [a, b] = [new Matrix4(), new Matrix4()]
    alone!.getMatrixAt(0, a)
    first.getMatrixAt(0, b)
    assert.deepEqual(a.elements, b.elements)
    if (mirror!.geometry !== alone!.geometry || hash01(seed + 1, 5) !== hash01(seed, 5)) apart++
  }
  assert.ok(apart > 250, `${apart} of 300 mirrors drawn apart from their trees`)
})

const BARE = new Set(KINDS.flatMap((kind) => VARIANTS[kind].map(({ bare }) => bare)))
const DEAD = new Set(VARIANTS.oak.map(({ dead }) => dead))

test("treeMeshes: out of leaf a broadleaf or a beech is drawn bare and half the oaks with their dead leaves, each by its height; the counts stay", () => {
  const material = new MeshBasicMaterial()
  // Three trees on flat ground at render y 0 (200 m a.s.l.) and 400 of each kind at 1000 m, in a row.
  const trees: Array<number> = [],
    sites: Array<TreeSite> = []
  const high: ReadonlyArray<TreeKind> = ["broadleaf", "beech", "oak"]
  ;(["broadleaf", "beech", "conifer"] as const).forEach((kind, k) => {
    trees.push(9 * k, 0, SIZE, 3 * k)
    sites.push(siteOf(kind))
  })
  for (let n = 0; n < 1200; n++) {
    trees.push(n, 50, SIZE, 3 * (n + 3))
    sites.push(siteOf(high[n % 3]!))
  }
  const base = (_x: number, y: number) => (y === 0 ? 0 : 800)
  // The season: in leaf below 900 m a.s.l. (render y 800 is 1000 m; read as a render y it would stay in leaf).
  const crowns = (kind: TreeKind, z: number) =>
    kind === "conifer" || z < 900 ? "leafy" : kind === "oak" ? "dead" : "bare"
  const count = (meshes: ReadonlyArray<InstancedMesh>, of: Set<unknown>) =>
    meshes.reduce((n, m) => (of.has(m.geometry) ? n + m.count : n), 0)
  const leafy = treeMeshes(trees, material, base, sites),
    seasonal = treeMeshes(trees, material, base, sites, crowns)
  assert.equal(count(leafy, BARE) + count(leafy, DEAD), 0, "in leaf, no crown bare")
  const dead = count(seasonal, DEAD)
  assert.equal(count(seasonal, BARE) + dead, 1200)
  assert.ok(dead > 160 && dead < 240, `${dead} of 400 oaks hold their dead leaves`)
  for (const meshes of [leafy, seasonal])
    assert.equal(
      meshes.reduce((n, m) => n + m.count, 0),
      trees.length / 4,
    )
})

test("treeMeshes: an oak in leaf is the broadleaf's crown scaled in linear light by the oak woods' ratio over the chestnut woods on rt_ofc.5k23", () => {
  // An oak and a broadleaf with one seed draw the same tint of the same crown.
  const [crowns] = treeMeshes([0, 0, SIZE, 7, 9, 0, SIZE, 7], new MeshBasicMaterial(), () => 0, [
    siteOf("oak"),
    siteOf("broadleaf"),
  ])
  assert.equal(crowns!.count, 2)
  const [oak, broadleaf] = [0, 1].map((i) => crowns!.getColorAt(i, new Color()))
  const ratio = [oak!.r / broadleaf!.r, oak!.g / broadleaf!.g, oak!.b / broadleaf!.b]
  ;[0.9, 0.95, 1.11].forEach((want, c) => assert.ok(Math.abs(ratio[c]! - want) < 1e-6, `${ratio}`))
})

test("treeMeshes: the tints spread smoothly over the range shaded (0.75, 0.78, 0.72) to sunlit (1.35, 1.3, 1.1)", () => {
  const trees = Array.from({ length: 400 }, (_, n) => [n, 0, SIZE, 3 * n]).flat()
  const reds = treeMeshes(
    trees,
    new MeshBasicMaterial(),
    () => 0,
    trees.filter((_, k) => k % 4 === 0).map(() => siteOf("conifer")),
  ).flatMap((m) => Array.from({ length: m.count }, (_, i) => m.getColorAt(i, new Color()).r))
  assert.ok(Math.min(...reds) >= 0.75 - 1e-6 && Math.max(...reds) <= 1.35 + 1e-6)
  assert.ok(new Set(reds.map((r) => r.toFixed(4))).size > 300, "no three steps")
})

test("treeMeshes: a tree stands its height, its crown the canopy's width at its variant's proportions within the crown's share of its height, its trunk ending 1 m under its base as the shader cuts it, leaning up to 4°", () => {
  // A tree's spot by Monzone, on the terrain in memory.
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  const x = trees[0]!,
    y = trees[1]!,
    ground = terrainY(x, y),
    material = new MeshBasicMaterial(),
    matrix = new Matrix4(),
    vertex = new Vector3(),
    [at, turn, scale] = [new Vector3(), new Quaternion(), new Vector3()]
  const tilt = (Math.sin((4 * Math.PI) / 180) * 1.0001) ** 2
  let leaned = 0
  for (const kind of KINDS)
    for (const wood of [true, false])
      for (const [height, crown] of [
        [3, 1.5],
        [3, 8],
        [12, 3.5],
        [31.5, 3],
        [31.5, 8],
      ] as const)
        for (let seed = 0; seed < 60; seed += 3) {
          const [mesh] = treeMeshes(
            Float64Array.of(x, y, treeSize({ height, crown }), seed),
            material,
            undefined,
            [siteOf(kind, wood)],
          )
          mesh!.getMatrixAt(0, matrix)
          matrix.decompose(at, turn, scale)
          const what = `${kind} ${height} m tall, its crown ${crown} m, seed ${seed}`
          const { aspect } = variantOf(kind, hash01(seed, 7)),
            tall = Math.min(0.8 * height, Math.max((wood ? 0.35 : 0.5) * height, aspect * crown))
          // The z axis falls short of the x by TRUNK_CODE a crown height of trunk: 0.25% at most.
          assert.ok(
            Math.abs(scale.x - crown) < 1e-3 && scale.z <= scale.x && scale.z > 0.997 * crown,
            what,
          )
          assert.ok(
            Math.abs(scale.y - tall) < 1e-3,
            `${what}: crown ${scale.y} m tall, not ${tall}`,
          )
          const axis = new Vector3(0, 1, 0).applyQuaternion(turn)
          assert.ok(axis.x ** 2 + axis.z ** 2 <= tilt, what)
          if (axis.x ** 2 + axis.z ** 2 > tilt / 2) leaned++
          // A lean tips a crown's shoulder up or down a little. The trunk is cut as TRUNK_GLSL cuts it.
          const position = mesh!.geometry.getAttribute("position"),
            trunk = (1 - scale.z / scale.x) / TRUNK_CODE
          let top = -Infinity,
            bottom = Infinity
          for (let v = 0; v < position.count; v++) {
            vertex.fromBufferAttribute(position, v)
            vertex.y = Math.max(vertex.y, -trunk)
            vertex.applyMatrix4(matrix)
            top = Math.max(top, vertex.y)
            bottom = Math.min(bottom, vertex.y)
          }
          // The tree is lowered by what its leaning shoulder could rise: nothing stands over its height, and
          // its top (a little off the axis) falls short by twice the crown's radius times the lean's sine at most.
          const lean = crown * Math.sin((4 * Math.PI) / 180)
          assert.ok(top - ground <= height + 1e-3, `${what}: top ${top - ground}`)
          assert.ok(top - ground >= height - 2 * lean - 1e-3, `${what}: top ${top - ground}`)
          if (height >= 12) assert.ok(top - ground >= 0.95 * height, `${what}: top ${top - ground}`)
          // 1 m under its base, SINK (0.2 m) under the ground, and as far again as the tree was lowered (`lean`
          // at most); a 3 m tree's short crown leaves it less.
          assert.ok(
            bottom < ground - 0.5 && bottom > ground - 1.2 - 0.25 - lean,
            `${what}: trunk down to ${bottom - ground}`,
          )
        }
  assert.ok(leaned > 300, `${leaned} of 1,280 lean more than about 2.8°`)
})

test("treeMeshes: a snag stands its height at most", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  const x = trees[0]!,
    y = trees[1]!,
    ground = terrainY(x, y),
    matrix = new Matrix4(),
    vertex = new Vector3()
  for (const kind of ["broadleaf", "conifer"] as const)
    for (const [height, crown] of [
      [3, 8],
      [12, 3.5],
      [31.5, 3],
    ] as const)
      for (let seed = 0; seed < 60; seed += 3) {
        const [mesh] = treeMeshes(
          Float64Array.of(x, y, treeSize({ height, crown }), seed),
          new MeshBasicMaterial(),
          undefined,
          [{ kind, wood: true, snag: true }],
        )
        mesh!.getMatrixAt(0, matrix)
        const position = mesh!.geometry.getAttribute("position")
        let top = -Infinity
        for (let v = 0; v < position.count; v++)
          top = Math.max(top, vertex.fromBufferAttribute(position, v).applyMatrix4(matrix).y)
        const what = `${kind} snag ${height} m tall, its crown ${crown} m, seed ${seed}`
        assert.ok(top - ground <= height + 1e-3, `${what}: top ${top - ground}`)
        assert.ok(top - ground >= height - 2 * crown * Math.sin((4 * Math.PI) / 180) - 1e-3, what)
      }
})

test("inCrown: holds every point of each tree's drawn crown, and no point of a snag or over a crown's top", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees, ids } = tileTrees(key!)
  const material = new MeshBasicMaterial(),
    matrix = new Matrix4(),
    [a, b, c] = [new Vector3(), new Vector3(), new Vector3()]
  const seen = { crowns: 0, snags: 0 }
  for (let k = 0; k < ids.length && (seen.crowns < 60 || seen.snags < 20); k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!,
      size = trees[3 * k + 2]!,
      id = ids[k]!,
      { snag } = siteAt(x, y, 3 * id)
    if (snag ? seen.snags >= 20 : seen.crowns >= 60) continue
    const [mesh] = treeMeshes(Float64Array.of(x, y, size, 3 * id), material)
    mesh!.getMatrixAt(0, matrix)
    const position = mesh!.geometry.getAttribute("position"),
      leaf = mesh!.geometry.getAttribute("leaf")
    let top = -Infinity
    for (let v = 0; v < position.count; v += 3) {
      a.fromBufferAttribute(position, v).applyMatrix4(matrix)
      b.fromBufferAttribute(position, v + 1).applyMatrix4(matrix)
      c.fromBufferAttribute(position, v + 2).applyMatrix4(matrix)
      top = Math.max(top, a.y, b.y, c.y)
      if (snag) {
        for (const p of [a, b, c]) assert.ok(!inCrown(x, y, size, id, p.x, -p.z, p.y), "a snag's")
        continue
      }
      if (leaf.getX(v) !== 1) continue
      // The face's middle, a centimetre inside it (the instance matrix rounds to float32).
      const inward = b.clone().sub(a).cross(c.clone().sub(a)).normalize().multiplyScalar(-0.01)
      const p = a.clone().add(b).add(c).divideScalar(3).add(inward)
      assert.ok(inCrown(x, y, size, id, p.x, -p.z, p.y), `tree ${id}: ${p.toArray()}`)
    }
    assert.ok(!inCrown(x, y, size, id, x, y, top + 0.1), `tree ${id}: over its top`)
    seen[snag ? "snags" : "crowns"]++
  }
  assert.deepEqual(seen, { crowns: 60, snags: 20 })
})

test("treeMeshes: a chunk of bare crowns builds no leafy model of a deciduous kind, and one of leafy crowns no bare one", () => {
  const deciduous = (["broadleaf", "beech", "poplar", "willow", "oak"] as const).filter(
    (kind) => VARIANTS[kind][0]!.has.bare,
  )
  assert.equal(deciduous.length, 5)
  const variants = new Set(deciduous.flatMap((kind) => VARIANTS[kind]))
  // Count each look's reads of every deciduous variant: a read builds the model.
  const reads = { leafy: 0, bare: 0 }
  const originals = new Map<object, Record<"leafy" | "bare", PropertyDescriptor>>()
  for (const variant of variants) {
    const descriptors = {
      leafy: Object.getOwnPropertyDescriptor(variant, "leafy")!,
      bare: Object.getOwnPropertyDescriptor(variant, "bare")!,
    }
    originals.set(variant, descriptors)
    for (const look of ["leafy", "bare"] as const)
      Object.defineProperty(variant, look, {
        configurable: true,
        get() {
          reads[look]++
          return (descriptors[look].get as () => unknown).call(variant)
        },
      })
  }
  try {
    const trees = Array.from({ length: 200 }, (_, n) => [n, 0, SIZE, 3 * n]).flat()
    const sites = Array.from({ length: 200 }, (_, n) =>
      siteOf(deciduous[n % deciduous.length]!, n % 2 === 0),
    )
    const bare = treeMeshes(
      trees,
      new MeshBasicMaterial(),
      () => 0,
      sites,
      () => "bare",
    )
    assert.equal(
      bare.reduce((n, m) => n + m.count, 0),
      200,
    )
    assert.ok(reads.bare > 0)
    assert.equal(reads.leafy, 0, "no leafy model read")
    reads.bare = 0
    treeMeshes(trees, new MeshBasicMaterial(), () => 0, sites)
    assert.ok(reads.leafy > 0)
    assert.equal(reads.bare, 0, "no bare model read")
  } finally {
    for (const [variant, descriptors] of originals)
      for (const look of ["leafy", "bare"] as const)
        Object.defineProperty(variant, look, descriptors[look])
  }
})

/** The first living tree of the tiles by Monzone that `siteAt` makes `kind`, and whether its dead leaves hold (an oak's, out of leaf). */
const findTree = (kind: TreeKind, marcescent = true) => {
  for (const key of tilesOver(-1, -1, 1, 1)) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length; k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!,
        size = trees[3 * k + 2]!,
        id = ids[k]!
      const site = siteAt(x, y, 3 * id)
      if (site.kind !== kind || site.snag) continue
      if (kind === "oak" && hash01(3 * id, 17) < 0.5 !== marcescent) continue
      return [x, y, size, id] as const
    }
  }
  throw new Error(`no ${kind}`)
}

/** Whether some point up the trunk of `tree`, over its crown's lower half, is inside its crown as drawn when the woods wear `crowns`. */
const holdsPoint = (tree: readonly [number, number, number, number], crowns?: Crowns): boolean => {
  const [x, y, size, id] = tree
  return Array.from(
    { length: 20 },
    (_, k) => terrainY(x, y) + (0.5 + k / 40) * heightOf(size),
  ).some((h) => inCrown(x, y, size, id, x, y, h, crowns))
}

test("inCrown: a deciduous tree holds its crown's points in leaf and none out of it; an oak's dead leaves still hold them, but only for the half that keeps them", () => {
  const broadleaf = findTree("broadleaf")
  assert.ok(holdsPoint(broadleaf))
  assert.ok(holdsPoint(broadleaf, () => "leafy"))
  assert.ok(!holdsPoint(broadleaf, () => "bare"), "a bare broadleaf")
  const beech = findTree("beech")
  assert.ok(holdsPoint(beech) && !holdsPoint(beech, () => "bare"), "a bare beech")
  const kept = findTree("oak"),
    shed = findTree("oak", false)
  assert.ok(
    holdsPoint(kept, () => "dead"),
    "an oak holding its dead leaves",
  )
  assert.ok(!holdsPoint(shed, () => "dead"), "an oak that shed them is bare")
  // An evergreen has no bare twin to wear: it holds its crown whatever the season says.
  const conifer = findTree("conifer")
  assert.ok(
    holdsPoint(conifer, () => "bare"),
    "a conifer in a bare season",
  )
})
