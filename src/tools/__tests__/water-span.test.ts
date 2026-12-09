// The flow width of a waterway in a river polygon (water-span.ts): the polygon's width, the
// diameter of the widest circle inside it that holds the point.
import assert from "node:assert/strict"
import { test } from "node:test"

import { flowWidths, polygonWidth } from "../water-span.ts"

/** A river 100 m wide along x from −500 to 500, a square island of 20 m at its middle, a 10 m creek's polygon running in from the north. */
const RIVER = [-500, -50, 500, -50, 500, 50, -500, 50]
const ISLAND = [-10, -10, 10, -10, 10, 10, -10, 10]
const WITH_CREEK = [-500, -50, 500, -50, 500, 50, 5, 50, 5, 300, -5, 300, -5, 50, -500, 50]

test("polygonWidth: a straight river's width is the same across it and along it, from the middle to its bank", () => {
  const width = polygonWidth([RIVER])
  for (const [x, y] of [
    [0, 0],
    [200, 30],
    [-300, -49.9],
    [450, 49.9],
  ] as const)
    assert.ok(Math.abs(width(x, y) - 100) < 1, `${width(x, y)} m at (${x}, ${y})`)
})

test("polygonWidth: an island takes its share off the river's width, not the river down to the channel beside it, and a creek running in has the river's width where it meets it, not the river's length", () => {
  const river = polygonWidth([RIVER, ISLAND])
  // Beside the island the widest circle (100 m across) holds it: 400 m² of its 7,854, so 95 m of water. A river's wide water spreads over the channels either side of an island.
  assert.ok(Math.abs(river(0, 30) - 95) < 1.5, `${river(0, 30)} m by the island`)
  assert.ok(Math.abs(river(300, 0) - 100) < 1)
  const creek = polygonWidth([WITH_CREEK])
  assert.ok(Math.abs(creek(0, 200) - 10) < 1, `${creek(0, 200)} m up the creek`)
  assert.ok(Math.abs(creek(0, 49) - 100) < 1, `${creek(0, 49)} m at its mouth`)
})

test("polygonWidth: the same bits however the point is asked, and on a ring's edge the width inside it", () => {
  const width = polygonWidth([RIVER])
  assert.equal(width(123.4, 5.6), width(123.4, 5.6))
  assert.ok(Math.abs(width(0, -50) - 100) < 1)
})

test("flowWidths: a vertex in a river polygon takes its width when that is wider than the line's, the rest keep w, and a line with none inside has no table", () => {
  const polygons = [{ rings: [RIVER], width: polygonWidth([RIVER]) }]
  const span = flowWidths([-700, 0, 0, 0, 700, 0], 25, polygons)
  assert.equal(span?.[0], 25)
  assert.ok(Math.abs((span?.[1] ?? 0) - 100) < 1)
  assert.equal(span?.[2], 25)
  // A polygon narrower than the line never deepens it.
  assert.equal(flowWidths([0, 0, 10, 0], 150, polygons), undefined)
  assert.equal(flowWidths([0, 200, 0, 300], 25, polygons), undefined)
})
