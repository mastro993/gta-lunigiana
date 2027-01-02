// The check the ground map tests run on each built map: the ground, surface and water lookups, which
// read the roads and rivers from the tiles, answer to the bit as the old ones over the whole map did
// (`oracle`), over seeded points (half of them by the tiles' seams), every road and river vertex and
// every 16 m bucket of road. Import it once the map is loaded. Lunigiana's takes minutes, so it runs
// in slices (ground-slices.ts), each file comparing its own blocks of the points.
import assert from "node:assert/strict"
import { isDeepStrictEqual } from "node:util"

import { Ops } from "@typeonce/ritmo-math"

import type { JoinedMap } from "../../../tools/map-file.ts"
import { fillPolygon, segDist2 } from "../../collide.ts"
import { waterAt, waterUnder } from "../../water/rivers.ts"
import {
  atGrade,
  deckNear,
  drawnZ,
  footZ,
  groundZ,
  platformTop,
  roadLevel,
  terrainZ,
} from "../ground.ts"
import { MAP } from "../index.ts"
import { HALO, reachOf, TILE } from "../kinds.ts"
import { surfaceAt } from "../surface.ts"
import { placeAt, TILE_RANGE } from "../tiles.ts"
import { oracle } from "./ground-oracle.ts"

/** The rivers dry, at their mean, in a spate (water.test.ts's) and in a great flood, m³/s per km². */
const FLOWS = [0, 0.041, 0.6, 2.5]

/** Fails unless `got` is `want` to the bit (a number by `Object.is`, an object field by field). */
const same = (got: unknown, want: unknown, what: () => string): void => {
  if (!Object.is(got, want) && !isDeepStrictEqual(got, want))
    assert.fail(`${what()}: ${JSON.stringify(got)}, was ${JSON.stringify(want)}`)
}

/** Still water's bank direction is dropped over open sea (deeper than 10 m, `OPEN_SEA`): the tiles read hold only their own coast, so far from it the nearest bank is not the whole map's, and no one swims for a shore that far. */
const OPEN_SEA = 10
const openSea = (w: { readonly depth: number } | undefined): unknown =>
  w !== undefined && w.depth > OPEN_SEA ? { ...w, bankX: 0, bankY: 0 } : w

/** How far apart `overArea`'s points stand over an area and past its outline, and how far past it, m. */
const STEP = 4,
  PAST = 8
/** Every how many of them, each way, over the rest of the area's box: 64 m. */
const REST = 16

/**
 * Calls `visit` every 4 m over the lake or river polygon whose outline is `ring` and 8 m past it (#73's
 * water areas), and every 64 m over the rest of its box: a river polygon that winds for kilometres
 * has a box of mostly dry ground, and at 4 m two such boxes held 27 of the check's 34 million points.
 */
export const overArea = (
  ring: ReadonlyArray<number>,
  visit: (x: number, y: number) => void,
): void => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (let k = 0; k + 1 < ring.length; k += 2) {
    x0 = Math.min(x0, ring[k]! - PAST)
    y0 = Math.min(y0, ring[k + 1]! - PAST)
    x1 = Math.max(x1, ring[k]! + PAST)
    y1 = Math.max(y1, ring[k + 1]! + PAST)
  }
  const cols = Math.floor((x1 - x0) / STEP) + 1,
    rows = Math.floor((y1 - y0) / STEP) + 1,
    near = new Uint8Array(cols * rows),
    reach = PAST / STEP
  /** Marks the cells within PAST of cell (c, r). */
  const mark = (c: number, r: number) => {
    for (let j = Math.max(0, r - reach); j <= Math.min(rows - 1, r + reach); j++)
      near.fill(1, j * cols + Math.max(0, c - reach), j * cols + Math.min(cols, c + reach + 1))
  }
  fillPolygon([ring], x0, y0, STEP, { c0: 0, r0: 0, cols, rows }, (k) =>
    mark(k % cols, Math.floor(k / cols)),
  )
  // Its outline too: where it is narrower than a cell, no cell's middle need lie in it.
  for (let k = 0; k < ring.length; k += 2) {
    const ax = ring[k]!,
      ay = ring[k + 1]!,
      dx = ring[(k + 2) % ring.length]! - ax,
      dy = ring[(k + 3) % ring.length]! - ay,
      steps = Math.ceil(Ops.hypot(dx, dy) / STEP)
    for (let n = 0; n <= steps; n++) {
      const t = steps === 0 ? 0 : n / steps
      mark(Math.floor((ax + dx * t - x0) / STEP), Math.floor((ay + dy * t - y0) / STEP))
    }
  }
  for (let c = 0; c < cols; c++)
    for (let r = 0; r < rows; r++)
      if (near[r * cols + c] === 1 || (c % REST === 0 && r % REST === 0))
        visit(x0 + STEP * c, y0 + STEP * r)
}

/** How many consecutive points a slice takes at a time: more than the 2-cycle of the seeded points' seam and open ground. */
export const BLOCK = 256

/** Whether slice `index` of `of` compares the point numbered `n`: each block of `BLOCK` points is one slice's, in turn. */
export const inSlice = (n: number, index: number, of: number): boolean =>
  Math.floor(n / BLOCK) % of === index

/** A slice that is the whole check. */
const ALL: Slice = { index: 0, of: 1 }

/** Slice `index` (from 0) of `of`. */
interface Slice {
  readonly index: number
  readonly of: number
}

/** What `assertGroundAsBefore` walked: the points a slice compared, and every point there is. */
export interface GroundChecked {
  readonly checked: number
  readonly points: number
}

/**
 * Asserts that every lookup answers at seeded points over `whole` (the loaded map, joined back
 * from its tiles) as the old whole-map lookups do, and at `focus.points` more inside the box
 * `focus.box` (a part's ground a whole map's points would barely reach, as the coast's sea). A slice
 * (`index` of `of`) walks every point and draws every random value in the order the whole check
 * does, so each point's inputs are the whole check's, but compares only its own blocks of them.
 */
export const assertGroundAsBefore = (
  whole: JoinedMap,
  seed: number,
  slice = ALL,
  focus?: {
    readonly box: { minX: number; minY: number; maxX: number; maxY: number }
    readonly points: number
  },
): GroundChecked => {
  const old = oracle(whole)
  let state = seed
  const next = () => (state = (state * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
  let points = 0,
    checked = 0

  /** Every lookup at (x, y), with levels round the ground there and road `road` (index), if given. */
  const check = (x: number, y: number, road?: number) => {
    // Every random value this point takes, drawn whether or not this slice compares it: the walk's
    // later points depend on how many were drawn.
    const nearU = next(),
      padU = next(),
      flowU = next(),
      floorU = next(),
      roadU = road === undefined ? undefined : ([next(), next()] as const),
      { ids } = placeAt(x, y).vectors.roads,
      pickU = ids.length > 0 ? ([next(), next()] as const) : []
    if (!inSlice(points++, slice.index, slice.of)) return
    checked++
    const at = () => `(${x}, ${y})`
    const ground = old.groundZ(x, y),
      terrain = terrainZ(x, y)
    same(groundZ(x, y), ground, () => `groundZ ${at()}`)
    same(footZ(x, y), old.footZ(x, y), () => `footZ ${at()}`)
    same(atGrade(x, y), old.atGrade(x, y), () => `atGrade ${at()}`)
    same(platformTop(x, y), old.platformTop(x, y), () => `platformTop ${at()}`)
    for (const near of [terrain, ground + 0.3, terrain + (nearU - 0.5) * 16]) {
      same(groundZ(x, y, near), old.groundZ(x, y, near), () => `groundZ ${at()} near ${near}`)
      same(
        groundZ(x, y, near, true),
        old.groundZ(x, y, near, true),
        () => `groundZ ${at()} near ${near}, verges`,
      )
      same(footZ(x, y, near), old.footZ(x, y, near), () => `footZ ${at()} near ${near}`)
      same(drawnZ(x, y, near), old.drawnZ(x, y, near), () => `drawnZ ${at()} over ${near}`)
    }
    for (const pad of [1, padU * 24])
      same(deckNear(x, y, pad), old.deckNear(x, y, pad), () => `deckNear ${at()} pad ${pad}`)
    for (const level of [undefined, ground, terrain, terrain + 30])
      same(surfaceAt(x, y, level), old.surfaceAt(x, y, level), () => `surfaceAt ${at()} ${level}`)
    const q = FLOWS[Math.floor(flowU * FLOWS.length)]!,
      floor = ground - floorU * 2
    same(
      openSea(waterAt(x, y, floor, q)),
      openSea(old.waterAt(x, y, floor, q)),
      () => `waterAt ${at()} over ${floor} q ${q}`,
    )
    for (const feet of [undefined, ground, terrain])
      same(
        openSea(waterUnder(x, y, q, feet)),
        openSea(old.waterUnder(x, y, q, feet)),
        () => `waterUnder ${at()} feet ${feet} q ${q}`,
      )
    if (road !== undefined && roadU !== undefined) {
      levelOf(road, x, y)
      levelOf(road, x + (roadU[0] - 0.5) * 80, y + (roadU[1] - 0.5) * 80)
    }
    // and two roads of the point's tile, wherever they run in it
    for (const u of pickU) levelOf(ids[Math.floor(u * ids.length)]!, x, y)
  }
  /** Road `road`'s level at (x, y) is the old one within `HALO` of it, and none farther off. */
  const levelOf = (road: number, x: number, y: number) => {
    const { pts } = whole.roads[road]!
    let d2 = Infinity
    for (let k = 0; k + 3 < pts.length; k += 2)
      d2 = Math.min(d2, segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!).d2)
    same(
      roadLevel(road, x, y),
      d2 > HALO * HALO ? undefined : old.roadLevel(road, x, y),
      () => `roadLevel ${road} (${x}, ${y}), ${Math.sqrt(d2)} m off`,
    )
  }

  // Seeded points over the map and 50 m past it, half of them within 40 m of a seam between tiles.
  const { minX, minY, maxX, maxY } = MAP.bounds,
    { i0, i1, j0, j1 } = TILE_RANGE
  for (let k = 0; k < 6000; k++) {
    const seam = k % 2 === 0
    const x = seam
        ? TILE * (i0 + Math.floor(next() * (i1 - i0 + 2))) + (next() - 0.5) * 80
        : minX - 50 + next() * (maxX - minX + 100),
      y = seam
        ? TILE * (j0 + Math.floor(next() * (j1 - j0 + 2))) + (next() - 0.5) * 80
        : minY - 50 + next() * (maxY - minY + 100)
    check(x, y)
  }
  if (focus !== undefined) {
    const { box, points: n } = focus
    for (let k = 0; k < n; k++)
      check(box.minX + next() * (box.maxX - box.minX), box.minY + next() * (box.maxY - box.minY))
  }
  // Every road vertex and segment midpoint, and a bridge's or tunnel's walkers' verges either side of it.
  whole.roads.forEach((road, index) => {
    const { pts } = road
    for (let k = 0; k + 1 < pts.length; k += 2) {
      check(pts[k]!, pts[k + 1]!, index)
      if (k + 3 >= pts.length) continue
      const ax = pts[k]!,
        ay = pts[k + 1]!,
        dx = pts[k + 2]! - ax,
        dy = pts[k + 3]! - ay,
        l = Ops.hypot(dx, dy) || 1
      check(ax + dx / 2, ay + dy / 2, index)
      if (road.bridge !== true && road.tunnel !== true) continue
      const t = next(),
        off = road.w / 2 + 0.3 + next()
      for (const side of [-1, 1])
        check(ax + dx * t - (dy / l) * off * side, ay + dy * t + (dx / l) * off * side, index)
    }
  })
  // Every river vertex, and a point across its bed out to a little past it.
  for (const water of whole.water) {
    const { pts } = water,
      reach = reachOf(water)
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const dx = pts[k + 2]! - pts[k]!,
        dy = pts[k + 3]! - pts[k + 1]!,
        l = Ops.hypot(dx, dy) || 1,
        t = next(),
        off = (next() * 2 - 1) * reach * 1.1
      check(pts[k]!, pts[k + 1]!)
      check(pts[k]! + dx * t - (dy / l) * off, pts[k + 1]! + dy * t + (dx / l) * off)
    }
  }
  for (const area of whole.areas)
    if (area.kind === "lake" || area.kind === "river")
      overArea(area.rings[0]!, (x, y) => check(x + next(), y + next()))
  // A point in every 16 m bucket the old broad phase had road in.
  for (const key of old.buckets.keys()) {
    const bx = Math.floor(key / 65536) - 32768,
      by = (key % 65536) - 32768
    check(16 * (bx + next()), 16 * (by + next()))
  }
  return { checked, points }
}
