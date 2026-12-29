/**
 * What stands in the way of a thing hung on a wall or stood against it (outside stairs, an awning, a
 * canopy, a flag): another building, a road's carriageway, a street lantern. Nothing in the sim meets
 * such a thing, so it is drawn only where none of them does.
 *
 * @module render/buildings/room
 */
import { pointInRing, segD2 } from "../../sim/collide.ts"
import { type Building, MAP, type RoadLine } from "../../sim/map/index.ts"
import { placeAt } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { type Box, boxOver } from "../geometry.ts"
import { lampsIn } from "../sky/lamps.ts"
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

/** Whether any building stands on `strip`, a wing of the wall's own too. */
export const builtOver = (strip: Strip): boolean => {
  let built = false
  buildingsIn(...boxOver(strip.flat()), (_i, { outer }) => {
    if (!built && strip.some(([x, y]) => pointInRing(x, y, outer))) built = true
  })
  return built
}

/** Whether a street lantern hangs over `span` of `wall`, up to `out` m out from it. */
export const lanternOver = (wall: Wall, [s0, s1]: Span, out: number): boolean => {
  let found = false
  lampsIn(...boxOver(stripOf(wall, [s0, s1], [0, out + LANTERN]).flat()), (_id, { x, y }) => {
    const dx = x - wall.ax,
      dy = y - wall.ay,
      s = dx * wall.dx + dy * wall.dy,
      off = dx * wall.dy - dy * wall.dx
    if (s > s0 - LANTERN && s < s1 + LANTERN && off > 0 && off < out + LANTERN) found = true
  })
  return found
}

const boxes = new WeakMap<RoadLine, Box>()
/** The box over a road's line, worked out once: a tile holds hundreds of roads, and few pass by a wall. */
const boxOf = (road: RoadLine): Box => {
  let box = boxes.get(road)
  if (box === undefined) boxes.set(road, (box = boxOver(road.pts)))
  return box
}

/** Whether any of `strip`, a few metres of one wall's, lies on the carriageway of a road at grade. */
export const overRoad = (strip: Strip): boolean => {
  const [x, y] = strip[0]!,
    [x0, y0, x1, y1] = boxOver(strip.flat()),
    { ids, items } = placeAt(x, y).vectors.roads
  return ids.some((id, n) => {
    const { w, bridge, tunnel } = MAP.roads[id]!,
      road = items[n]!,
      { pts } = road,
      half = w / 2
    if (bridge === true || tunnel === true) return false
    const [rx0, ry0, rx1, ry1] = boxOf(road)
    if (rx1 + half <= x0 || rx0 - half >= x1 || ry1 + half <= y0 || ry0 - half >= y1) return false
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const ax = pts[k]!,
        ay = pts[k + 1]!,
        bx = pts[k + 2]!,
        by = pts[k + 3]!
      if (
        Math.max(ax, bx) + half > x0 &&
        Math.min(ax, bx) - half < x1 &&
        Math.max(ay, by) + half > y0 &&
        Math.min(ay, by) - half < y1 &&
        strip.some(([px, py]) => segD2(px, py, ax, ay, bx, by) < half * half)
      )
        return true
    }
    return false
  })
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
