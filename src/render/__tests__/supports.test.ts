import assert from "node:assert/strict"
import { test } from "node:test"

import { DECK_SLAB } from "../../sim/map/index.ts"
import { ABUTMENT, COLUMN, type Supports } from "../../sim/map/supports.ts"
import { emptySink } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { drawSupports } from "../supports.ts"
import { residentAround } from "../testing.ts"

// A deck along x from the map's origin, 40 m long in two segments, 12 m over the ground at its middle.
const AT = { x: 0, y: 0 }
residentAround([AT], 60)
const TOP = terrainY(20, 0) + 12,
  UNDER = TOP - DECK_SLAB.depth

/** The corners drawn for `supports` under the deck's segments k0 … k1, 6 m wide and in one chunk: x along it, y up, z across it. */
const drawn = (supports: Supports | undefined, k0 = 0, k1 = 1, concrete = true) => {
  const sink = emptySink()
  drawSupports(
    () => sink,
    { pts: [0, 0, 15, 0, 40, 0], y: () => TOP, width: 6, hex: 0xffffff, concrete, supports },
    k0,
    k1,
  )
  const { position } = sink.solid
  return Array.from({ length: position.length / 3 }, (_, v) => ({
    x: position[3 * v]!,
    y: position[3 * v + 1]!,
    z: position[3 * v + 2]!,
  }))
}
/** Half the slab's width, m. */
const SLAB = 3 + DECK_SLAB.margin
/** How far apart two numbers of the drawing may be, m. */
const NEAR = 1e-6

test("drawSupports: nothing without supports; an abutment and a pier run from the deck's underside into the ground", () => {
  assert.deepEqual(drawn(undefined), [])
  for (const supports of [{ abutments: [ABUTMENT] }, { piers: [20], shafts: true }] as const) {
    const corners = drawn(supports)
    assert.ok(Math.abs(Math.max(...corners.map(({ y }) => y)) - UNDER) < NEAR)
    const feet = corners.filter(({ y }) => y < TOP - 6)
    assert.ok(feet.length > 0)
    for (const { x, y, z } of feet) assert.ok(y < terrainY(x, -z), `a foot at ${y} m, over ground`)
  }
})

test("drawSupports: a masonry pier is as wide as the slab, a concrete shaft narrower under a cap, a footbridge's with none", () => {
  const widthAt = (corners: ReturnType<typeof drawn>, low: number, high: number) =>
    2 * Math.max(...corners.filter(({ y }) => y > low && y < high).map(({ z }) => Math.abs(z)))
  const top = [UNDER - 0.1, UNDER + 0.1] as const,
    foot = [-Infinity, UNDER - 5] as const,
    masonry = drawn({ piers: [20] }, 0, 1, false),
    shaft = drawn({ piers: [20], shafts: true }),
    footbridge = drawn({ piers: [20], shafts: true }, 0, 1, false)
  assert.ok(Math.abs(widthAt(masonry, ...top) - 2 * SLAB) < NEAR)
  assert.ok(Math.abs(widthAt(masonry, ...foot) - 2 * SLAB) < NEAR)
  assert.ok(widthAt(shaft, ...foot) < 1.3 * SLAB)
  assert.ok(widthAt(shaft, ...top) > 1.6 * SLAB, "its cap")
  assert.ok(widthAt(footbridge, ...top) < 1.3 * SLAB, "no cap")
})

test("drawSupports: columns stand off the line to their own side, under one beam", () => {
  const corners = drawn({ columns: [20, 2.5, 20, -2.5] }),
    feet = corners.filter(({ y }) => y < UNDER - 5)
  // Left of a line along x is render −z.
  assert.ok(feet.some(({ z }) => z < -2) && feet.some(({ z }) => z > 2))
  assert.ok(feet.every(({ z }) => Math.abs(Math.abs(z) - 2.5) < COLUMN + NEAR))
  const one = drawn({ columns: [20, 2.5] })
  assert.equal(corners.length - one.length, 4 * 6, "the second adds its four sides, no beam")
  assert.ok(one.some(({ y, z }) => Math.abs(y - UNDER) < NEAR && z > 3))
})

test("drawSupports: an arch hangs its rise under the slab at its ends and touches it at its crown, whole across a vertex whichever segments are drawn", () => {
  const supports = { arches: [5, 25, 6] },
    corners = drawn(supports, 0, 1, false),
    lowest = (x: number) =>
      Math.min(...corners.filter((c) => Math.abs(c.x - x) < NEAR).map(({ y }) => y))
  assert.ok(Math.abs(lowest(5) - (UNDER - 6)) < NEAR)
  assert.ok(Math.abs(lowest(25) - (UNDER - 6)) < NEAR)
  assert.ok(Math.abs(lowest(15) - UNDER) < NEAR)
  const parts = [...drawn(supports, 0, 0, false), ...drawn(supports, 1, 1, false)]
  assert.deepEqual(parts, corners)
})
