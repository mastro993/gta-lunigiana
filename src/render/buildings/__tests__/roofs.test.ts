import assert from "node:assert/strict"
import { test } from "node:test"

import type { Building } from "../../../sim/map/index.ts"
import { Triangles } from "../../geometry.ts"
import { drawRoof } from "../roof-mesh.ts"
import { type Roof, type RoofForm, roofOf, type RoofStyle, wallTop } from "../roofs.ts"
import { facesOf, L, oblong, over, placed, T, U, WEDGE, Z } from "./shapes.ts"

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
/** Points 0.05 m inside the outline, all along it, and its middle. */
const within = (ring: ReadonlyArray<number>): Array<readonly [number, number]> => {
  const points: Array<readonly [number, number]> = []
  for (let k = 0; k < ring.length; k += 2) {
    const dx = ring[(k + 2) % ring.length]! - ring[k]!,
      dy = ring[(k + 3) % ring.length]! - ring[k + 1]!,
      len = Math.hypot(dx, dy)
    for (let s = 0.1; s < len; s += 0.7)
      points.push([
        ring[k]! + (dx * s) / len - (dy * 0.05) / len,
        ring[k + 1]! + (dy * s) / len + (dx * 0.05) / len,
      ])
  }
  return points
}

const FORMS: ReadonlyArray<RoofForm> = ["hip", "gable", "shed", "pyramid", "flat"]

test("every form covers its walls, meets their tops and peaks at its rise, on a rectangle and on wings, whichever way they face", () => {
  for (const shape of [oblong(12, 8), oblong(9, 9), L, T, U, Z])
    for (const form of FORMS)
      for (const angle of [0, 0.7, 2.5]) {
        const b = on(placed(shape, angle, 40, -70)),
          { roof, faces } = roofed(b, form),
          what = `${form} over ${shape.length / 2} corners at ${angle}`
        for (const [x, y] of within(b.outer)) {
          const h = over(faces, x, y)
          assert.ok(h !== undefined, `${what}: a hole at ${x.toFixed(1)}, ${y.toFixed(1)}`)
        }
        for (let k = 0; k < b.outer.length; k += 2) {
          const n = b.outer.length,
            [ax, ay, bx, by] = [
              b.outer[k]!,
              b.outer[k + 1]!,
              b.outer[(k + 2) % n]!,
              b.outer[(k + 3) % n]!,
            ]
          if (roof.form === "flat" || roof.form === "pyramid") continue
          for (const [t, rise] of wallTop(roof, ax, ay, bx, by)) {
            const h = over(faces, ax + (bx - ax) * t, ay + (by - ay) * t)!
            const gap = h - EAVE - rise
            assert.ok(
              gap > -1e-6 && gap < 0.05,
              `${what}: the wall ${rise} up, the roof ${h - EAVE}`,
            )
          }
        }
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

test("a ruin has no roof: its floor lies under its walls' top", () => {
  const { roof, faces } = roofed(on(oblong(8, 6)), "gable", { pitch: 0.4, eaves: 0, sunk: 1.5 })
  assert.equal(roof.rise, 0)
  assert.ok(over(faces, 4, 3)! < EAVE - 1)
})
