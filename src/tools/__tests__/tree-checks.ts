// The map checks of the trees against the canopy (ADR 0004), which trees.map-test.ts runs over each
// built map: every tree stands where its kind may on the canopy
// (pinned where the region's files in data/raw hold a pixel, else the flat canopy of the land cover
// the map draws) and clear of every feature the map holds, as tall as the canopy's highest within 2 m of it,
// its crown 1.5–8 m and at most half the way to its nearest tree, and every treetop of the pinned
// canopy in the play area has a tree within NEAR m, or a higher treetop within RIVAL m (as high: one
// first in id order). It reads the map, the canopy and the rules' numbers, never the scatter.
import assert from "node:assert/strict"
import { join } from "node:path"

import { fillPolygon } from "../../sim/collide.ts"
import {
  AREA_KINDS,
  CROWN_RADII,
  crownOf,
  heightOf,
  isWaterArea,
  isWood,
  OLIVE_TREES,
  TALLEST_TREE,
  TILE,
} from "../../sim/map/kinds.ts"
import { fillRank } from "../../sim/map/raster.ts"
import {
  type CanopySource,
  NO_CANOPY,
  PIXEL,
  SIDE,
  canopyDir,
  canopyReader,
  steps,
} from "../canopy.ts"
import type { JoinedMap } from "../map-file.ts"
import { regionFromArgs } from "../region.ts"
import { segIndex } from "../spatial-index.ts"
import { NEAR, OLIVE_MIN, RIVAL, TAKEN_BACK, TREE_MIN } from "../trees.ts"

/** The flat canopy of a wood and of an olive grove, the spec's 12 m and 4 m. */
const FLAT_WOOD = steps(12),
  FLAT_GROVE = steps(4)
/**
 * How far inside the play area a treetop is checked, pixels (32 m): the trees keep off the roads,
 * water and rail beyond it too, which the map leaves out, and the widest of their clearances
 * reaches no further in.
 */
const INSIDE = 16
/**
 * How far round a tile the check reads, pixels: the play area INSIDE past its edge, so a treetop by
 * a seam is checked as one inside a tile, and a rival's 3 × 3 past RIVAL.
 */
const MARGIN = INSIDE + Math.ceil(RIVAL / PIXEL) + 1
/** How far from its point a tree's height is read, m: the canopy's highest within it. */
const TOP_REACH = 2
/** How far the nearest tree is looked for, m: past twice the widest crown, none caps it. */
const NEAREST = 2 * CROWN_RADII.most

/** The land cover's class at a pixel, by the area drawn last over it (`FILL`). */
const OTHER = 0,
  WOOD = 1,
  GROVE = 2
const CLASS = new Uint8Array(256)
for (const kind of AREA_KINDS)
  CLASS[fillRank(kind) + 1] = isWood(kind) ? WOOD : kind === "olive" ? GROVE : OTHER
/** The areas no tree stands in, whatever is drawn over them: water, sand and pistes. */
const isBare = (kind: string) => isWaterArea(kind) || kind === "sand" || kind === "piste"

/** What the checks found over the tiles they read: counts, and up to SHOWN of each failure. */
interface TreeFindings {
  readonly trees: number
  readonly treetops: number
  readonly offCanopy: Array<string>
  readonly offHeight: Array<string>
  readonly offCrown: Array<string>
  readonly inClearance: Array<string>
  readonly bare: Array<string>
}

/**
 * How far the map's lines may lie from those the build kept the trees off, m: the map writes them
 * on a 0.1 m lattice. A tree is inside a clearance only past it, and a treetop is one a tree may
 * stand on only clear of it, so a line moved by the lattice fails neither check.
 */
const SLACK = 0.1

/** How many of each failure the findings show. */
const SHOWN = 20

/** `rings` with its box. */
const boxed = <T>(rings: ReadonlyArray<ReadonlyArray<number>>, data: T) => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const ring of rings)
    for (let k = 0; k < ring.length; k += 2) {
      x0 = Math.min(x0, ring[k]!)
      x1 = Math.max(x1, ring[k]!)
      y0 = Math.min(y0, ring[k + 1]!)
      y1 = Math.max(y1, ring[k + 1]!)
    }
  return { rings, box: [x0, y0, x1, y1] as const, data }
}

/** The min of `m` over the (2r + 1)² square round each pixel of a `cols` × `rows` grid of 0 and 1, 0 past its edge. */
const eroded = (m: Uint8Array, cols: number, rows: number, r: number): Uint8Array => {
  const along = (from: Uint8Array, step: number, n: number, lines: number, next: number) => {
    const to = new Uint8Array(from.length)
    for (let l = 0; l < lines; l++)
      // `run` ones end at i: once they are 2r + 1, the pixel r back stands in their middle.
      for (let i = 0, run = 0; i < n; i++) {
        run = from[l * next + i * step] === 1 ? run + 1 : 0
        if (run > 2 * r) to[l * next + (i - r) * step] = 1
      }
    return to
  }
  return along(along(m, 1, cols, rows, cols), cols, rows, cols, 1)
}

/** Checks the trees of each tile of `map` against `canopy` (pinned, on the pixels from (0, 0): any even-metre anchor's). */
const checkTrees = (map: JoinedMap, canopy: CanopySource): TreeFindings => {
  const { minX, minY, maxX, maxY } = map.bounds
  // Each clearance widened by SLACK: `covers` asks the wider one, `inside` the narrower.
  const keepOut = segIndex<null>()
  for (const r of map.roads) keepOut.addLine(r.pts, r.w / 2 + 2 + SLACK, null)
  for (const b of map.buildings)
    keepOut.addLine([...b.outer, b.outer[0]!, b.outer[1]!], 2 + SLACK, null)
  for (const w of map.water) keepOut.addLine(w.pts, w.bed + SLACK, null)
  for (const r of map.rail) if (r.tunnel !== true) keepOut.addLine(r.pts, 6 + SLACK, null)
  /** Whether (x, y) lies inside a clearance by more than SLACK. */
  const inside = (x: number, y: number) => {
    let hit = false
    keepOut.within(x, y, (s, d2) => {
      hit ||= Math.sqrt(d2) < s.r - 2 * SLACK
    })
    return hit
  }
  const areas = map.areas
      .filter((a) => fillRank(a.kind) > 0)
      .map((a) => boxed(a.rings, fillRank(a.kind) + 1)),
    buildings = map.buildings.map((b) => boxed([b.outer, ...(b.holes ?? [])], 0)),
    bareAreas = map.areas.filter((a) => isBare(a.kind)).map((a) => boxed(a.rings, 0))
  // Each tile's trees, by the tile its point lies in.
  const index = new Map(map.tiles.map(({ i, j }, n) => [`${i}_${j}`, n]))
  const tileOf = (k: number) =>
    index.get(
      `${Math.floor(map.trees[3 * k]! / TILE)}_${Math.floor(map.trees[3 * k + 1]! / TILE)}`,
    ) ?? -1
  const counts = new Int32Array(map.tiles.length + 1)
  for (let k = 0; k < map.treeIds.length; k++) counts[tileOf(k) + 1]!++
  const starts = new Int32Array(map.tiles.length + 2)
  for (let n = 0; n <= map.tiles.length; n++) starts[n + 1] = starts[n]! + counts[n]!
  const order = new Int32Array(map.treeIds.length),
    fill = starts.slice()
  for (let k = 0; k < map.treeIds.length; k++) order[fill[tileOf(k) + 1]!++] = k
  /** The trees of tile n (-1: in no tile). */
  const treesOf = (n: number) => order.subarray(starts[n + 1], starts[n + 2])
  let trees = 0,
    treetops = 0
  const found = {
    offCanopy: [] as Array<string>,
    offHeight: [] as Array<string>,
    offCrown: [] as Array<string>,
    inClearance: [] as Array<string>,
    bare: [] as Array<string>,
  }
  const note = (list: Array<string>, what: string) => {
    if (list.length < SHOWN) list.push(what)
  }
  map.tiles.forEach(({ i, j }, n) => {
    const block = {
        c0: (TILE * i) / PIXEL - MARGIN,
        r0: (TILE * j) / PIXEL - MARGIN,
        cols: SIDE + 2 * MARGIN,
        rows: SIDE + 2 * MARGIN,
      },
      { cols, rows } = block,
      ex0 = PIXEL * block.c0,
      ey0 = PIXEL * block.r0
    const meets = ([x0, y0, x1, y1]: readonly [number, number, number, number]) =>
      x0 <= ex0 + PIXEL * cols && x1 >= ex0 && y0 <= ey0 + PIXEL * rows && y1 >= ey0
    const rank = new Uint8Array(cols * rows),
      built = new Uint8Array(cols * rows),
      bare = new Uint8Array(cols * rows),
      play = new Uint8Array(cols * rows)
    for (const a of areas)
      if (meets(a.box))
        fillPolygon(a.rings, 0, 0, PIXEL, block, (k) => {
          if (a.data > rank[k]!) rank[k] = a.data
        })
    for (const b of buildings)
      if (meets(b.box)) fillPolygon(b.rings, 0, 0, PIXEL, block, (k) => (built[k] = 1))
    for (const b of bareAreas)
      if (meets(b.box)) fillPolygon(b.rings, 0, 0, PIXEL, block, (k) => (bare[k] = 1))
    fillPolygon(map.outline, 0, 0, PIXEL, block, (k) => (play[k] = 1))
    const deep = eroded(play, cols, rows, INSIDE)
    const drawn = rank.map((r) => CLASS[r]!),
      pinned = canopy(block),
      height = pinned.map((h, k) =>
        h === NO_CANOPY ? (drawn[k] === WOOD ? FLAT_WOOD : drawn[k] === GROVE ? FLAT_GROVE : 0) : h,
      )
    const pixel = (x: number, y: number) =>
      (Math.floor(y / PIXEL) - block.r0) * cols + Math.floor(x / PIXEL) - block.c0
    /** Whether a tree may stand at (x, y), on pixel k, by the cover and the box; `clear` asks the features. */
    const may = (x: number, y: number, k: number, clear: (x: number, y: number) => boolean) =>
      x >= minX + 1 &&
      x <= maxX - 1 &&
      y >= minY + 1 &&
      y <= maxY - 1 &&
      built[k] === 0 &&
      bare[k] === 0 &&
      clear(x, y)
    const woody = (k: number) =>
      height[k]! >= TREE_MIN && (drawn[k] !== GROVE || height[k]! >= TAKEN_BACK)
    // The trees over the tile and its margin, its own and its neighbours', in NEAR m buckets.
    const bucketCols = Math.ceil((PIXEL * cols) / NEAR),
      bucketRows = Math.ceil((PIXEL * rows) / NEAR),
      buckets = Array.from({ length: bucketCols * bucketRows }, () => [] as Array<number>)
    for (let b = j - 1; b <= j + 1; b++)
      for (let a = i - 1; a <= i + 1; a++) {
        const m = index.get(`${a}_${b}`)
        if (m === undefined) continue
        for (const k of treesOf(m)) {
          const bx = Math.floor((map.trees[3 * k]! - ex0) / NEAR),
            by = Math.floor((map.trees[3 * k + 1]! - ey0) / NEAR)
          if (bx >= 0 && by >= 0 && bx < bucketCols && by < bucketRows)
            buckets[by * bucketCols + bx]!.push(map.trees[3 * k]!, map.trees[3 * k + 1]!)
        }
      }
    /** Whether a tree stands within NEAR m of (x, y), a point of the tile. */
    const treeNear = (x: number, y: number) => {
      for (
        let by = Math.floor((y - NEAR - ey0) / NEAR);
        by <= Math.floor((y + NEAR - ey0) / NEAR);
        by++
      )
        for (
          let bx = Math.floor((x - NEAR - ex0) / NEAR);
          bx <= Math.floor((x + NEAR - ex0) / NEAR);
          bx++
        ) {
          const at = buckets[by * bucketCols + bx]!
          for (let q = 0; q < at.length; q += 2)
            if ((at[q]! - x) ** 2 + (at[q + 1]! - y) ** 2 <= NEAR * NEAR) return true
        }
      return false
    }
    /** The distance from (x, y), a tree of the tile, to its nearest other tree within NEAREST m (`Infinity`: none). */
    const nearestTree = (x: number, y: number) => {
      const bx = Math.floor((x - ex0) / NEAR),
        by = Math.floor((y - ey0) / NEAR)
      let least = Infinity
      // The buckets round its own, a ring at a time, while the next may hold a nearer tree: `ring` out, none is under (ring - 1) * NEAR m off.
      for (let ring = 0; ring <= NEAREST / NEAR && least > (NEAR * (ring - 1)) ** 2; ring++)
        for (let b = by - ring; b <= by + ring; b++)
          for (let a = bx - ring; a <= bx + ring; a += Math.abs(b - by) === ring ? 1 : 2 * ring) {
            const at = buckets[b * bucketCols + a]!
            for (let q = 0; q < at.length; q += 2) {
              const d2 = (at[q]! - x) ** 2 + (at[q + 1]! - y) ** 2
              if (d2 > 0 && d2 <= NEAREST * NEAREST) least = Math.min(least, d2)
            }
          }
      return Math.sqrt(least)
    }
    /** The canopy's highest within TOP_REACH of (x, y), m (TALLEST_TREE at most): the pixels whose centres lie within it. */
    const highest = (x: number, y: number) => {
      let top = 0
      for (let r = Math.floor((y - TOP_REACH) / PIXEL); PIXEL * r <= y + TOP_REACH; r++)
        for (let c = Math.floor((x - TOP_REACH) / PIXEL); PIXEL * c <= x + TOP_REACH; c++)
          if ((PIXEL * c + PIXEL / 2 - x) ** 2 + (PIXEL * r + PIXEL / 2 - y) ** 2 <= TOP_REACH ** 2)
            top = Math.max(top, height[(r - block.r0) * cols + c - block.c0]!)
      return Math.min(top / 2, TALLEST_TREE)
    }
    // The tile's trees: each on a canopy its kind may stand on, clear, as tall as the canopy round it
    // and its crown no wider than it may be.
    for (const k of treesOf(n)) {
      const x = map.trees[3 * k]!,
        y = map.trees[3 * k + 1]!,
        id = map.treeIds[k]!,
        p = pixel(x, y)
      trees++
      const olive = id >= OLIVE_TREES
      if (
        olive ? drawn[p] !== GROVE || height[p]! < OLIVE_MIN || height[p]! >= TAKEN_BACK : !woody(p)
      )
        note(found.offCanopy, `${olive ? "olive" : "tree"} ${id} at ${x},${y}: ${height[p]! / 2} m`)
      if (!may(x, y, p, (a, b) => !inside(a, b))) note(found.inClearance, `${id} at ${x},${y}`)
      const size = map.trees[3 * k + 2]!,
        top = highest(x, y)
      if (heightOf(size) !== top)
        note(found.offHeight, `${id} at ${x},${y}: ${heightOf(size)} m, the canopy ${top} m`)
      // Half the way to the nearest tree, to the decimetre the map stores: the least crown wins over it.
      const crown = crownOf(size),
        half = Math.round((10 * nearestTree(x, y)) / 2) / 10
      if (
        crown < CROWN_RADII.least ||
        crown > CROWN_RADII.most ||
        crown > Math.max(CROWN_RADII.least, half)
      )
        note(found.offCrown, `${id} at ${x},${y}: ${crown} m, half the way to the next ${half} m`)
    }
    // A treetop: pinned, woody, topping its 3 × 3 (a tie to the first in id order), where a tree may stand.
    // A treetop checked is one past the clearances' slack; its rivals, any short of it.
    const strict = new Int8Array(cols * rows).fill(-1),
      lenient = new Int8Array(cols * rows).fill(-1)
    const isTop = (k: number, tops: Int8Array) => {
      if (tops[k] !== -1) return tops[k] === 1
      const h = pinned[k]!
      let top = h !== NO_CANOPY && woody(k)
      for (let dr = -1; dr <= 1 && top; dr++)
        for (let dc = -1; dc <= 1 && top; dc++) {
          const m = k + dr * cols + dc
          if (m !== k && (height[m]! > h || (height[m] === h && m < k))) top = false
        }
      if (top) {
        const c = k % cols,
          r = (k - c) / cols
        top = may(
          ex0 + PIXEL * c + PIXEL / 2,
          ey0 + PIXEL * r + PIXEL / 2,
          k,
          tops === strict ? (a, b) => !keepOut.covers(a, b) : (a, b) => !inside(a, b),
        )
      }
      tops[k] = top ? 1 : 0
      return top
    }
    const reach = Math.floor(RIVAL / PIXEL)
    for (let r = MARGIN; r < MARGIN + SIDE; r++)
      for (let c = MARGIN; c < MARGIN + SIDE; c++) {
        const k = r * cols + c
        if (deep[k] !== 1 || !isTop(k, strict)) continue
        treetops++
        const x = ex0 + PIXEL * c + PIXEL / 2,
          y = ey0 + PIXEL * r + PIXEL / 2
        if (treeNear(x, y)) continue
        let rival = false
        for (let dr = -reach; dr <= reach && !rival; dr++)
          for (let dc = -reach; dc <= reach && !rival; dc++) {
            if ((PIXEL * dr) ** 2 + (PIXEL * dc) ** 2 > RIVAL * RIVAL) continue
            const m = k + dr * cols + dc
            if (m === k || !isTop(m, lenient)) continue
            rival = pinned[m]! > pinned[k]! || (pinned[m] === pinned[k] && m < k)
          }
        if (!rival) note(found.bare, `${x},${y}: ${pinned[k]! / 2} m`)
      }
  })
  return { trees, treetops, ...found }
}

/** The pinned canopy of the frame `map` is in (a test region's, Lunigiana's), on the pixels from (0, 0). */
const canopyFor = ({ origin }: Pick<JoinedMap, "origin">): CanopySource => {
  const region = [regionFromArgs([]), regionFromArgs(["--region", "cesena"])].find(
    (r) => r.origin.lat === origin.lat && r.origin.lon === origin.lon,
  )!
  return canopyReader(join(import.meta.dirname, "../../..", canopyDir(region)), { x: 0, y: 0 }, [])
}

/** Asserts `checkTrees` finds nothing amiss on `map`, over `least` trees and `tops` treetops at least. */
export const assertTrees = (name: string, map: JoinedMap, least: number, tops: number): void => {
  const found = checkTrees(map, canopyFor(map))
  assert.ok(found.trees >= least, `${name}: ${found.trees} trees`)
  assert.ok(found.treetops >= tops, `${name}: ${found.treetops} treetops checked`)
  assert.deepEqual(found.offCanopy, [], `${name}: trees off the canopy their kind stands on`)
  assert.deepEqual(
    found.offHeight,
    [],
    `${name}: trees not as tall as the canopy's highest within 2 m`,
  )
  assert.deepEqual(
    found.offCrown,
    [],
    `${name}: crowns not 1.5–8 m or wider than half the way to the nearest tree`,
  )
  assert.deepEqual(found.inClearance, [], `${name}: trees inside a clearance`)
  assert.deepEqual(
    found.bare,
    [],
    `${name}: treetops with no tree within ${NEAR} m nor a higher treetop within ${RIVAL} m`,
  )
}
