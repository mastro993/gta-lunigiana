import assert from "node:assert/strict"
import { test } from "node:test"

import { BufferAttribute, type BufferGeometry, Vector3 } from "three"

import { DAY, daysFromCivil, utcFromRome } from "../../sim/sky/calendar.ts"
import { linear } from "../geometry.ts"
import { crownsOn } from "../leaves.ts"
import { PALETTE } from "../palette.ts"
import { inHull, restoreTreeModels, SNAGS, VARIANTS, variantOf } from "../tree-models.ts"
import { KINDS, type TreeKind } from "../tree-species.ts"

/** The kinds the woods' leaves (render/leaves) leave bare, or dead, at 500 m in mid-January: those with bare twins. */
const DECIDUOUS: ReadonlyArray<TreeKind> = KINDS.filter(
  (kind) =>
    crownsOn(utcFromRome(daysFromCivil(2027, 1, 15) * DAY + 8 * 3600))(kind, 500) !== "leafy",
)

const verticesOf = (geometry: BufferGeometry) => {
  const at = geometry.getAttribute("position"),
    colour = geometry.getAttribute("color")
  return Array.from({ length: at.count }, (_, v) => ({
    at: new Vector3().fromBufferAttribute(at, v),
    red: colour.getX(v),
    canopy: geometry.getAttribute("canopy").getX(v),
    leaf: geometry.getAttribute("leaf").getX(v),
    bend: geometry.getAttribute("bend").getX(v),
  }))
}

test("tree models: each kind draws 3–4 variants, each deciduous one with its bare twin, the oak's with its dead-leaf twin too; the evergreens none", () => {
  for (const kind of KINDS) {
    const variants = VARIANTS[kind]
    assert.ok(variants.length >= 3 && variants.length <= 4, `${kind}: ${variants.length}`)
    for (const variant of variants) {
      assert.equal(variant.bare !== undefined, DECIDUOUS.includes(kind), `${kind} bare twin`)
      if (kind === "oak") assert.ok(variant.dead !== undefined, "an oak's dead leaves")
    }
    assert.deepEqual(new Set(variants.map(({ age }) => age)), new Set(["young", "grown", "old"]))
  }
})

test("tree models: a bare twin's branches and twigs lie inside its leafy crown, so the season can shrink the crown away round them", () => {
  for (const kind of DECIDUOUS)
    for (const variant of VARIANTS[kind]) {
      for (const { at } of verticesOf(variant.bare!).filter(({ at }) => at.y > 0.35))
        assert.ok(inHull(variant.hull, at.x, at.y, at.z), `${kind} ${variant.age}: ${at.toArray()}`)
    }
})

test("tree models: a bare twin forks into 3–5 branches at its trunk's top, however many lobes its crown has", () => {
  const [wood] = linear(PALETTE.woodBrown)
  const woodOf = (geometry: BufferGeometry) =>
    new Map(
      verticesOf(geometry)
        .filter(({ red }) => Math.abs(red - wood) < 1e-6)
        .map(({ at }) => [
          at
            .toArray()
            .map((x) => x.toFixed(6))
            .join(),
          at,
        ]),
    )
  // The trunk's top, 0.3 up the crown: each branch a three-sided rod leaving it, whose first ring is the wood nearest it.
  const top = new Vector3(0, 0.3, 0)
  for (const kind of DECIDUOUS)
    for (const variant of VARIANTS[kind]) {
      const trunk = woodOf(variant.leafy)
      const branches = [...woodOf(variant.bare!)]
        .filter(([key]) => !trunk.has(key))
        .map(([, at]) => at)
      const nearest = Math.min(...branches.map((at) => at.distanceTo(top)))
      const count =
        branches.filter((at) => Math.abs(at.distanceTo(top) - nearest) < 1e-5).length / 3
      assert.ok(count >= 3 && count <= 5, `${kind} ${variant.age}: ${count} branches`)
    }
})

test("tree models: canopy weighs the leaves and the twigs, leaf the leafy crown alone, bend rises from the crown's base to its top", () => {
  const [bareCrown] = linear(PALETTE.bareCrown)
  for (const kind of KINDS)
    for (const variant of VARIANTS[kind]) {
      for (const v of verticesOf(variant.leafy)) {
        assert.equal(v.canopy, v.leaf, `${kind}: in leaf the crown is the leaves`)
        assert.ok(Math.abs(v.bend - Math.min(1, Math.max(0, v.at.y))) < 1e-6)
      }
      if (variant.bare === undefined) continue
      for (const v of verticesOf(variant.bare)) {
        assert.equal(v.leaf, 0, `${kind}: a bare crown has no leaves`)
        assert.equal(v.canopy, Math.abs(v.red - bareCrown) < 1e-6 ? 1 : 0)
      }
    }
  for (const snag of Object.values(SNAGS))
    for (const v of verticesOf(snag))
      assert.deepEqual([v.canopy, v.leaf], [0, 0], "a snag has no crown")
})

test("tree models: each crown fills its unit crown space, base 0 to top 1, reaching 1 from the trunk's axis at most, its middle within 10% of that off the axis", () => {
  for (const kind of KINDS)
    for (const variant of VARIANTS[kind]) {
      const crown = verticesOf(variant.leafy).filter(({ leaf }) => leaf === 1)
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

test("tree models: every read of a variant's look gives the one model its trees share", () => {
  for (const variants of Object.values(VARIANTS))
    for (const variant of variants) {
      assert.equal(variant.leafy, variant.leafy)
      assert.equal(variant.bare, variant.bare)
      assert.equal(variant.dead, variant.dead)
    }
})

test("tree models: once uploaded a model drops its arrays and keeps its bounding sphere, and a restored context gets the same arrays back", () => {
  const models = [VARIANTS.broadleaf[1]!.leafy, VARIANTS.willow[2]!.bare!, SNAGS.conifer]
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
