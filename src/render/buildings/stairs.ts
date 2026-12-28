/**
 * The stone stairs up the outside of an old house to a door on its first floor: a flight along a
 * wall the street's door is not on, and a landing under a window's place, which the door takes. They
 * are drawn alone: nothing in the game climbs or meets them, so they stand near the wall, and only
 * where no building stands in their way and no road runs under them.
 *
 * @module render/buildings/stairs
 */
import { pointInRing, segD2 } from "../../sim/collide.ts"
import { type Building, MAP } from "../../sim/map/index.ts"
import { placeAt } from "../../sim/map/tiles.ts"
import { buildingsIn } from "../../sim/map/vectors.ts"
import { type Box, boxOver, type Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { lampsIn } from "../sky/lamps.ts"
import { columnsOf, doorEdge, storeysOf } from "./facades.ts"
import type { Look } from "./materials.ts"
import { across, block, panel, pointOn, type Span, top, type Wall, wallsOf } from "./walls.ts"

/** How far out they stand, m: the landing's parapet is in it. */
const OUT = 1.1
/** Half the landing's length, and half the door's width and its height, m. */
const LANDING = 0.75
const DOOR = { half: 0.5, height: 2 } as const
/** The climb they take, m, and one step's rise and tread. */
const CLIMB = { least: 1.6, most: 3.8 } as const
const STEP = { rise: 0.35, tread: 0.32 } as const
/** The most a flight climbs a metre: over ground that falls away at its foot it would stand on end. */
const STEEPEST = 1.5
/** A wall lantern this near the stairs' span, m, hangs in their way. */
const LANTERN = 0.3
/** Wall kept from its corners, m. */
const CORNER = 0.15
/** The parapet along the landing and the flight: its height and thickness, m. */
const PARAPET = { height: 0.8, thick: 0.2 } as const
/** Room kept clear of other buildings past them, m, and every how many metres it is looked at. */
const ROOM = 0.5
const EVERY = 0.7

/** One house's outside stairs. */
export interface Stairs {
  /** The edge of the outline they stand against. */
  readonly edge: number
  /** The column of openings they climb to, by its place among the wall's, and the storey, from the ground's 0. */
  readonly column: number
  readonly storey: number
  /** The wall they cover, m along it. */
  readonly span: Span
  /** Their door's middle, m along the wall. */
  readonly door: number
  /** Which way along the wall they climb. */
  readonly way: 1 | -1
  /** Render y of the landing and of the ground at their foot. */
  readonly landing: number
  readonly foot: number
}

/** Whether nothing is in the way on the strip `span` of `wall`: no building out to ROOM past the stairs, a wing of `b` itself neither, no road under them and no lantern on the wall. */
const clearOf = (wall: Wall, [s0, s1]: Span): boolean => {
  const points: Array<readonly [number, number]> = [],
    count = Math.ceil((s1 - s0) / EVERY)
  for (let k = 0; k <= count; k++)
    for (const out of [0.4, OUT, OUT + ROOM])
      points.push(pointOn(wall, s0 + ((s1 - s0) * k) / count, out))
  const box = boxOver(points.flat())
  let clear = true
  buildingsIn(...box, (_i, { outer }) => {
    if (clear && points.some(([x, y]) => pointInRing(x, y, outer))) clear = false
  })
  return clear && !overRoad(points) && !underLantern(wall, [s0, s1], box)
}

/** Whether a street lantern hangs over the strip `span` of `wall`, `box` round it. */
const underLantern = (wall: Wall, [s0, s1]: Span, box: Box): boolean => {
  let found = false
  lampsIn(...box, (_id, { x, y }) => {
    const dx = x - wall.ax,
      dy = y - wall.ay,
      s = dx * wall.dx + dy * wall.dy,
      out = dx * wall.dy - dy * wall.dx
    if (s > s0 - LANTERN && s < s1 + LANTERN && out > 0 && out < OUT + LANTERN) found = true
  })
  return found
}

/** Whether any of `points`, a few metres of one wall's, lies on the carriageway of a road at grade. */
const overRoad = (points: ReadonlyArray<readonly [number, number]>): boolean => {
  const [x, y] = points[0]!,
    [x0, y0, x1, y1] = boxOver(points.flat()),
    { ids, items } = placeAt(x, y).vectors.roads
  return ids.some((id, n) => {
    const { w, bridge, tunnel } = MAP.roads[id]!,
      { pts } = items[n]!,
      half = w / 2
    if (bridge === true || tunnel === true) return false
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
        points.some(([px, py]) => segD2(px, py, ax, ay, bx, by) < half * half)
      )
        return true
    }
    return false
  })
}

/** The outside stairs of `b`, its eaves at render y `eave`; undefined where no wall has room for them. */
export const stairsOf = (b: Building, eave: number): Stairs | undefined => {
  const { count, height } = storeysOf(b, eave)
  if (count < 2 || height < DOOR.height + 0.2) return undefined
  const front = doorEdge(b)
  for (const [edge, wall] of wallsOf(b.outer).entries()) {
    if (edge === front) continue
    const ground = (s: number) => terrainY(...pointOn(wall, s, 1))
    for (const [column, { s: door }] of columnsOf(b, edge, wall.len).entries()) {
      const under = ground(door)
      for (let storey = 1; storey < count; storey++) {
        const landing = eave - (count - storey) * height
        if (landing - under < CLIMB.least || landing - under > CLIMB.most) continue
        for (const way of [1, -1] as const) {
          // The ground at the foot sets how far the flight runs, which sets where the foot is: twice is near enough.
          let foot = under,
            run = 0
          for (let k = 0; k < 2; k++) {
            run = (Math.max(0, landing - foot) * STEP.tread) / STEP.rise
            foot = ground(door - way * (LANDING + run))
          }
          const ends = [door - way * (LANDING + run), door + way * LANDING] as const,
            span = [Math.min(...ends), Math.max(...ends)] as const
          if (landing - foot > STEEPEST * run) continue
          if (landing - foot < CLIMB.least || span[0] < CORNER || span[1] > wall.len - CORNER)
            continue
          if (clearOf(wall, span)) return { edge, column, storey, span, door, way, landing, foot }
        }
      }
    }
  }
  return undefined
}

/** Render y of the top of `stairs` at `s` m along their wall. */
const heightAt = ({ door, way, landing, foot, span }: Stairs, s: number): number => {
  const start = way > 0 ? span[0] : span[1],
    run = Math.abs(door - way * LANDING - start),
    done = Math.min(1, Math.max(0, (way * (s - start)) / run))
  return foot + (landing - foot) * done
}

/** Whether `stairs` stand in front of an opening `half` m each way from `s`, its sill at render y `sill`. */
export const hides = (stairs: Stairs, s: number, half: number, sill: number): boolean => {
  const [s0, s1] = stairs.span
  return (
    s + half > s0 &&
    s - half < s1 &&
    sill < Math.max(heightAt(stairs, s - half), heightAt(stairs, s + half))
  )
}

/** Draws `stairs` against `wall`, and their door in `look`'s wood. */
export const drawStairs = (
  tris: Triangles,
  stairs: Stairs,
  wall: Wall,
  { doorHex }: Look,
): void => {
  const { door, way, landing, foot, span } = stairs,
    hex = PALETTE.stoneLight,
    base = Math.min(foot, landing - CLIMB.most) - 0.5,
    start = way > 0 ? span[0] : span[1],
    end = door - way * LANDING,
    steps = Math.max(2, Math.round((landing - foot) / STEP.rise)),
    out = [0, OUT] as const,
    along = (a: number, c: number): Span => (a < c ? [a, c] : [c, a])
  for (let k = 0; k < steps; k++) {
    const s0 = start + ((end - start) * k) / steps,
      s1 = start + ((end - start) * (k + 1)) / steps,
      high = foot + ((landing - foot) * (k + 1)) / (steps + 1),
      highs = [high, high] as const
    across(
      tris,
      wall,
      s0,
      out,
      k === 0 ? base : high - STEP.rise * 1.5,
      high,
      hex,
      way > 0 ? -1 : 1,
    )
    top(tris, wall, along(s0, s1), out, highs, hex)
    panel(tris, wall, along(s0, s1), base, highs, hex, OUT)
  }
  const stand = along(end, door + way * LANDING)
  block(tris, wall, stand, out, base, landing, hex)
  block(tris, wall, stand, [OUT - PARAPET.thick, OUT], landing, landing + PARAPET.height, hex)
  const half = [door - DOOR.half, door + DOOR.half] as const
  panel(tris, wall, half, landing, [landing + DOOR.height, landing + DOOR.height], doorHex, 0.05)
}
