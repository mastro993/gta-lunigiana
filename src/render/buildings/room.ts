/**
 * What stands in the way of a thing hung on a wall or stood against it (outside stairs, an awning, a
 * canopy, a flag): another building, a road's carriageway, a street lantern. Nothing in the sim meets
 * such a thing, so it is drawn only where none of them does.
 *
 * @module render/buildings/room
 */
import { pointInRing, segD2 } from "../../sim/collide.ts"
import { ANCHOR, type Building, MAP } from "../../sim/map/index.ts"
import { cellGrid, queryCells } from "../../sim/map/lattice.ts"
import { derived, type Place, placeAt } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { boxOver } from "../geometry.ts"
import { BRACKET_TOP, lampsIn } from "../sky/lamps.ts"
import { pointOn, type Span, type Wall } from "./walls.ts"

/** Every how many metres along a wall the way is looked at. */
const EVERY = 0.7
/** A lantern this near a thing on its wall, m, hangs in its way. */
const LANTERN = 0.3

/** How far outside a shared wall's middle its neighbour is looked for, m. */
const ACROSS = 0.4

/** Map points along `span` of a wall, at each of `outs` m out from it. */
export type Strip = ReadonlyArray<readonly [number, number]>

/** The strip along `span` of `wall` at each of `outs` m out from it. */
export const stripOf = (wall: Wall, [s0, s1]: Span, outs: ReadonlyArray<number>): Strip => {
  const points: Array<readonly [number, number]> = [],
    count = Math.ceil((s1 - s0) / EVERY)
  for (let k = 0; k <= count; k++)
    for (const out of outs) points.push(pointOn(wall, s0 + ((s1 - s0) * k) / count, out))
  return points
}

/** Whether any building stands on `strip`, a wing of the wall's own too, `but` the one whose roof it lies on. */
export const builtOver = (strip: Strip, but?: Building): boolean => {
  let built = false
  buildingsIn(...boxOver(strip.flat()), (_i, { id, outer }) => {
    if (!built && id !== but?.id && strip.some(([x, y]) => pointInRing(x, y, outer))) built = true
  })
  return built
}

/** Whether a street lantern or its bracket hangs over `span` of `wall`, up to `out` m out from it and between render y `low` and `high` (at any height by default). */
export const lanternOver = (
  wall: Wall,
  [s0, s1]: Span,
  out: number,
  [low, high]: Span = [-Infinity, Infinity],
): boolean => {
  let found = false
  lampsIn(...boxOver(stripOf(wall, [s0, s1], [0, out + LANTERN]).flat()), (_id, { x, y, h }) => {
    const dx = x - wall.ax,
      dy = y - wall.ay,
      s = dx * wall.dx + dy * wall.dy,
      off = dx * wall.dy - dy * wall.dx
    if (h < low - BRACKET_TOP || h > high + LANTERN) return
    if (s > s0 - LANTERN && s < s1 + LANTERN && off > 0 && off < out + LANTERN) found = true
  })
  return found
}

/** Cell side of the road segments' broad phase, m. */
const ROAD_CELL = 32

/** One piece of a road at grade: its ends and half the carriageway's width, m. */
type Stretch = readonly [ax: number, ay: number, bx: number, by: number, half: number]

/** The roads at grade a lookup in one place reads, piece by piece, gridded on first use: a tile holds hundreds of roads, and few pass by a wall. */
const stretchesOf = derived(({ vectors: { roads } }: Place) => {
  const stretches: Array<Stretch> = []
  for (const [n, id] of roads.ids.entries()) {
    const { w, bridge, tunnel } = MAP.roads[id]!,
      { pts } = roads.items[n]!
    if (bridge === true || tunnel === true) continue
    for (let k = 0; k + 3 < pts.length; k += 2)
      stretches.push([pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!, w / 2])
  }
  const grid = cellGrid(
    stretches.length,
    (k) => {
      const [ax, ay, bx, by, half] = stretches[k]!
      return [
        Math.min(ax, bx) - half,
        Math.min(ay, by) - half,
        Math.max(ax, bx) + half,
        Math.max(ay, by) + half,
      ]
    },
    stretches.map((_, k) => k),
    ANCHOR,
    ROAD_CELL,
  )
  return { stretches, grids: [grid] }
})

/** Whether any of `strip`, a few metres of one wall's, lies on the carriageway of a road at grade. */
export const overRoad = (strip: Strip): boolean => {
  const { stretches, grids } = stretchesOf(placeAt(...strip[0]!))
  let over = false
  queryCells(grids, ANCHOR, ROAD_CELL, ...boxOver(strip.flat()), (_g, k) => {
    const [ax, ay, bx, by, half] = stretches[k]!
    over ||= strip.some(([px, py]) => segD2(px, py, ax, ay, bx, by) < half * half)
  })
  return over
}

/** Whether the shared `wall` of `b` stands free under its eaves: the neighbour across it ends `by` m under them or more. */
export const standsFree = (b: Building, wall: Wall, by: number): boolean => {
  const [x, y] = pointOn(wall, wall.len / 2, ACROSS)
  let free = true
  buildingsIn(x, y, x, y, (_i, n) => {
    if (n.id !== b.id && n.z0 + n.h > b.z0 + b.h - by && pointInRing(x, y, n.outer)) free = false
  })
  return free
}
