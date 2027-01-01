import assert from "node:assert/strict"
import { test } from "node:test"

import type { WaterF } from "../features.ts"
import { turnDownhill } from "../uphill-water.ts"
import { waterProfiles } from "../water.ts"

/** A stream through `xs` along the x axis, each vertex an OSM node named by its x. */
const stream = (id: number, ...xs: ReadonlyArray<number>): WaterF => ({
  id,
  kind: "stream",
  w: 2,
  bed: 3,
  depth: 0.2,
  pts: xs.map((x) => ({ id: `n${x}`, x, y: 0 })),
})
/** Ground that climbs 1 m every 2 m of x. */
const hill = (x: number) => x / 2

const drawn = (water: ReadonlyArray<WaterF>) =>
  turnDownhill(water, hill).map(({ pts }) => pts.map(({ x }) => x))

// Regression: OSM draws the stream 788260386 beside the SP52 up its valley, 34 m over 53, and its
// surface held its first vertex's level under the hill: a trench 34.8 m deep beside the road.
test("turnDownhill: a stream drawn uphill runs down its ground, not in a trench at its foot's level", () => {
  const deepest = (water: ReadonlyArray<WaterF>) => {
    const { x, z } = waterProfiles(water, hill)[0]!
    return Math.max(...x.map((at, k) => hill(at) - z[k]!))
  }
  const uphill = [stream(1, 0, 30, 60)]
  assert.ok(deepest(uphill) > 25, `${deepest(uphill).toFixed(1)} m as drawn`)
  const turned = deepest(turnDownhill(uphill, hill))
  assert.ok(turned < 1, `${turned.toFixed(1)} m turned`)
})

test("turnDownhill: a stream drawn downhill, or up no more than 10 m, stays as drawn", () => {
  assert.deepEqual(drawn([stream(1, 60, 30, 0), stream(2, 100, 120)]), [
    [60, 30, 0],
    [100, 120],
  ])
})

// Regression: past the listed tiles the DTM's edge is drawn on, and the Canale di Suvero, which falls
// 213 m to it, read a mountain there: turned, the catchments burned it flat at its foot's level.
test("turnDownhill: a stream that climbs only on ground drawn on past the tiles stays as drawn", () => {
  const falls = [stream(1, 0, 60, 120)],
    ground = (x: number) => (x <= 60 ? -x / 2 : x)
  const ends = (real?: (x: number) => boolean) =>
    turnDownhill(falls, ground, real)[0]!.pts.map(({ x }) => x)
  assert.deepEqual(ends(), [120, 60, 0], "its ends alone read uphill")
  assert.deepEqual(
    ends((x) => x <= 60),
    [0, 60, 120],
  )
  assert.deepEqual(
    ends((x) => x >= 60),
    [0, 60, 120],
  )
})

test("turnDownhill: a stream drawn uphill turns only where the water it touches keeps its way down", () => {
  // Off a stream that runs on past its foot: turned, it is that stream's tributary.
  assert.deepEqual(drawn([stream(1, 40, 80), stream(2, 90, 40, 0)])[0], [80, 40])
  // Fed at its foot by a stream that ends there: turned, both would end against each other.
  assert.deepEqual(drawn([stream(1, 40, 80), stream(2, 0, 40)])[0], [40, 80])
  // Joined at its top: the water from there would lose the way it is drawn to run on.
  assert.deepEqual(drawn([stream(1, 40, 80), stream(2, 80, 100)])[0], [40, 80])
})
