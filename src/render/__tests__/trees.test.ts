import assert from "node:assert/strict"
import { test } from "node:test"

import {
  type BufferGeometry,
  type InstancedMesh,
  Matrix4,
  MeshBasicMaterial,
  Quaternion,
  ShaderLib,
  Vector3,
} from "three"

import { heightOf, MAP, TILE, treeSize } from "../../sim/map/index.ts"
import { tilesOver, tileTrees } from "../../sim/map/tiles.ts"
import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { DRAW, type Season, seasonOn } from "../../sim/sky/leaves.ts"
import { hash01 } from "../../tools/geometry.ts"
import { APRON } from "../chunks.ts"
import { terrainY } from "../ground.ts"
import { formed } from "../sky/__tests__/crown-forms.ts"
import { SEASON_UNIFORMS, seasonCode, TREE_SEASON_PARS, TREE_SEASON_SHAPE } from "../sky/season.ts"
import { TRUNK_CODE, TRUNK_GLSL } from "../sky/surface.ts"
import { SKY_UNIFORMS } from "../sky/uniforms.ts"
import { SNAGS, variantOf } from "../tree-models.ts"
import { FLATTEN } from "../tree-shape.ts"
import {
  cornerHeight,
  exposureOf,
  KINDS,
  siteAt,
  type TreeKind,
  type TreeSite,
} from "../tree-species.ts"
import { bucketTileTrees, chunkTrees, inCrown, treeMeshes } from "../trees.ts"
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

/** A site with no site shapes: no lean, a sheltered crown. */
const siteOf = (kind: TreeKind, wood = true, phase = 0, north = 0, snag = false): TreeSite => ({
  kind,
  wood,
  snag,
  phase,
  north,
  lean: [0, 0],
  flat: 0,
})

const modelOf = ({ kind, snag }: TreeSite, seed: number): BufferGeometry =>
  snag
    ? SNAGS[kind === "conifer" || kind === "pine" ? "conifer" : "broadleaf"]
    : variantOf(kind, hash01(seed, 7)).model

/**
 * How the first tree `mesh` draws stands: its crown's scale, its axis, and its highest and lowest
 * points, render y, its trunk cut as TRUNK_GLSL cuts it.
 */
const standing = (mesh: InstancedMesh) => {
  const matrix = new Matrix4(),
    turn = new Quaternion(),
    scale = new Vector3(),
    vertex = new Vector3()
  mesh.getMatrixAt(0, matrix)
  matrix.decompose(new Vector3(), turn, scale)
  const position = mesh.geometry.getAttribute("position"),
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
  return { scale, axis: new Vector3(0, 1, 0).applyQuaternion(turn), top, bottom }
}

/** 08:00 in Rome on `day` `month` 2027. */
const on = (month: number, day: number): Season =>
  seasonOn(utcFromRome(daysFromCivil(2027, month, day) * DAY + 8 * 3600))

test("treeMeshes: a chunk draws each tree as its site (siteAt), and a tree mirrored into the apron as the tree, its leans mirrored", () => {
  const material = new MeshBasicMaterial()
  // The west edge's tile north of its seam, and the chunks holding its trees and their mirrors past the edges (the west
  // one, and the south one too where the seam lies within the apron's reach of the bounds' corner).
  const [key] = tilesOver(WEST_SEAM.x, WEST_SEAM.y + 1, WEST_SEAM.x, WEST_SEAM.y + 1)
  // Each of the tile's trees where it stands, by its seed (3 × its id): a mirror (its seed + 1) is drawn as that tree,
  // leaning west where it leans east across the west edge, south where it leans north across the south one.
  const { trees: own, ids } = tileTrees(key!)
  const where = new Map(Array.from(ids, (id, k) => [3 * id, k]))
  let mirrors = 0,
    leaning = 0
  for (const bucket of bucketTileTrees(key!).values()) {
    const trees = chunkTrees([[key!, bucket]])!
    const sites: Array<TreeSite> = []
    for (let n = 0; n < trees.length; n += 4) {
      const seed = trees[n + 3]!,
        tree = seed - (seed % 3),
        k = where.get(tree)!,
        site = siteAt(own[3 * k]!, own[3 * k + 1]!, tree),
        [east, north] = site.lean
      if (seed % 3 === 1) mirrors++
      if (seed % 3 === 1 && east !== 0) leaning++
      sites.push({
        ...site,
        lean: [
          trees[n] === own[3 * k] ? east : -east,
          trees[n + 1] === own[3 * k + 1] ? north : -north,
        ],
      })
    }
    const made = treeMeshes(trees, material),
      expected = treeMeshes(trees, material, undefined, sites)
    const look = (meshes: typeof made) =>
      meshes.map((m) => [
        m.geometry,
        m.count,
        Array.from(m.instanceMatrix.array),
        Array.from(m.instanceColor!.array),
      ])
    assert.deepEqual(look(made), look(expected))
    assert.equal(
      made.reduce((n, m) => n + m.count, 0),
      trees.length / 4,
    )
  }
  assert.ok(mirrors > 100, `${mirrors} mirrors`)
  assert.ok(leaning > 50, `${leaning} mirrors lean east or west`)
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
    // A tree mesh draws its model itself.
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

test("treeMeshes: each tree carries its phase through the year in its instance colour: its site's phase height and face, a draw within DRAW days, and its kind's season code with its exposure at its ground, half the oaks marcescent; a snag none", () => {
  const kinds = [
    "chestnut",
    "broadleaf",
    "hornbeam",
    "alder",
    "robinia",
    "beech",
    "oak",
    "poplar",
    "willow",
    "conifer",
    "olive",
    "holm",
  ] as const
  const trees: Array<number> = [],
    sites: Array<TreeSite> = []
  // Each tree's phase height is 100 m over its number, so its instance tells which it is; its face is its number's fifth.
  const faceOf = (n: number) => ((n % 5) - 2) / 4
  for (let n = 0; n < 1400; n++) {
    trees.push(n, 0, SIZE, 3 * n)
    sites.push(
      n < 1380
        ? siteOf(kinds[n % kinds.length]!, true, 100 + n, faceOf(n))
        : siteOf("broadleaf", true, 100 + n, faceOf(n), true),
    )
  }
  const counts = { marcescent: 0, oaks: 0 },
    draws: Array<number> = []
  // Their trunk bases at render y −100, their ground 100 m a.s.l.: as low as a drought reaches most.
  for (const mesh of treeMeshes(trees, new MeshBasicMaterial(), () => -100, sites)) {
    const values = mesh.instanceColor!
    assert.equal(values.count, mesh.count)
    for (let i = 0; i < mesh.count; i++) {
      const n = Math.floor(values.getX(i)) - 100,
        draw = values.getY(i),
        code = Math.floor(values.getZ(i)),
        site = sites[n]!
      assert.ok(Math.abs(values.getX(i) - n - 100 - ((faceOf(n) + 1) / 2) * 0.999) < 1e-4, `${n}`)
      assert.ok(Math.abs(draw) <= DRAW, `${n}: ${draw}`)
      draws.push(draw)
      const code0 = (kind: string, marcescent = false) =>
        seasonCode(kind, marcescent, exposureOf(100, site.north, site.kind, site.wood))
      if (site.snag) assert.equal(code, 0, "a snag has no season")
      else if (site.kind === "oak") {
        counts.oaks++
        assert.ok([true, false].some((m) => code === code0("oak", m)))
        if (code === code0("oak", true)) counts.marcescent++
      } else assert.equal(code, code0(site.kind), site.kind)
    }
  }
  assert.equal(draws.length, 1400)
  assert.ok(Math.min(...draws) < -0.9 * DRAW && Math.max(...draws) > 0.9 * DRAW)
  assert.equal(counts.oaks, 115)
  assert.ok(
    counts.marcescent > 40 && counts.marcescent < 75,
    `${counts.marcescent} oaks marcescent`,
  )
})

test("treeMeshes: a tree's shadow drops its leaves out of leaf and bows under heavy snow as its crown does, on the day's season fronts, snow line and snow aspect, and cuts its trunk where the crown's shader does", () => {
  const [mesh] = treeMeshes([0, 0, SIZE, 0], new MeshBasicMaterial(), () => 0, [
    siteOf("broadleaf", true, 400),
  ])
  const shadow = mesh!.customDepthMaterial!
  const shader = {
    vertexShader: ShaderLib.depth.vertexShader,
    fragmentShader: ShaderLib.depth.fragmentShader,
    uniforms: {} as Record<string, unknown>,
  }
  shadow.onBeforeCompile(shader as never, undefined as never)
  const v = shader.vertexShader
  assert.ok(v.indexOf("#include <common>") < v.indexOf(TREE_SEASON_PARS), "the season's lines")
  const shape = v.indexOf(`${TRUNK_GLSL}\n${TREE_SEASON_SHAPE}`)
  assert.ok(shape > v.indexOf("#include <begin_vertex>"), "the trunk cut, then the leaves shrunk")
  // The very cells the sky host writes, so the shadow follows the day and the snow without a rebuild.
  for (const [name, cell] of Object.entries({
    ...SEASON_UNIFORMS,
    uSnowLineY: SKY_UNIFORMS.uSnowLineY,
    uSnowAspect: SKY_UNIFORMS.uSnowAspect,
  }))
    assert.equal(shader.uniforms[name], cell, name)
})

test("treeMeshes: the tints' shares spread smoothly from the shaded crowns' to the sunlit ones', never reaching the next season code", () => {
  const trees = Array.from({ length: 400 }, (_, n) => [n, 0, SIZE, 3 * n]).flat()
  // A conifer's season code is 0 out of a drought's reach, its ground at 1100 m: its third value is its tint's share alone.
  const shares = treeMeshes(
    trees,
    new MeshBasicMaterial(),
    () => 900,
    trees.filter((_, k) => k % 4 === 0).map(() => siteOf("conifer")),
  ).flatMap((m) => Array.from({ length: m.count }, (_, i) => m.instanceColor!.getZ(i)))
  assert.ok(Math.min(...shares) >= 0 && Math.max(...shares) < 1)
  assert.ok(Math.min(...shares) < 0.01 && Math.max(...shares) > 0.99, "the whole range")
  assert.ok(new Set(shares.map((u) => u.toFixed(4))).size > 300, "no three steps")
})

test("treeMeshes: a tree stands its height, its crown the canopy's width at its variant's proportions within the crown's share of its height, its trunk ending 1 m under its base as the shader cuts it, leaning up to 4°", () => {
  // A tree's spot by Monzone, on the terrain in memory.
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  const x = trees[0]!,
    y = trees[1]!,
    ground = terrainY(x, y),
    material = new MeshBasicMaterial()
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
          const { scale, axis, top, bottom } = standing(mesh!)
          const what = `${kind} ${height} m tall, its crown ${crown} m, seed ${seed}`
          const { aspect } = variantOf(kind, hash01(seed, 7)),
            tall = Math.min(0.8 * height, Math.max((wood ? 0.35 : 0.5) * height, aspect * crown))
          // The z axis falls short of the x by TRUNK_CODE a crown height of trunk: 0.4% at most.
          assert.ok(
            Math.abs(scale.x - crown) < 1e-3 && scale.z <= scale.x && scale.z >= 0.996 * crown,
            what,
          )
          assert.ok(
            Math.abs(scale.y - tall) < 1e-3,
            `${what}: crown ${scale.y} m tall, not ${tall}`,
          )
          assert.ok(axis.x ** 2 + axis.z ** 2 <= tilt, what)
          if (axis.x ** 2 + axis.z ** 2 > tilt / 2) leaned++
          // A lean tips a crown's shoulder up or down a little. The tree is lowered by what its leaning shoulder could rise: nothing stands over its height, and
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
  assert.ok(leaned > 300, `${leaned} of 1,600 lean more than about 2.8°`)
})

test("treeMeshes: a crown its site flattens (on a crest, by the treeline) stands lower and wider by FLATTEN, its tree's height kept and its trunk reaching its base", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  const x = trees[0]!,
    y = trees[1]!,
    ground = terrainY(x, y),
    material = new MeshBasicMaterial(),
    sine = Math.sin((4 * Math.PI) / 180)
  for (const kind of KINDS)
    for (const wood of [true, false])
      for (const [height, crown] of [
        [3, 1.5],
        [12, 3.5],
        [31.5, 8],
      ] as const)
        for (let seed = 0; seed < 30; seed += 3) {
          const tree = Float64Array.of(x, y, treeSize({ height, crown }), seed),
            [sheltered] = treeMeshes(tree, material, undefined, [siteOf(kind, wood)]),
            { scale: was } = standing(sheltered!)
          for (const flat of [0.5, 1]) {
            const [mesh] = treeMeshes(tree, material, undefined, [{ ...siteOf(kind, wood), flat }]),
              { scale, top, bottom } = standing(mesh!),
              what = `${kind} ${height} m tall, its crown ${crown} m, seed ${seed}, flat ${flat}`
            assert.ok(Math.abs(scale.x - was.x * (1 + FLATTEN.wide * flat)) < 1e-3, what)
            assert.ok(Math.abs(scale.y - was.y * (1 - FLATTEN.tall * flat)) < 1e-3, what)
            // Its top as a sheltered crown's: its height at most, short of it by what its wider
            // crown's shoulder rises as it leans.
            assert.ok(top - ground <= height + 1e-3, `${what}: top ${top - ground}`)
            assert.ok(
              top - ground >= height - 2 * scale.x * sine - 1e-3,
              `${what}: top ${top - ground}`,
            )
            // Its trunk down to its base, SINK (0.2 m) under the ground, at least.
            assert.ok(bottom <= ground - 0.2, `${what}: trunk down to ${bottom - ground}`)
          }
        }
})

test("treeMeshes: a tree leans its site's way and its seed's together, never past 4°: all 4° and within 30° of its site's way where its site leans twice that", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees } = tileTrees(key!)
  const material = new MeshBasicMaterial(),
    sine = Math.sin((4 * Math.PI) / 180)
  for (const lean of [
    [2, 0],
    [0, 2],
    [-1.5, -1.5],
    [0.3, -0.2],
  ] as const)
    for (let seed = 0; seed < 300; seed += 3) {
      const tree = Float64Array.of(trees[0]!, trees[1]!, SIZE, seed),
        [mesh] = treeMeshes(tree, material, undefined, [{ ...siteOf("broadleaf"), lean }]),
        { axis } = standing(mesh!),
        // East and north are render x and −z.
        tipped = Math.hypot(axis.x, axis.z),
        what = `lean ${lean}, seed ${seed}: ${tipped}`
      assert.ok(tipped <= sine * 1.0001, what)
      if (Math.hypot(...lean) < 2) continue
      assert.ok(tipped >= sine * 0.9999, what)
      const along = (axis.x * lean[0] - axis.z * lean[1]) / (tipped * Math.hypot(...lean))
      assert.ok(along >= Math.cos(Math.PI / 6) - 1e-9, what)
    }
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
          [siteOf(kind, true, 0, 0, true)],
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

/**
 * The crown of the tree (x, y, size, seed) as a chunk draws it (its site `siteAt`'s, a mirror's
 * mirrored, its `kind` its tree's): each vertex as its kind narrows it in leaf, the middle of each leafy face a centimetre inside it (the instance matrix
 * rounds to float32), and a point 10 cm over its top on its own axis: its hull covers the gaps between
 * the leaf clumps too, so on a leaning tree it can stand over the highest leaf.
 */
const drawnCrown = (x: number, y: number, size: number, seed: number, kind: TreeKind) => {
  const [mesh] = treeMeshes(Float64Array.of(x, y, size, seed), new MeshBasicMaterial()),
    matrix = new Matrix4()
  mesh!.getMatrixAt(0, matrix)
  const position = mesh!.geometry.getAttribute("position"),
    leaf = mesh!.geometry.getAttribute("leaf"),
    axis = mesh!.geometry.getAttribute("axis"),
    shape = formed(kind),
    vertices: Array<Vector3> = [],
    middles: Array<Vector3> = []
  for (let v = 0; v < position.count; v += 3) {
    const [a, b, c] = [v, v + 1, v + 2].map((u) => {
      const at = new Vector3().fromBufferAttribute(position, u)
      if (leaf?.getX(u) === 1)
        at.set(...shape([at.x, at.y, at.z], [axis?.getX(u) ?? 0, axis?.getY(u) ?? 0]))
      return at.applyMatrix4(matrix)
    }) as [Vector3, Vector3, Vector3]
    vertices.push(a, b, c)
    if (leaf?.getX(v) !== 1) continue
    const inward = b.clone().sub(a).cross(c.clone().sub(a)).normalize().multiplyScalar(-0.01)
    middles.push(a.clone().add(b).add(c).divideScalar(3).add(inward))
  }
  const over = new Vector3(0, 1, 0).applyMatrix4(matrix)
  over.y += 0.1
  return { vertices, middles, over }
}

test("inCrown: holds every point of each tree's drawn crown, and no point of a snag or over a crown's top", () => {
  const [key] = tilesOver(1, 1, 1, 1)
  const { trees, ids } = tileTrees(key!)
  const seen = { crowns: 0, snags: 0 }
  for (let k = 0; k < ids.length && (seen.crowns < 60 || seen.snags < 20); k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!,
      size = trees[3 * k + 2]!,
      seed = 3 * ids[k]!,
      { snag, kind } = siteAt(x, y, seed)
    if (snag ? seen.snags >= 20 : seen.crowns >= 60) continue
    const { vertices, middles, over } = drawnCrown(x, y, size, seed, kind)
    if (snag)
      for (const p of vertices) assert.ok(!inCrown(x, y, size, seed)(p.x, -p.z, p.y), "a snag's")
    else
      for (const p of middles)
        assert.ok(inCrown(x, y, size, seed)(p.x, -p.z, p.y), `tree ${seed}: ${p.toArray()}`)
    assert.ok(!inCrown(x, y, size, seed)(over.x, -over.z, over.y), `tree ${seed}: over its top`)
    seen[snag ? "snags" : "crowns"]++
  }
  assert.deepEqual(seen, { crowns: 60, snags: 20 })
})

test("inCrown: holds every point of a crown as its site shapes it, flattened on a crest, leaning out of a wood's edge or down a slope; and of a mirror, its leans mirrored", () => {
  // Kept across the trees, as the sight lines keep them.
  const sites = new Map<number, TreeSite>()
  const holds = (x: number, y: number, size: number, seed: number, kind: TreeKind) => {
    const { middles, over } = drawnCrown(x, y, size, seed, kind)
    assert.ok(middles.length > 0)
    for (const p of middles)
      assert.ok(
        inCrown(x, y, size, seed, undefined, sites)(p.x, -p.z, p.y),
        `tree ${seed} at (${x}, ${y}): ${p.toArray()}`,
      )
    assert.ok(
      !inCrown(x, y, size, seed, undefined, sites)(over.x, -over.z, over.y),
      `${seed}: over its top`,
    )
  }
  const want = { flat: 15, edge: 15, steep: 15 },
    seen = { flat: 0, edge: 0, steep: 0 }
  const done = () =>
    Object.entries(want).every(([which, n]) => seen[which as keyof typeof seen] === n)
  for (const key of tilesOver(-1, -1, 1, 1)) {
    const { trees, ids } = tileTrees(key)
    for (let k = 0; k < ids.length && !done(); k++) {
      const x = trees[3 * k]!,
        y = trees[3 * k + 1]!,
        seed = 3 * ids[k]!,
        site = siteAt(x, y, seed)
      if (site.snag || site.kind === "olive") continue
      const inner = siteAt(x, y, seed, cornerHeight, () => Number.NaN),
        which =
          site.flat > 0.3
            ? "flat"
            : site.lean[0] !== inner.lean[0] || site.lean[1] !== inner.lean[1]
              ? "edge"
              : Math.hypot(...site.lean) > 0.5
                ? "steep"
                : undefined
      if (which === undefined || seen[which] >= want[which]) continue
      holds(x, y, trees[3 * k + 2]!, seed, site.kind)
      seen[which]++
    }
  }
  assert.deepEqual(seen, want)
  // The west edge's leaning trees' mirrors, drawn past it.
  const [key] = tilesOver(WEST_SEAM.x, WEST_SEAM.y + 1, WEST_SEAM.x, WEST_SEAM.y + 1)
  const { trees, ids } = tileTrees(key!),
    { minX } = MAP.bounds
  let mirrors = 0
  for (let k = 0; k < ids.length && mirrors < 15; k++) {
    const x = trees[3 * k]!,
      y = trees[3 * k + 1]!,
      seed = 3 * ids[k]!,
      site = siteAt(x, y, seed)
    if (x - minX >= REACH || site.snag || site.kind === "olive" || site.lean[0] === 0) continue
    holds(2 * minX - x, y, trees[3 * k + 2]!, seed + 1, site.kind)
    mirrors++
  }
  assert.equal(mirrors, 15)
})

test("inCrown: a kind that narrows the chestnut's crown hides less near its top, as it is drawn", () => {
  const [x, y, size, id] = findTree("alder")
  /** How many points of a level 9/10 up the crown it holds, drawn as `kind`. */
  const held = (kind: TreeKind) => {
    const sites = new Map([[3 * id, siteOf(kind)]])
    const [mesh] = treeMeshes([x, y, size, 3 * id], new MeshBasicMaterial(), undefined, [
      siteOf(kind),
    ])
    const matrix = new Matrix4(),
      point = new Vector3()
    mesh!.getMatrixAt(0, matrix)
    const holds = inCrown(x, y, size, 3 * id, undefined, sites)
    let n = 0
    for (let i = -20; i <= 20; i++)
      for (let j = -20; j <= 20; j++) {
        point.set(i / 20, 0.9, j / 20).applyMatrix4(matrix)
        if (holds(point.x, -point.z, point.y)) n++
      }
    return n
  }
  const alder = held("alder"),
    chestnut = held("chestnut")
  assert.ok(alder > 0 && alder < chestnut / 2, `${alder} points of the chestnut's ${chestnut}`)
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

/** Whether some point up the trunk of `tree`, over its crown's lower half, is inside its crown as drawn in `season`. */
const holdsPoint = (tree: readonly [number, number, number, number], season?: Season): boolean => {
  const [x, y, size, id] = tree
  return Array.from(
    { length: 20 },
    (_, k) => terrainY(x, y) + (0.5 + k / 40) * heightOf(size),
  ).some((h) => inCrown(x, y, size, 3 * id, season)(x, y, h))
}

test("inCrown: a deciduous tree holds its crown's points in leaf and none out of it; an oak's dead leaves still hold them, but only for the half that keeps them", () => {
  const [july, january] = [on(7, 15), on(1, 15)]
  const broadleaf = findTree("broadleaf")
  assert.ok(holdsPoint(broadleaf) && holdsPoint(broadleaf, july))
  assert.ok(!holdsPoint(broadleaf, january), "a bare broadleaf")
  const beech = findTree("beech")
  assert.ok(holdsPoint(beech, july) && !holdsPoint(beech, january), "a bare beech")
  const kept = findTree("oak"),
    shed = findTree("oak", false)
  assert.ok(holdsPoint(kept, january), "an oak holding its dead leaves")
  assert.ok(!holdsPoint(shed, january), "an oak that shed them is bare")
  // An evergreen keeps its crown whatever the day.
  assert.ok(holdsPoint(findTree("conifer"), january), "a conifer in January")
})
