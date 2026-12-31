import assert from "node:assert/strict"
import { test } from "node:test"

import { pointInRing, segDist2 } from "../../../sim/collide.ts"
import type { Building } from "../../../sim/map/index.ts"
import { signedArea } from "../../../tools/geometry.ts"
import { Triangles } from "../../geometry.ts"
import { drawRoof } from "../roof-mesh.ts"
import { flatRoof, type Roof, type RoofForm, roofOf, type RoofStyle } from "../roofs.ts"
import { faultsOf } from "./roof-checks.ts"
import {
  CHEVRON,
  CURVED,
  facesOf,
  HEXAGON,
  L,
  oblong,
  over,
  placed,
  RHOMBOID,
  SKEWED,
  STEP,
  SURVEYED,
  T,
  U,
  WEDGE,
  Z,
} from "./shapes.ts"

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
/** The point of flat ring `ring` at index `k`, wrapping round. */
const wrapped = (ring: ReadonlyArray<number>, k: number): [number, number] => [
  ring[k % ring.length]!,
  ring[(k + 1) % ring.length]!,
]
/** Whether (x, y) lies farther than `d` m from `ring` and outside it. */
const beyond = (ring: ReadonlyArray<number>, x: number, y: number, d: number): boolean => {
  if (pointInRing(x, y, ring)) return false
  for (let k = 0, n = ring.length; k < n; k += 2)
    if (segDist2(x, y, ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!).d2 <= d * d)
      return false
  return true
}
/** Whether two sides of the polygon `corners` that share no corner cross. */
const twisted = (corners: ReadonlyArray<ReadonlyArray<number>>): boolean => {
  const n = corners.length,
    side = (p: ReadonlyArray<number>, q: ReadonlyArray<number>, r: ReadonlyArray<number>) =>
      Math.sign((q[0]! - p[0]!) * (r[1]! - p[1]!) - (q[1]! - p[1]!) * (r[0]! - p[0]!))
  for (let i = 0; i < n; i++)
    for (let j = i + 2; j < n - (i === 0 ? 1 : 0); j++) {
      const [a, b, c, d] = [corners[i]!, corners[(i + 1) % n]!, corners[j]!, corners[(j + 1) % n]!]
      if (side(c, d, a) * side(c, d, b) < 0 && side(a, b, c) * side(a, b, d) < 0) return true
    }
  return false
}

/** How far (x, y) lies from each wall `k` of `shape`, nearest first, m. */
const wallsFrom = (shape: ReadonlyArray<number>, x: number, y: number) =>
  Array.from({ length: shape.length / 2 }, (_, k) => ({
    k,
    d: Math.sqrt(segDist2(x, y, shape[2 * k]!, shape[2 * k + 1]!, ...wrapped(shape, 2 * k + 2)).d2),
  })).sort((p, q) => p.d - q.d)
/** The heights of the drawn `faces` of a roof over a shape `placed` at `angle` by (40, −70), over the shape's point (x, y). */
const heightsOver =
  (faces: ReturnType<typeof drawnRoof>, angle: number) =>
  (x: number, y: number): Array<number> =>
    faces.flatMap(
      (face) => over([face], ...(placed([x, y], angle, 40, -70) as [number, number])) ?? [],
    )
/** Where, on a 0.5 m grid inside `shape` (no point of it below 0) and over 5 cm from its walls, a roof of the `heights` falls under the eaves' line. */
const sunk = (
  shape: ReadonlyArray<number>,
  heights: (x: number, y: number) => ReadonlyArray<number>,
) => {
  const low: Array<string> = [],
    [w, d] = [0, 1].map((at) => Math.max(...shape.filter((_, k) => k % 2 === at)))
  for (let x = 0.25; x < w!; x += 0.5)
    for (let y = 0.25; y < d!; y += 0.5)
      if (pointInRing(x, y, shape) && wallsFrom(shape, x, y)[0]!.d > 0.05) {
        const h = Math.min(...heights(x, y))
        if (h < EAVE - 1e-6) low.push(`${h - EAVE} m at ${x}, ${y}`)
      }
  return low
}
/** A notch of 307°, and a slot whose bottom, 0.4 m wide, is shorter than its eave's ends are apart. */
const NOTCHES = {
  vee: [0, 0, 12, 0, 12, 8, 9.5, 8, 6, 1, 2.5, 8, 0, 8],
  slot: [0, 0, 12, 0, 12, 8, 9.5, 8, 6.2, 1, 5.8, 1, 2.5, 8, 0, 8],
}

const FORMS: ReadonlyArray<RoofForm> = ["hip", "gable", "shed", "pyramid", "flat"]
/** Footprints of no right-angled wings. */
const ODD = { WEDGE, CURVED, CHEVRON, HEXAGON, RHOMBOID, SURVEYED }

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
  for (const shape of [oblong(12, 8), L, T, U, Z, STEP, ...Object.values(ODD)])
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

test("a footprint with a courtyard, or deeper than 24 m, its wings or its ridge, is flat behind a parapet", () => {
  const court = { holes: [[4, 3, 4, 5, 8, 5, 8, 3]] }
  for (const b of [
    on(oblong(12, 8), court),
    on(oblong(40, 25)),
    on(placed(L.map((m) => 3.2 * m))),
    on(placed(CHEVRON.map((m) => 3 * m))),
  ])
    for (const form of FORMS) {
      const { roof, faces } = roofed(b, form)
      assert.equal(roof.form, "flat")
      assert.ok(roof.rise > 0.5, "a parapet over the eaves")
      assert.ok(faces.every(({ up }) => Math.abs(up - 1) < 1e-9))
    }
  assert.equal(roofed(on(oblong(40, 23)), "hip").roof.form, "hip")
})

test("a footprint of no right-angled wings is hipped: a slope from every wall at its pitch, closed over the footprint, its eaves past the walls in their slopes' planes", () => {
  for (const [name, shape] of Object.entries(ODD))
    for (const form of FORMS.filter((f) => f !== "flat"))
      for (const angle of [0, 0.7, 2.5]) {
        const ring = placed(shape, angle, 40, -70),
          b = on(ring),
          { roof, faces } = roofed(b, form),
          what = `${form} over ${name} at ${angle}`
        assert.equal(roof.form, "skeleton", what)
        assert.deepEqual(faultsOf(b, roof, EAVE), [], what)
        const top = Math.max(...faces.flatMap(({ at }) => [at[1]!, at[4]!, at[7]!]))
        assert.ok(Math.abs(top - EAVE - roof.rise) < 1e-6, `${what}: drawn to ${top - EAVE}`)
        assert.ok(roof.rise > 1, `${what}: ${roof.rise} m up`)
        assert.ok(
          faces.every(({ up }) => up >= -1e-9),
          `${what}: no face looks down`,
        )
        assert.ok(steepest(faces) <= TILED.pitch + 1e-6, `${what}: ${steepest(faces)}`)
        // Half the eaves out from the middle of each wall, the roof lies half the eaves' fall under them.
        const out = TILED.eaves / 2,
          // Outward is right of an anticlockwise ring's walls, left of a clockwise one's.
          turn = Math.sign(
            signedArea(ring.flatMap((v, k) => (k % 2 === 0 ? [[v, ring[k + 1]!]] : []))),
          )
        for (let k = 0, n = ring.length; k < n; k += 2) {
          const [ax, ay, bx, by] = [ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!],
            len = Math.hypot(bx - ax, by - ay)
          if (len < 2) continue
          const x = (ax + bx) / 2 + (turn * out * (by - ay)) / len,
            y = (ay + by) / 2 - (turn * out * (bx - ax)) / len,
            h = over(faces, x, y)
          assert.ok(
            h !== undefined && Math.abs(h - (EAVE - out * TILED.pitch)) < 1e-6,
            `${what}: wall ${k / 2}'s eave ${h === undefined ? "missing" : h - EAVE}`,
          )
        }
      }
})

test("at a notch the eaves meet on the line between their walls, none reaches in past a wall, and none crosses itself", () => {
  for (const [name, shape] of Object.entries(NOTCHES))
    for (const angle of [0, 1.1]) {
      const b = on(placed(shape, angle, 40, -70)),
        { roof, faces } = roofed(b, "hip"),
        heights = heightsOver(faces, angle),
        walls = shape.length / 2,
        what = `${name} at ${angle}`
      assert.equal(roof.form, "skeleton", what)
      assert.ok(
        roof.form === "skeleton" && !roof.facets.some(twisted),
        `${what}: a slope crosses itself`,
      )
      assert.deepEqual(faultsOf(b, roof, EAVE), [], what)
      assert.ok(
        faces.every(({ up }) => up >= -1e-9),
        `${what}: no face looks down`,
      )
      assert.deepEqual(sunk(shape, heights), [], what)
      // In the notch's bottom the eave of the nearest wall alone, off the line halfway to the next,
      // where the walls within the eaves are its neighbours: the slot's two sides overlap there.
      for (let x = 4.525; x < 7.5; x += 0.05)
        for (let y = 1.025; y < 2.5; y += 0.05) {
          const [near, ...rest] = wallsFrom(shape, x, y),
            others = rest.filter(({ d }) => d < TILED.eaves + 0.02)
          if (
            pointInRing(x, y, shape) ||
            near!.d > TILED.eaves - 0.02 ||
            rest[0]!.d - near!.d < 0.02 ||
            others.some(
              ({ k }) => (k - near!.k + walls) % walls !== 1 && (near!.k - k + walls) % walls !== 1,
            )
          )
            continue
          const up = heights(x, y)
          assert.equal(up.length, 1, `${what}: ${up.length} eaves at ${x}, ${y}`)
          assert.ok(
            Math.abs(up[0]! - (EAVE - near!.d * TILED.pitch)) < 1e-6,
            `${what}: at ${x}, ${y}`,
          )
        }
    }
})

test("in a notch an eave beside a wall another building stands against ends square where that wall runs on, and on its line where it turns back", () => {
  // The chevron's notch turns 44° and the vee's 127°, the wall past each shared.
  for (const [name, shape, k] of [
    ["chevron", CHEVRON, 1],
    ["vee", NOTCHES.vee, 4],
  ] as const)
    for (const angle of [0, 1.1]) {
      const b = on(placed(shape, angle, 40, -70), { shared: [k] }),
        { roof, faces } = roofed(b, "hip"),
        heights = heightsOver(faces, angle),
        [ax, ay] = wrapped(shape, 2 * k),
        [bx, by] = wrapped(shape, 2 * k + 2),
        len = Math.hypot(bx - ax, by - ay),
        what = `${name} at ${angle}`
      assert.equal(roof.form, "skeleton", what)
      assert.deepEqual(faultsOf(b, roof, EAVE), [], what)
      assert.deepEqual(sunk(shape, heights), [], what)
      // Past the shared wall no roof but the other walls' eaves.
      for (let s = 0.05; s < len; s += 0.05)
        for (const w of [0.02, 0.1, 0.3]) {
          const x = ax + ((bx - ax) * s + (by - ay) * w) / len,
            y = ay + ((by - ay) * s - (bx - ax) * w) / len
          if (wallsFrom(shape, x, y).some((wall) => wall.k !== k && wall.d < TILED.eaves + 0.02))
            continue
          assert.deepEqual(heights(x, y), [], `${what}: roof over the neighbour at ${x}, ${y}`)
        }
    }
})

test("a hipped roof keeps to the walls other buildings stand against, with no overhang there", () => {
  // The curved row's house, neighbours against both its sides.
  const b = on(CURVED, { shared: [3, 7] }),
    { roof, faces } = roofed(b, "gable")
  assert.equal(roof.form, "skeleton")
  assert.deepEqual(faultsOf(b, roof, EAVE), [])
  for (const x of [3.69, 20.31])
    assert.equal(over(faces, x, 4.5), undefined, `roof over the neighbour at ${x}, 4.5`)
  assert.ok(over(faces, 12, 1.66) !== undefined, "the front's eaves")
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
