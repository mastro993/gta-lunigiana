/**
 * Whether the world hides the player from the camera, and which houses do (`render/see-through-host`
 * asks it every frame). The line from a point toward the camera is marched through the
 * terrain, the buildings (walls up to their ridge), the city walls and the tree crowns, each its lobes as its kind shapes them, as
 * Baldur's Gate 3 traces from its characters toward the camera; where it first meets the terrain
 * is where the cut starts taking the ground.
 *
 * @module render/sightline
 */
import type { Vector3 } from "three"

import { pointInRing } from "../sim/collide.ts"
import { type Building, MAP, treesIn } from "../sim/map/index.ts"
import { buildingsIn } from "../sim/map/vectors.ts"
import type { Season } from "../sim/sky/leaves.ts"
import { topOf } from "./buildings/recipes.ts"
import { crossesWall } from "./city-walls.ts"
import { yOf } from "./ground.ts"
import { terrainAgainst } from "./terrain-ceiling.ts"
import type { TreeSite } from "./tree-species.ts"
import { CROWN_REACH, crownReach, inCrown } from "./trees.ts"

/** Buildings and trees are looked for every `step` m along the line, up to `reach` m (where it is 50 m up: over every roof and crown). */
const NEAR = { step: 0.75, reach: 100 } as const
/** The terrain is sampled every `step` m from `from` m on, up to `reach` m: the camera stands 500 m from the focus (past the tiles in memory, on the coarse grid: `farTerrainY`). */
const FAR = { from: 1, step: 2, reach: 500 } as const
/** The terrain's step, m: `Sight.ground` is that much at most past where the line met it. */
export const FAR_STEP = FAR.step
/** Each building's top, render y (`topOf`), by its index in the whole map's buildings, worked out the first time a line passes over it. */
const tops = new Float32Array(MAP.vectors.counts.buildings).fill(Number.NaN)
const topAt = (i: number, b: Building): number => {
  if (Number.isNaN(tops[i]!)) tops[i] = topOf(b)
  return tops[i]!
}

/** Whether (x, y) at render height `h` is inside building `b` (index `i`)'s walls and under its top. */
const inBuilding = (i: number, b: Building, x: number, y: number, h: number): boolean =>
  h < topAt(i, b) &&
  h > yOf(b.z0) - 0.5 &&
  pointInRing(x, y, b.outer) &&
  !(b.holes ?? []).some((hole) => pointInRing(x, y, hole))

/** A sight line in the map's frame: at `t` m along, (x + dx t, y + dy t) at render height h + dh t. */
interface Line {
  readonly x: number
  readonly y: number
  readonly h: number
  readonly dx: number
  readonly dy: number
  readonly dh: number
  /** How far over the ground a metre of it goes, m. */
  readonly flat: number
}

/** How far (x, y) lies from the line on the plan, taken as endless, m. */
const offLine = (line: Line, x: number, y: number): number =>
  Math.abs((x - line.x) * line.dy - (y - line.y) * line.dx) / line.flat

/**
 * Whether `hides` holds at any of the line's `NEAR` steps within `reach` m of (x, y) on the plan. It
 * is asked at a step's width past them too, so rounding drops none.
 */
const hiddenNear = (
  line: Line,
  x: number,
  y: number,
  reach: number,
  hides: (x: number, y: number, h: number) => boolean,
): boolean => {
  const r = reach + NEAR.step,
    off = offLine(line, x, y)
  if (off >= r) return false
  const { dx, dy, flat } = line,
    middle = ((x - line.x) * dx + (y - line.y) * dy) / flat,
    half = Math.sqrt(r * r - off * off),
    end = Math.min(NEAR.reach, (middle + half) / flat)
  for (
    let t = NEAR.step * Math.max(1, Math.ceil((middle - half) / flat / NEAR.step));
    t <= end;
    t += NEAR.step
  )
    if (hides(line.x + dx * t, line.y + dy * t, line.h + line.dh * t)) return true
  return false
}

/** Calls `visit` with each building one of the line's `NEAR` steps is inside. */
const eachHouse = (line: Line, visit: (b: Building) => void): void => {
  const x1 = line.x + line.dx * NEAR.reach,
    y1 = line.y + line.dy * NEAR.reach
  buildingsIn(
    Math.min(line.x, x1),
    Math.min(line.y, y1),
    Math.max(line.x, x1),
    Math.max(line.y, y1),
    (i, b, [bx0, by0, bx1, by1]) => {
      const reach = Math.hypot(bx1 - bx0, by1 - by0) / 2,
        inside = (x: number, y: number, h: number) => inBuilding(i, b, x, y, h)
      if (hiddenNear(line, (bx0 + bx1) / 2, (by0 + by1) / 2, reach, inside)) visit(b)
    },
  )
}

/** Scratch: the trees near a line, (x, y, size, id) each, tested after the query (a tree's site reads the trees round it). */
const near: Array<number> = []

/**
 * Whether the line crosses a city wall, or any of its `NEAR` steps is inside a building or a tree
 * crown (bare ones let it through in `season`, and the trees `down` are gone). The buildings and trees round the line are looked up once, each tested at the
 * steps it can reach; `sites` keeps the trees' sites the line has read, by seed.
 */
const blocked = (
  line: Line,
  season: Season | undefined,
  sites: Map<number, TreeSite>,
  down: ReadonlySet<number>,
): boolean => {
  const x1 = line.x + line.dx * NEAR.reach,
    y1 = line.y + line.dy * NEAR.reach,
    minX = Math.min(line.x, x1),
    minY = Math.min(line.y, y1),
    maxX = Math.max(line.x, x1),
    maxY = Math.max(line.y, y1)
  if (crossesWall(line, NEAR.reach)) return true
  let found = false
  eachHouse(line, () => {
    found = true
  })
  if (found) return true
  near.length = 0
  treesIn(
    minX - CROWN_REACH,
    minY - CROWN_REACH,
    maxX + CROWN_REACH,
    maxY + CROWN_REACH,
    (x, y, size, id) => {
      if (offLine(line, x, y) <= crownReach(size) && !down.has(id)) near.push(x, y, size, id)
    },
  )
  for (let k = 0; k < near.length && !found; k += 4) {
    const x = near[k]!,
      y = near[k + 1]!,
      size = near[k + 2]!
    found = hiddenNear(
      line,
      x,
      y,
      crownReach(size),
      inCrown(x, y, size, 3 * near[k + 3]!, season, sites),
    )
  }
  return found
}

/** The sight line from `from` (three space) along `back`. */
const lineFrom = (from: Vector3, back: Vector3): Line => ({
  x: from.x,
  y: -from.z,
  h: from.y,
  dx: back.x,
  dy: -back.z,
  dh: back.y,
  flat: Math.hypot(back.x, back.z),
})

/** Calls `visit` with each building the line from `from` (three space) along `back` passes through. */
export const housesOn = (from: Vector3, back: Vector3, visit: (b: Building) => void): void => {
  eachHouse(lineFrom(from, back), visit)
}

const NONE_DOWN: ReadonlySet<number> = new Set()

/** What a sight line meets: whether anything hides its start, and how far along it the terrain first does (m, `Infinity`: none). */
export interface Sight {
  readonly hidden: boolean
  readonly ground: number
}

/**
 * What stands on the line from `from` (three space) along `back` (the camera's back axis: toward
 * the camera, 30° up) within 500 m: a building, a city wall, a tree crown (as the trees wear `season`: all in
 * leaf by default) or the terrain. The trees' sites it reads are kept in `sites` by seed, for the
 * next line near it. The trees `down` (felled, by id) hide nothing.
 */
export const sight = (
  from: Vector3,
  back: Vector3,
  season?: Season,
  sites: Map<number, TreeSite> = new Map(),
  down: ReadonlySet<number> = NONE_DOWN,
): Sight => {
  // Map frame: x east, y north (three z is −north), h render y.
  const dx = back.x,
    dy = -back.z,
    dh = back.y,
    x0 = from.x,
    y0 = -from.z,
    h0 = from.y
  let ground = Number.POSITIVE_INFINITY
  for (let t = FAR.from; t <= FAR.reach && ground === Number.POSITIVE_INFINITY; t += FAR.step) {
    const h = h0 + dh * t
    if (terrainAgainst(x0 + dx * t, y0 + dy * t, h) > h) ground = t
  }
  if (ground < Number.POSITIVE_INFINITY) return { hidden: true, ground }
  return { hidden: blocked(lineFrom(from, back), season, sites, down), ground }
}
