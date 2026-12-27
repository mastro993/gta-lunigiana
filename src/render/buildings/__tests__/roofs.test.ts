import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing, segDist2 } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { Triangles } from "../../geometry.ts"
import { drawRoof } from "../roof-mesh.ts"
import { flatRoof, type Roof, type RoofForm, roofOf, type RoofStyle } from "../roofs.ts"
import { faultsOf } from "./roof-checks.ts"
import { facesOf, L, oblong, over, placed, SKEWED, STEP, T, U, WEDGE, Z } from "./shapes.ts"

const TILED: RoofStyle = { pitch: 0.4, eaves: 0.5 },
  METAL: RoofStyle = { pitch: 0.12, eaves: 0.3, metal: true }
const EAVE = 10,
  ROOF = 0x0000ff,
  WALL = 0x00ff00

/** A building 6 m to its eaves over `outer`. */
const on = (outer: ReadonlyArray<number>, more: Partial<Building> = {}): Building => ({
  id: 1,
  type: "borgo",
  h: 6,
  z0: 0,
  outer,
  ...more,
})
const drawnRoof = (b: Building, roof: Roof) => {
  const tris = new Triangles()
  drawRoof(tris, b, roof, EAVE, ROOF, WALL)
  return facesOf(tris)
}
const roofed = (b: Building, form: RoofForm, style = TILED) => {
  const roof = roofOf(b, form, style, b.h)
  return { roof, faces: drawnRoof(b, roof) }
}
/** Whether (x, y) lies farther than `d` m from `ring` and outside it. */
const beyond = (ring: ReadonlyArray<number>, x: number, y: number, d: number): boolean => {
  if (pointInRing(x, y, ring)) return false
  for (let k = 0, n = ring.length; k < n; k += 2)
    if (segDist2(x, y, ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!).d2 <= d * d)
      return false
  return true
}

const FORMS: ReadonlyArray<RoofForm> = ["hip", "gable", "shed", "pyramid", "flat"]

test("every form covers its walls, which never stand over it, and peaks at its rise, on a rectangle and on wings, whichever way they face", () => {
  for (const shape of [oblong(12, 8), oblong(9, 9), L, T, U, Z, SKEWED, STEP])
    for (const form of FORMS)
      for (const angle of [0, 0.7, 2.5]) {
        const b = on(placed(shape, angle, 40, -70)),
          { roof, faces } = roofed(b, form),
          what = `${form} over ${shape.length / 2} corners at ${angle}`
        assert.deepEqual(faultsOf(b, roof, EAVE), [], what)
        const top = Math.max(...faces.flatMap(({ at }) => [at[1]!, at[4]!, at[7]!]))
        if (roof.form !== "flat")
          assert.ok(
            Math.abs(top - EAVE - roof.rise) < 1e-6,
            `${what}: drawn to ${top - EAVE}, ${roof.rise} up`,
          )
        assert.ok(
          faces.every(({ up }) => up >= -1e-9),
          `${what}: no face looks down`,
        )
      }
})

// Regression: a wing meeting another along part of its end ran its ridge on into the air beside it, 30 m² of roof over open ground.
test("no roof reaches farther past its walls than its eaves", () => {
  for (const shape of [oblong(12, 8), L, T, U, Z, STEP])
    for (const form of ["hip", "gable"] as const) {
      const b = on(shape),
        { faces } = roofed(b, form)
      for (let x = -4; x < 30; x += 0.37)
        for (let y = -4; y < 30; y += 0.37)
          if (beyond(shape, x, y, TILED.eaves * Math.SQRT2 + 0.01))
            assert.equal(over(faces, x, y), undefined, `${form}: roof over ${x}, ${y}`)
    }
})

test("a wing's ridge runs into the slope of the wing it joins, and its gables close where no wall climbs to them", () => {
  // The T's stem, 6 m wide, meets the bar's 1.6 m high slope 1.2 m up, 3 m in from its eaves.
  const { faces } = roofed(on(T), "gable")
  assert.ok(
    Math.abs(over(faces, 12, 10)! - EAVE - 1.2) < 1e-6,
    "the stem's ridge over its own ground",
  )
  assert.ok(Math.abs(over(faces, 12, 5.5)! - EAVE - 1.2) < 1e-6, "and on into the bar's slope")
  const tris = new Triangles(),
    b = on(T),
    roof = roofOf(b, "gable", TILED, 6)
  drawRoof(tris, b, roof, EAVE, ROOF, WALL)
  // The stem's free end and the bar's two, over the walls' own tops.
  assert.equal(facesOf(tris, WALL).filter(({ up }) => Math.abs(up) < 1e-6).length, 3)
})

test("a roof does not lie over a neighbour whose wall is set in: the footprint splits, or a metal roof follows it", () => {
  // 90% of its rectangle, a neighbour in the notch.
  const notched = [0, 0, 20, 0, 20, 6, 15, 6, 15, 10, 0, 10]
  assert.ok(
    over(roofed(on(notched), "hip").faces, 18, 8) !== undefined,
    "with no neighbour it is one roof",
  )
  for (const style of [TILED, METAL]) {
    const { faces } = roofed(on(notched, { shared: [2, 3] }), "hip", style)
    assert.equal(over(faces, 18, 8), undefined)
    assert.ok(over(faces, 18, 3) !== undefined && over(faces, 7, 8) !== undefined)
  }
  // Slanted walls split into no wings: the metal roof follows the outline.
  const slanted = [0, 0, 30, 0, 30, 12, 24, 12, 18, 20, 0, 20]
  const { roof, faces } = roofed(on(slanted, { shared: [2, 3] }), "gable", METAL)
  assert.equal(roof.form, "shed")
  assert.equal(over(faces, 28, 18), undefined)
})

/** How steep each face is, rise a metre. */
const steepest = (faces: ReturnType<typeof facesOf>) =>
  Math.max(...faces.filter(({ up }) => up > 1e-6).map(({ up }) => Math.sqrt(1 - up * up) / up))

test("no slope passes its pitch, and a metal roof lies at 10° at most over any footprint and any depth", () => {
  for (const shape of [oblong(12, 8), L, T])
    for (const form of FORMS) assert.ok(steepest(roofed(on(shape), form).faces) <= 0.4 + 1e-6)
  const court = { holes: [[10, 10, 10, 20, 20, 20, 20, 10]] }
  for (const b of [
    on(oblong(60, 40)),
    on(WEDGE),
    on(oblong(30, 30), court),
    on(placed(L.map((m) => 3 * m))),
  ]) {
    const { roof, faces } = roofed(b, "gable", METAL)
    assert.notEqual(roof.form, "flat")
    assert.ok(steepest(faces) <= Math.tan((10 * Math.PI) / 180), `${steepest(faces)}`)
    assert.ok(roof.rise > 0.3 && roof.rise <= 2.5)
  }
})

test("a footprint with a courtyard, deeper than 24 m or of no right-angled wings is flat behind a parapet", () => {
  const court = { holes: [[4, 3, 4, 5, 8, 5, 8, 3]] }
  for (const b of [
    on(oblong(12, 8), court),
    on(oblong(40, 25)),
    on(WEDGE),
    on(placed(L.map((m) => 3.2 * m))),
  ])
    for (const form of FORMS) {
      const { roof, faces } = roofed(b, form)
      assert.equal(roof.form, "flat")
      assert.ok(roof.rise > 0.5, "a parapet over the eaves")
      assert.ok(faces.every(({ up }) => Math.abs(up - 1) < 1e-9))
    }
  assert.equal(roofed(on(oblong(40, 23)), "hip").roof.form, "hip")
})

test("a terrace's ridge runs along its street, its gables on the shared walls with no overhang there", () => {
  // A house 6 m wide on the street (edge 0) and 11 m deep, neighbours against its long sides.
  const b = on(oblong(6, 11), { shared: [1, 3] })
  for (const form of ["hip", "gable"] as const) {
    const { roof, faces } = roofed(b, form)
    assert.equal(roof.form, "gable")
    assert.ok(Math.abs(roof.rise - 5.5 * 0.4) < 1e-9, "the ridge across the depth")
    const xs = faces.flatMap(({ at }) => [at[0]!, at[3]!, at[6]!])
    assert.ok(
      Math.min(...xs) >= -1e-9 && Math.max(...xs) <= 6 + 1e-9,
      "nothing over the neighbours",
    )
    assert.ok(Math.abs(over(faces, 3, 5.5)! - EAVE - 2.2) < 1e-6)
    assert.ok(Math.abs(over(faces, 0.1, 5.5)! - EAVE - 2.2) < 1e-6, "ridged up to the shared wall")
  }
  // The last house of the row keeps a hip on its open side.
  assert.equal(roofed(on(oblong(14, 11), { shared: [3] }), "hip").roof.form, "hip")
})

test("a lean-to climbs toward the wall it stands against, else away from its front", () => {
  const leaning = roofed(on(oblong(4, 3), { shared: [2] }), "shed").faces
  assert.ok(over(leaning, 2, 2.9)! > over(leaning, 2, 0.1)! + 0.5)
  const alone = roofed(on(oblong(6, 4), { front: 2 }), "shed").faces
  assert.ok(over(alone, 3, 0.1)! > over(alone, 3, 3.9)! + 0.5)
  // Regression: a front on a short side was not looked at, and 4,525 of the map's 19,201 lean-tos sloped sideways.
  for (const [front, x] of [
    [1, 0.1],
    [3, 11.9],
  ] as const) {
    const { faces } = roofed(on(oblong(12, 8), { front }), "shed")
    assert.ok(over(faces, x, 4)! > over(faces, 12 - x, 4)! + 1, `front ${front}: high at the back`)
    assert.ok(Math.abs(over(faces, 6, 0.1)! - over(faces, 6, 7.9)!) < 1e-6, "and level across")
  }
})

test("a tower's roof peaks over its walls, pitched to the nearest; one with a notch is hipped", () => {
  const octagon = Array.from({ length: 8 }, (_, k) => [
    3 * Math.cos((k * Math.PI) / 4),
    3 * Math.sin((k * Math.PI) / 4),
  ]).flat()
  const { roof, faces } = roofed(on(octagon), "pyramid")
  assert.equal(roof.form, "pyramid")
  assert.ok(
    Math.abs(steepest(faces) - 0.4) < 1e-6 &&
      Math.abs(over(faces, 0, 0)! - EAVE - roof.rise) < 1e-6,
  )
  assert.equal(roofed(on([0, 0, 5, 0, 5, 2.4, 4, 2.4, 4, 5, 0, 5]), "pyramid").roof.form, "hip")
})

test("a ruin has no roof: its floor lies under its walls' top, by half their height at most", () => {
  assert.deepEqual(flatRoof(6, 1.5), { form: "flat", rise: 0, floor: -1.5 })
  assert.deepEqual(flatRoof(2, 1.5), { form: "flat", rise: 0, floor: -1 })
})
