// The check rivers.test.ts (a sample), rivers-walked.map-test.ts (all of Lunigiana) and
// rivers-walked-cesena.map-test.ts run on the river polygons of a tile: where the point lookup reads
// only the edges in the point's band of y and the reaches near its 32 m square (`waterIndex`), it
// answers to the bit as a walk over every edge and every reach does. The points are those a band or
// a square would lose: on each vertex and edge, and where an edge crosses a band's or a square's side.
import assert from "node:assert/strict"
import { isDeepStrictEqual } from "node:util"

import { segDist2 } from "../../collide.ts"
import { mainWater } from "../../map/__tests__/water-oracle.ts"
import { atGrade } from "../../map/ground.ts"
import { TILE } from "../../map/kinds.ts"
import { placeAt } from "../../map/tiles.ts"
import { poolsAt, waterAt } from "../rivers.ts"

type Pool = ReturnType<typeof poolsAt>[number]

/** The rivers at their mean, in a spate and in a great flood, whose water stands widest, m³/s per km². */
const FLOWS = [0.041, 0.6, 2.5]
/** The side of the squares the reaches are gathered by, m (`CELL` in rivers.ts). */
const SQUARE = 32
/** A step off a line, m: under the lattice the build writes a polygon on, over a double's rounding there. */
const HAIR = 1e-9

/** The multiples of `size` from `from` between `a` and `b`. */
const linesBetween = (a: number, b: number, size: number, from = 0): Array<number> => {
  const out: Array<number> = [],
    hi = Math.floor((Math.max(a, b) - from) / size)
  for (let k = Math.ceil((Math.min(a, b) - from) / size); k <= hi; k++) out.push(from + k * size)
  return out
}

/** The points of `rings` a band of y or a square could lose, each with its neighbours a hair off it. */
export const hardPoints = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
): Array<readonly [number, number]> => {
  const out: Array<readonly [number, number]> = []
  const round = (x: number, y: number) =>
    out.push([x, y], [x - HAIR, y], [x + HAIR, y], [x, y - HAIR], [x, y + HAIR])
  for (const ring of rings) {
    const n = ring.length / 2,
      ys = Array.from({ length: n }, (_, k) => ring[2 * k + 1]!)
    const minY = Math.min(...ys),
      // A ring has one band a vertex over its height (`bandsOf` in map/outline.ts).
      band = (Math.max(...ys) - minY) / n
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const ax = ring[2 * j]!,
        ay = ring[2 * j + 1]!,
        bx = ring[2 * i]!,
        by = ring[2 * i + 1]!
      round(bx, by)
      round((ax + bx) / 2, (ay + by) / 2)
      for (const x of linesBetween(ax, bx, SQUARE))
        if (ax !== bx) round(x, ay + ((by - ay) * (x - ax)) / (bx - ax))
      for (const y of [...linesBetween(ay, by, SQUARE), ...linesBetween(ay, by, band, minY)])
        if (ay !== by) round(ax + ((bx - ax) * (y - ay)) / (by - ay), y)
    }
  }
  return out
}

/** `Pool.surface` of a river polygon at (x, y) by a walk over every reach of it, the first on a tie. */
const walkedSurface = (pool: Pool, x: number, y: number): ReturnType<Pool["surface"]> => {
  let r = pool.reaches[0]!,
    t = 0,
    best = Infinity
  for (const reach of pool.reaches) {
    const near = segDist2(x, y, reach.ax, reach.ay, reach.bx, reach.by)
    if (near.d2 < best) [r, t, best] = [reach, near.t, near.d2]
  }
  return {
    bed: r.bedA + (r.bedB - r.bedA) * t,
    stage: r.stageA + (r.stageB - r.stageA) * t,
    ux: r.ux,
    uy: r.uy,
    speed: r.speedA + (r.speedB - r.speedA) * t,
  }
}

/** Fails unless `pool`'s surface at (x, y) is the walk's, to the bit. */
export const assertSurfaceWalked = (pool: Pool, x: number, y: number): void => {
  const got = pool.surface(x, y),
    want = walkedSurface(pool, x, y)
  if (!isDeepStrictEqual(got, want))
    assert.fail(
      `the surface at (${x}, ${y}): ${JSON.stringify(got)}, walked ${JSON.stringify(want)}`,
    )
}

/** What `assertTileWalked` compared: its points, those with a river's water over or under the ground, and those the great flood wets and the mean flow does not. */
export interface Walked {
  points: number
  over: number
  flooded: number
}

/**
 * Asserts that `waterAt` and `Pool.surface` answer as the walks do at the hard points of the river
 * polygons in tile (i, j) and on the corners of its squares over them, adding what it compared to
 * `sum`. The walk's lookup is the oracle's (`mainWater`), over the tile's own water.
 */
export const assertTileWalked = (i: number, j: number, sum: Walked): void => {
  const x0 = i * TILE,
    y0 = j * TILE,
    mx = x0 + TILE / 2,
    my = y0 + TILE / 2
  const rivers = poolsAt(mx, my).filter((p) => p.kind === "river")
  if (rivers.length === 0) return
  const { water, areas } = placeAt(mx, my).vectors
  // The oracle finds a polygon's waterways by their index in the list it is given, not in the map's.
  const at = new Map(water.ids.map((id, k) => [id, k]))
  const walked = mainWater(
    water.items,
    areas.items.map((a) =>
      a.waters === undefined ? a : { ...a, waters: a.waters.map((id) => at.get(id)!) },
    ),
  )
  for (const pool of rivers) {
    const points = hardPoints(pool.rings),
      [minX, minY, maxX, maxY] = pool.box
    if (minX > x0 + TILE || maxX < x0 || minY > y0 + TILE || maxY < y0) continue
    for (const x of linesBetween(Math.max(minX, x0), Math.min(maxX, x0 + TILE), SQUARE))
      for (const y of linesBetween(Math.max(minY, y0), Math.min(maxY, y0 + TILE), SQUARE))
        points.push([x, y], [x - HAIR, y - HAIR])
    for (const [x, y] of points) {
      if (x < x0 || x >= x0 + TILE || y < y0 || y >= y0 + TILE) continue
      const floor = atGrade(x, y)
      const wet = FLOWS.map((q) => {
        const got = waterAt(x, y, floor, q),
          want = walked.at(x, y, floor, q)
        if (!isDeepStrictEqual(got, want))
          assert.fail(
            `the water at (${x}, ${y}) q ${q}: ${JSON.stringify(got)}, walked ${JSON.stringify(want)}`,
          )
        return got !== undefined
      })
      // Over a floor 100 m down every water holds the point, a gravel bar's too.
      const under = waterAt(x, y, floor - 100, 0)
      assert.deepStrictEqual(under, walked.at(x, y, floor - 100, 0), `under (${x}, ${y})`)
      assertSurfaceWalked(pool, x, y)
      sum.points++
      if (under !== undefined) sum.over++
      if (wet[2] === true && wet[0] === false) sum.flooded++
    }
  }
}
