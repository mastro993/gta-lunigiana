import assert from "node:assert/strict"
import { test } from "node:test"

import { BufferAttribute, type BufferGeometry, Vector3 } from "three"

import { seasonal } from "../../sim/sky/leaves.ts"
import { linear } from "../geometry.ts"
import { CODE } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { formed } from "../sky/__tests__/crown-forms.ts"
import { narrowing } from "../sky/season.ts"
import { inHull, restoreTreeModels, SNAGS, VARIANTS, variantOf } from "../tree-models.ts"
import { KINDS } from "../tree-species.ts"
import { apart, leavesOf, widths } from "./outlines.ts"

/** The kinds the season leaves bare (the oak's dead leaves too go with its crown): those whose models hold a bare tree. */
const DECIDUOUS = KINDS.filter(seasonal)

const verticesOf = (geometry: BufferGeometry) => {
  const at = geometry.getAttribute("position"),
    colour = geometry.getAttribute("color")
  return Array.from({ length: at.count }, (_, v) => ({
    at: new Vector3().fromBufferAttribute(at, v),
    red: colour.getX(v),
    canopy: geometry.getAttribute("canopy").getX(v),
    leaf: geometry.getAttribute("leaf").getX(v),
    bend: geometry.getAttribute("bend").getX(v),
    code: geometry.getAttribute("code").getX(v),
  }))
}

test("tree models: each kind draws 3–4 variants, each deciduous one holding its bare tree's twigs (canopy, not leaf), the evergreens none", () => {
  for (const kind of KINDS) {
    const variants = VARIANTS[kind]
    assert.ok(variants.length >= 3 && variants.length <= 4, `${kind}: ${variants.length}`)
    for (const variant of variants) {
      const twigs = verticesOf(variant.model).filter(
        ({ canopy, leaf }) => canopy === 1 && leaf === 0,
      )
      assert.equal(
        twigs.length > 0,
        seasonal(kind),
        `${kind} ${variant.age}: ${twigs.length} twig vertices`,
      )
    }
    assert.deepEqual(new Set(variants.map(({ age }) => age)), new Set(["young", "grown", "old"]))
  }
})

test("tree models: a crown's leaves are made of leaves, and a bare tree's wood is not", () => {
  for (const kind of KINDS)
    for (const { model, age } of VARIANTS[kind]) {
      const of = (want: number) =>
        new Set(verticesOf(model).flatMap(({ leaf, code }) => (leaf === want ? [code] : [])))
      assert.deepEqual(of(1), new Set([CODE.leaves]), `${kind} ${age}'s leaves`)
      if (seasonal(kind)) assert.ok(!of(0).has(CODE.leaves), `${kind} ${age}'s wood`)
    }
})

test("tree models: the rest of the broadleaf, the oak, the hop-hornbeam, the alder and the robinia draw the chestnut's very models, so they share its meshes and draw calls", () => {
  for (const kind of ["broadleaf", "oak", "hornbeam", "alder", "robinia"] as const)
    VARIANTS[kind].forEach((variant, k) =>
      assert.equal(variant.model, VARIANTS.chestnut[k]!.model, kind),
    )
})

test("tree models: the holm oak grows the chestnut's crowns, evergreen, its leaves the holm oak's green, darker than the chestnut's and no yellower", () => {
  assert.equal(seasonal("holm"), false)
  const holm = linear(PALETTE.holmOak),
    forest = linear(PALETTE.forest)
  VARIANTS.holm.forEach((variant, k) => {
    const chestnut = VARIANTS.chestnut[k]!
    assert.deepEqual([variant.age, variant.hull], [chestnut.age, chestnut.hull], variant.age)
    assert.equal(variant.aspect, chestnut.aspect)
    for (const { leaf, red } of verticesOf(variant.model))
      if (leaf === 1) assert.ok(Math.abs(red - holm[0]) < 1e-6, `${variant.age}: ${red}`)
  })
  assert.equal(VARIANTS.holm.length, VARIANTS.chestnut.length)
  const light = ([r, g, b]: readonly [number, number, number]) =>
    0.2126 * r + 0.7152 * g + 0.0722 * b
  assert.ok(light(holm) < 0.8 * light(forest), `${holm} against the chestnut's ${forest}`)
  assert.ok(holm[2] / holm[1] >= forest[2] / forest[1], "no yellower")
})

test("tree models: a bare tree's branches and twigs lie inside its leafy crown, so the season can shrink the crown away round them", () => {
  for (const kind of DECIDUOUS)
    for (const variant of VARIANTS[kind]) {
      const bare = verticesOf(variant.model).filter(({ at, leaf }) => leaf === 0 && at.y > 0.35)
      assert.ok(bare.length > 0, `${kind} ${variant.age}`)
      for (const { at } of bare)
        assert.ok(inHull(variant.hull, at.x, at.y, at.z), `${kind} ${variant.age}: ${at.toArray()}`)
    }
})

test("tree models: a bare tree forks into 3–5 branches at its trunk's top, however many lobes its crown has", () => {
  const [wood] = linear(PALETTE.woodBrown)
  // The trunk's top, 0.3 up the crown: each branch a three-sided rod leaving it, whose first ring is the wood nearest it (the
  // trunk's own top ring, 0.8 of its girth across, lies wider).
  const top = new Vector3(0, 0.3, 0)
  for (const kind of DECIDUOUS)
    for (const variant of VARIANTS[kind]) {
      const branches = [
        ...new Map(
          verticesOf(variant.model)
            .filter(({ red }) => Math.abs(red - wood) < 1e-6)
            .map(({ at }) => [
              at
                .toArray()
                .map((x) => x.toFixed(6))
                .join(),
              at,
            ]),
        ).values(),
      ]
      const nearest = Math.min(...branches.map((at) => at.distanceTo(top)))
      const count =
        branches.filter((at) => Math.abs(at.distanceTo(top) - nearest) < 1e-5).length / 3
      assert.ok(count >= 3 && count <= 5, `${kind} ${variant.age}: ${count} branches`)
    }
})

test("tree models: canopy weighs the leaves and the twigs, leaf the leafy crown alone, bend rises from the crown's base to its top, and nothing of a snag bends", () => {
  const [bareCrown] = linear(PALETTE.bareCrown)
  for (const kind of KINDS)
    for (const variant of VARIANTS[kind])
      for (const v of verticesOf(variant.model)) {
        assert.ok(Math.abs(v.bend - Math.min(1, Math.max(0, v.at.y))) < 1e-6)
        if (v.leaf === 1) assert.equal(v.canopy, 1, `${kind}: a leaf is canopy`)
        else assert.equal(v.canopy, Math.abs(v.red - bareCrown) < 1e-6 ? 1 : 0, `${kind}: twigs`)
      }
  // A snag is a dead stem from its foot (y 0) to its broken top (y 1), with no crown to catch the wind.
  for (const snag of Object.values(SNAGS))
    for (const v of verticesOf(snag))
      assert.deepEqual([v.canopy, v.leaf, v.bend], [0, 0, 0], "a snag has no crown, and stands")
})

test("tree models: nothing under a crown's base bends, so the wind leaves the trunk under the crown still", () => {
  // A face reaching under the base (y 0) with a vertex up in the crown would shear the trunk with it.
  for (const kind of KINDS)
    for (const variant of VARIANTS[kind]) {
      const vertices = verticesOf(variant.model)
      for (let v = 0; v < vertices.length; v += 3) {
        const face = vertices.slice(v, v + 3)
        if (face.some(({ at }) => at.y < -1e-6))
          assert.deepEqual(
            face.map(({ bend }) => bend),
            [0, 0, 0],
            `${kind} ${variant.age}: a face from y ${Math.min(...face.map(({ at }) => at.y)).toFixed(2)} to ${Math.max(...face.map(({ at }) => at.y)).toFixed(2)}`,
          )
      }
    }
})

test("tree models: each crown fills its unit crown space, base 0 to top 1, reaching 1 from the trunk's axis at most, its middle within 10% of that off the axis", () => {
  for (const kind of KINDS)
    for (const variant of VARIANTS[kind]) {
      const crown = verticesOf(variant.model).filter(({ leaf }) => leaf === 1)
      const ys = crown.map(({ at }) => at.y),
        reach = Math.max(...crown.map(({ at }) => Math.hypot(at.x, at.z)))
      assert.ok(Math.abs(Math.min(...ys)) < 1e-6 && Math.abs(Math.max(...ys) - 1) < 1e-6, kind)
      assert.ok(Math.abs(reach - 1) < 1e-6, `${kind}: reaches ${reach}`)
      const middle = crown
        .reduce((sum, { at }) => sum.add(at), new Vector3())
        .divideScalar(crown.length)
      assert.ok(
        Math.hypot(middle.x, middle.z) <= 0.1,
        `${kind} ${variant.age}: ${middle.toArray()}`,
      )
      assert.ok(inHull(variant.hull, 0, 0.3, 0), `${kind} ${variant.age}: trunk top`)
      for (const { at } of crown) assert.ok(inHull(variant.hull, at.x, at.y, at.z))
      assert.ok(!inHull(variant.hull, 0, 1.01, 0) && !inHull(variant.hull, 1.01, 0.5, 0))
    }
})

// Only a face's front is drawn, so a clump's cap turned inward would leave a hole in the crown.
test("tree models: a round crown's leaves are closed bodies, every face outward", () => {
  for (const kind of KINDS) {
    if (kind === "conifer") continue
    for (const { age, model } of VARIANTS[kind]) {
      const edges = new Map<string, number>()
      const leaves = leavesOf(model, 1, 1)
      let volume = 0
      for (const face of leaves) {
        const [a, b, c] = face.map((at) => new Vector3(...at)) as [Vector3, Vector3, Vector3]
        volume += a.dot(b.cross(c)) / 6
        face.forEach((from, k) => {
          const edge = `${from.join()} ${face[(k + 1) % 3]!.join()}`
          edges.set(edge, (edges.get(edge) ?? 0) + 1)
        })
      }
      for (const [edge, n] of edges)
        assert.equal(
          edges.get(edge.split(" ").toReversed().join(" ")),
          n,
          `${kind} ${age}: ${edge}`,
        )
      assert.ok(volume > 0, `${kind} ${age}: ${volume}`)
    }
  }
})

test("tree models: a kind that narrows the chestnut's crown in leaf keeps its height and its reach, inside the hull the see-through cut reads, narrowed with it", () => {
  for (const kind of KINDS)
    for (const { age, model, hull } of VARIANTS[kind]) {
      const shape = formed(kind)
      let reach = 0
      for (const [x, y, z] of leavesOf(model, 1, 1, shape).flat()) {
        // To a hundred-thousandth: the shader's numbers are rounded to fewer places.
        assert.ok(
          inHull(hull, x, y, z, narrowing(kind, y), 1e-5),
          `${kind} ${age}: (${x}, ${y}, ${z})`,
        )
        reach = Math.max(reach, Math.hypot(x, z))
      }
      assert.ok(Math.abs(reach - 1) < 1e-6, `${kind} ${age}: reaches ${reach}`)
    }
})

test("tree models: two round kinds but the holm oak show different outlines, variant for variant, those on the chestnut's crowns too, by 4% or more and 2.5 times what turning one of them does", () => {
  for (const k of [0, 1, 2, 3]) {
    const crowns = KINDS.flatMap((kind) => {
      const variant = VARIANTS[kind][k]
      // The conifer's tiers are its own (docs/architecture/render-trees.md); the holm oak's crown is the chestnut's, in its own green.
      if (variant === undefined || kind === "conifer" || kind === "holm") return []
      // 3 m from the trunk, and turned, as each tree stands by its seed.
      const leaves = (turn: number) =>
        leavesOf(variant.model, 3, variant.aspect, (at, axis) => {
          const [x, y, z] = formed(kind)(at, axis)
          return [
            x * Math.cos(turn) + z * Math.sin(turn),
            y,
            z * Math.cos(turn) - x * Math.sin(turn),
          ]
        })
      const seen = widths(leaves(0))
      return [{ kind, seen, turned: apart(seen, widths(leaves(0.9))) }]
    })
    for (const [n, one] of crowns.entries())
      for (const other of crowns.slice(n + 1)) {
        const share = apart(one.seen, other.seen),
          noise = Math.max(one.turned, other.turned)
        assert.ok(
          share >= 0.04 && share > 2.5 * noise,
          `variant ${k}, ${one.kind} and ${other.kind}: ${share.toFixed(3)}, turned ${noise.toFixed(3)}`,
        )
      }
  }
})

test("variantOf: the draw picks each age by its share and each variant of an age evenly", () => {
  const N = 4000
  for (const kind of KINDS) {
    const ages = { young: 0, grown: 0, old: 0 }
    for (let k = 0; k < N; k++) ages[variantOf(kind, (k + 0.5) / N).age]++
    assert.deepEqual(
      Object.values(ages).map((n) => Math.round((100 * n) / N)),
      [20, 60, 20],
      kind,
    )
  }
})

test("tree models: every read of a variant's model gives the one model its trees share", () => {
  for (const variants of Object.values(VARIANTS))
    for (const variant of variants) assert.equal(variant.model, variant.model)
})

test("tree models: once uploaded a model drops its arrays and keeps its bounding sphere, and a restored context gets the same arrays back", () => {
  const models = [VARIANTS.broadleaf[1]!.model, VARIANTS.willow[2]!.model, SNAGS.conifer]
  const before = models.map((model) =>
    Object.entries(model.attributes).map(([name, { array }]) => [name, Array.from(array)]),
  )
  const spheres = models.map((model) => model.boundingSphere?.clone())
  // What three calls once it has copied an attribute to the GPU.
  for (const model of models)
    for (const attribute of Object.values(model.attributes)) {
      assert.ok(attribute instanceof BufferAttribute)
      attribute.onUploadCallback()
    }
  for (const [k, model] of models.entries()) {
    for (const [name, { array }] of Object.entries(model.attributes))
      assert.equal(array, null, `${name} left the heap`)
    assert.ok(spheres[k] !== undefined && model.boundingSphere?.equals(spheres[k]))
  }
  restoreTreeModels()
  assert.deepEqual(
    models.map((model) =>
      Object.entries(model.attributes).map(([name, { array }]) => [name, Array.from(array)]),
    ),
    before,
  )
})
