import assert from "node:assert/strict"
import { test } from "node:test"

import { segDist2 } from "../../../sim/collide.ts"
import { signedArea } from "../../../tools/geometry.ts"
import { type Skeleton, skeletonOf } from "../skeleton.ts"
import {
  CHEVRON,
  CURVED,
  E,
  HEXAGON,
  L,
  oblong,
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

/** A plus, its four arms 4 m wide and long: four reflex corners whose walls meet all at once. */
const PLUS = [4, 0, 8, 0, 8, 4, 12, 4, 12, 8, 8, 8, 8, 12, 4, 12, 4, 8, 0, 8, 0, 4, 4, 4]
/** A regular octagon 6 m across its corners: every wall meets every other at its middle. */
const OCTAGON = Array.from({ length: 8 }, (_, k) => [
  3 * Math.cos((k * Math.PI) / 4),
  3 * Math.sin((k * Math.PI) / 4),
]).flat()

const SHAPES = {
  oblong: oblong(12, 8),
  square: oblong(9, 9),
  L,
  T,
  U,
  Z,
  E,
  STEP,
  SKEWED,
  WEDGE,
  CURVED,
  CHEVRON,
  HEXAGON,
  RHOMBOID,
  SURVEYED,
  PLUS,
  OCTAGON,
}

/** The ring `ring` the other way round, starting from the same corner. */
const reversed = (ring: ReadonlyArray<number>): Array<number> => {
  const n = ring.length / 2
  return Array.from({ length: n }, (_, k) => [
    ring[2 * ((n - k) % n)]!,
    ring[2 * ((n - k) % n) + 1]!,
  ]).flat()
}

/** What is wrong with `skeleton` as the roof over `ring`, each fault in words. */
const faultsOf = (ring: ReadonlyArray<number>, { knots, faces, peak }: Skeleton): Array<string> => {
  const faults: Array<string> = [],
    n = ring.length / 2,
    turn = signedArea(
      Array.from({ length: n }, (_, k) => [ring[2 * k]!, ring[2 * k + 1]!] as const),
    ),
    whole = Math.abs(turn)
  let covered = 0
  for (const [k, face] of faces.entries()) {
    const [ax, ay, bx, by] = [
        ring[2 * k]!,
        ring[2 * k + 1]!,
        ring[(2 * k + 2) % (2 * n)]!,
        ring[(2 * k + 3) % (2 * n)]!,
      ],
      len = Math.hypot(bx - ax, by - ay)
    // Anticlockwise from the wall's two ends: from its first on a ring that runs so, else its second.
    const ends = face.slice(0, 2).map((at) => knots[at]!),
      [first, second] = turn > 0 ? [ends[0], ends[1]] : [ends[1], ends[0]],
      onWall =
        ends.every(([, , t]) => t === 0) &&
        Math.hypot(first![0] - ax, first![1] - ay) < 1e-9 &&
        Math.hypot(second![0] - bx, second![1] - by) < 1e-9
    if (!onWall) faults.push(`face ${k} does not start on its wall`)
    for (const at of face) {
      const [x, y, t] = knots[at]!,
        off = Math.abs((x - ax) * (by - ay) - (y - ay) * (bx - ax)) / len
      if (Math.abs(off - t) > 1e-4) faults.push(`face ${k}'s knot ${at} is ${t} m up, ${off} m in`)
    }
    covered += Math.abs(signedArea(face.map((at) => [knots[at]![0], knots[at]![1]] as const)))
  }
  if (Math.abs(covered - whole) > 1e-6 * whole) faults.push(`faces cover ${covered} of ${whole} m²`)
  for (const [at, [x, y, t]] of knots.entries()) {
    let near = Number.POSITIVE_INFINITY
    for (let k = 0; k < n; k++)
      near = Math.min(
        near,
        segDist2(
          x,
          y,
          ring[2 * k]!,
          ring[2 * k + 1]!,
          ring[(2 * k + 2) % (2 * n)]!,
          ring[(2 * k + 3) % (2 * n)]!,
        ).d2,
      )
    if (t > Math.sqrt(near) + 1e-6)
      faults.push(`knot ${at} is ${t} m up, ${Math.sqrt(near)} m from the walls`)
  }
  if (Math.abs(peak - Math.max(...knots.map(([, , t]) => t))) > 1e-12)
    faults.push("the peak is no knot's")
  return faults
}

test("each wall's face starts on it and lies in its plane, and the faces' areas add up to the footprint's, either way round and whichever way it faces", () => {
  for (const [name, shape] of Object.entries(SHAPES))
    for (const angle of [0, 0.7, 2.5])
      for (const ring of [
        placed(shape, angle, 1200, -800),
        reversed(placed(shape, angle, 1200, -800)),
      ]) {
        const skeleton = skeletonOf(ring),
          what = `${name} at ${angle}${ring[2] === placed(shape, angle, 1200, -800)[2] ? "" : ", turned"}`
        assert.ok(skeleton !== undefined, `${what}: none`)
        assert.deepEqual(faultsOf(ring, skeleton), [], what)
      }
})

test("a rectangle's walls meet along a ridge half its width up, a square's and an octagon's at their middle", () => {
  const ridged = skeletonOf(oblong(12, 8))!
  assert.equal(ridged.peak, 4)
  assert.deepEqual(
    ridged.faces.map((face) => face.length),
    [4, 3, 4, 3],
    "a slope along each long wall, a hip at each end",
  )
  for (const [ring, middle] of [
    [oblong(9, 9), [4.5, 4.5]],
    [OCTAGON, [0, 0]],
  ] as const) {
    const { knots, faces } = skeletonOf(ring)!,
      top = knots.filter(([, , t]) => t > 0)
    assert.equal(top.length, 1, "one point")
    assert.ok(Math.hypot(top[0]![0] - middle[0], top[0]![1] - middle[1]) < 1e-9)
    assert.ok(faces.every((face) => face.length === 3))
  }
})

test("a point repeated, or a wall under 0.01 mm, has no face, and the walls either side close over it", () => {
  const ring = [0, 0, 12, 0, 12 + 1e-6, 0, 12, 8, 0, 8],
    skeleton = skeletonOf(ring)!
  assert.deepEqual(skeleton.faces[1], [])
  assert.equal(skeleton.peak, 4)
})

test("an outline that crosses itself, or doubles back on itself in a spike, has none", () => {
  // A figure of eight, and a wall that crosses another 6 m along it.
  assert.equal(skeletonOf([0, 0, 10, 0, 0, 10, 10, 10]), undefined)
  assert.equal(skeletonOf([0, 0, 10, 0, 10, 10, 4, -4]), undefined)
  // A borgo house of the map whose outline runs back 0.1 m along a wall 8.6 m long.
  assert.equal(skeletonOf([0, 0, -3, -6.9, -0.1, -8.5, 0, 0.1]), undefined)
})
