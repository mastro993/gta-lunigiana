/**
 * Collision helpers on top of ritmo-math's `Collide2`, which sweeps and pushes one circle against
 * the map's wall segments: a rigid group of circles moved as one (a car is a row of circles along
 * its axis), push-out repeated for concave corners, a static broad phase, and polygon geometry.
 *
 * @module collide
 */
import { Collide2, Vec2 } from "@typeonce/ritmo-math"

import type { Segment } from "./map/index.ts"

/** The projection parameter t in [0,1] of (px,py) on segment a-b: `segDist2`'s, with no object. */
export const segT = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number => {
  const ex = bx - ax,
    ey = by - ay,
    l2 = ex * ex + ey * ey
  return l2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * ex + (py - ay) * ey) / l2)) : 0
}

/** Squared distance from (px,py) to the point `t` along segment a-b, its projection's (`segT`) when not given: `segDist2`'s, with no object. */
export const segD2 = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  t = segT(px, py, ax, ay, bx, by),
): number => {
  const dx = ax + (bx - ax) * t - px,
    dy = ay + (by - ay) * t - py
  return dx * dx + dy * dy
}

/** Squared distance from (px,py) to segment a-b and the projection parameter t in [0,1]. */
export const segDist2 = (
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): { d2: number; t: number } => {
  const t = segT(px, py, ax, ay, bx, by)
  return { d2: segD2(px, py, ax, ay, bx, by, t), t }
}

/** A block of a raster's pixels: columns c0 … c0 + cols − 1, rows r0 … r0 + rows − 1. */
export interface PixelBlock {
  readonly c0: number
  readonly r0: number
  readonly cols: number
  readonly rows: number
}

/**
 * Even-odd scanline fill of one polygon (flat rings) over the pixels of `block` on the lattice of
 * `res` pixels from (x0, y0), pixel (c, r) centred at (x0 + (c + 0.5) * res, y0 + (r + 0.5) * res);
 * calls `set` per pixel by its index within the block, row-major. The block may lie anywhere on the
 * lattice (c0 and r0 below 0 too), and gets the pixels a fill of any block round it sets there.
 */
export const fillPolygon = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  x0: number,
  y0: number,
  res: number,
  block: PixelBlock,
  set: (k: number) => void,
): void => {
  const { c0, r0, cols: bc, rows: br } = block
  let lo = Number.MAX_VALUE,
    hi = -Number.MAX_VALUE
  for (const r of rings)
    for (let i = 1; i < r.length; i += 2) [lo, hi] = [Math.min(lo, r[i]!), Math.max(hi, r[i]!)]
  const first = Math.max(r0, Math.floor((lo - y0) / res)),
    last = Math.min(r0 + br - 1, Math.floor((hi - y0) / res))
  // Where the edges cross each row's centre line, an edge at a time: it crosses none but those of the
  // rows from one of its ends to the other.
  const crossings: Array<Array<number>> = []
  for (let row = first; row <= last; row++) crossings.push([])
  for (const r of rings) {
    const n = r.length / 2
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const xi = r[2 * i]!,
        yi = r[2 * i + 1]!,
        xj = r[2 * j]!,
        yj = r[2 * j + 1]!,
        to = Math.min(last, Math.floor((Math.max(yi, yj) - y0) / res))
      for (let row = Math.max(first, Math.floor((Math.min(yi, yj) - y0) / res)); row <= to; row++) {
        const yc = y0 + (row + 0.5) * res
        if (yi > yc !== yj > yc)
          crossings[row - first]!.push(xi + ((yc - yi) * (xj - xi)) / (yj - yi))
      }
    }
  }
  for (let row = first; row <= last; row++) {
    const xs = crossings[row - first]!.sort((a, b) => a - b)
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (
        let c = Math.max(c0, Math.ceil((xs[k]! - x0) / res - 0.5));
        c <= Math.min(c0 + bc - 1, Math.floor((xs[k + 1]! - x0) / res - 0.5));
        c++
      )
        set((row - r0) * bc + c - c0)
  }
}

/** Distance from (x, y) to the segment (ax, ay)-(bx, by), m: `segmentDistance` with no segment to build. */
export const distanceToSegment = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  x: number,
  y: number,
): number => {
  const ex = bx - ax,
    ey = by - ay
  const len2 = ex * ex + ey * ey
  const u = len2 > 1e-12 ? Math.max(0, Math.min(1, ((x - ax) * ex + (y - ay) * ey) / len2)) : 0
  return Math.sqrt((x - ax - ex * u) ** 2 + (y - ay - ey * u) ** 2)
}

/** Distance from (x, y) to segment `s`, m. */
export const segmentDistance = (s: Segment, x: number, y: number): number =>
  distanceToSegment(s.ax, s.ay, s.bx, s.by, x, y)

/**
 * Pushes a circle out of every segment it overlaps, leaving `skin`. Repeats
 * (up to PUSH_PASSES) because leaving one wall can push it into another, as
 * in a concave corner.
 */
export const pushOutSegments = (
  c: Vec2.Vec2,
  r: number,
  segs: ReadonlyArray<Segment>,
  skin = Collide2.defaultSkin,
): Vec2.Vec2 => {
  let at = c
  for (let pass = 0; pass < PUSH_PASSES; pass++) {
    const out = Collide2.pushOut(at, r, { segments: segs }, skin)
    if (out.x === at.x && out.y === at.y) break
    at = out
  }
  return at
}

/** How far past a swept circle's box a wall lies, m, for no rounding to make a contact of it. */
const HAIR = 1e-6

// ponytail: a fixed number of push-out passes; a body squeezed between walls closer than its diameter can still overlap one. Upgrade: solve the contacts together.
const PUSH_PASSES = 4

/**
 * Moves a rigid group of circles (a pedestrian = one offset at 0,0; a car = a
 * row of offsets along its axis) by one shared `delta`, stopping at the earliest
 * contact of any circle and sliding along it.
 */
export const moveCircles = (
  center: Vec2.Vec2,
  offsets: ReadonlyArray<Vec2.Vec2>,
  delta: Vec2.Vec2,
  r: number,
  segs: ReadonlyArray<Segment>,
  skin = Collide2.defaultSkin,
): Collide2.MoveResult => {
  // Push-out per circle, repeated: freeing one circle of a car can push another into a wall.
  let position = center
  for (let pass = 0; pass < PUSH_PASSES; pass++) {
    const before = position
    for (const off of offsets) {
      const part = Vec2.add(position, off)
      position = Vec2.add(position, Vec2.subtract(pushOutSegments(part, r, segs, skin), part))
    }
    if (position.x === before.x && position.y === before.y) break
  }
  let rx = delta.x
  let ry = delta.y
  let blocked = false
  for (let i = 0; i < 4; i++) {
    if (rx * rx + ry * ry < 1e-12) break
    let hit: Collide2.Hit | undefined
    for (const off of offsets) {
      const origin = Vec2.add(position, off),
        west = origin.x + Math.min(0, rx) - r - HAIR,
        east = origin.x + Math.max(0, rx) + r + HAIR,
        south = origin.y + Math.min(0, ry) - r - HAIR,
        north = origin.y + Math.max(0, ry) + r + HAIR
      for (const s of segs) {
        // Most walls a query answers stand in its 16 m cells but off the way, where the circle meets none.
        if ((s.ax < west && s.bx < west) || (s.ax > east && s.bx > east)) continue
        if ((s.ay < south && s.by < south) || (s.ay > north && s.by > north)) continue
        const h = Collide2.sweepCircleSegment(origin, { x: rx, y: ry }, r, s)
        if (h !== undefined && (hit === undefined || h.time < hit.time)) hit = h
      }
    }
    if (hit === undefined) {
      position = { x: position.x + rx, y: position.y + ry }
      break
    }
    blocked = true
    position = {
      x: position.x + rx * hit.time + hit.nx * skin,
      y: position.y + ry * hit.time + hit.ny * skin,
    }
    const remaining = 1 - hit.time
    rx *= remaining
    ry *= remaining
    const into = rx * hit.nx + ry * hit.ny
    if (into < 0) {
      rx -= into * hit.nx
      ry -= into * hit.ny
    }
  }
  return { position, blocked }
}

/** An axis-aligned box: minX, minY, maxX, maxY. */
type Box = readonly [number, number, number, number]

/**
 * Static broad phase for things that never move (walls, trees, road edges): a uniform grid over
 * `count` boxes, built once, with every cell's item indices packed into one Int32Array (SpatialGrid
 * is made to be rebuilt every step and keeps an array per cell: ~6x the memory for the map walls).
 * The query calls `visit` once for every item whose cells overlap the box (a superset: run the
 * exact test), in a fixed order: cells south to north, west to east, items by index. The cells count
 * from the items' lowest corner, or from `at` when given: a lookup whose order the game draws on
 * counts from the region's anchor, so that a part joining the map far off moves none of its cells.
 */
export const staticGrid = (
  count: number,
  boxOf: (item: number) => Box,
  cellSize: number,
  at?: readonly [x: number, y: number],
) => {
  if (!(cellSize > 0)) throw new Error(`cell size must be > 0, got ${cellSize}`)
  // Each box asked for once, not again per cell pass: minX, minY, maxX, maxY at 4i (≈ 32 MB, freed once built, for the million trees).
  const boxes = new Float64Array(count * 4)
  let x0 = 0,
    y0 = 0,
    x1 = 0,
    y1 = 0
  for (let i = 0; i < count; i++) {
    // Indexed, not destructured: destructuring measured twice as slow over the million trees.
    const box = boxOf(i),
      ax = box[0],
      ay = box[1],
      bx = box[2],
      by = box[3]
    boxes[4 * i] = ax
    boxes[4 * i + 1] = ay
    boxes[4 * i + 2] = bx
    boxes[4 * i + 3] = by
    x0 = i === 0 ? ax : Math.min(x0, ax)
    y0 = i === 0 ? ay : Math.min(y0, ay)
    x1 = i === 0 ? bx : Math.max(x1, bx)
    y1 = i === 0 ? by : Math.max(y1, by)
  }
  // The lattice's corner, and the cell of the items' lowest corner on it, the grid's first.
  const ox = at?.[0] ?? x0,
    oy = at?.[1] ?? y0,
    c0 = Math.floor((x0 - ox) / cellSize),
    r0 = Math.floor((y0 - oy) / cellSize)
  const col = (x: number) => Math.floor((x - ox) / cellSize) - c0,
    row = (y: number) => Math.floor((y - oy) / cellSize) - r0
  const cols = col(x1) + 1,
    rows = row(y1) + 1
  const { held, before, starts, items } = cellIndex(
    count,
    cols,
    rows,
    boxes,
    ox,
    oy,
    cellSize,
    c0,
    r0,
  )
  // seen[item] === query marks an item already visited by this query (items spanning several cells).
  const seen = new Int32Array(count)
  let query = 0
  return (
    minX: number,
    minY: number,
    maxX: number,
    maxY: number,
    visit: (item: number) => void,
  ): void => {
    if (query === 0x7fffffff) {
      seen.fill(0)
      query = 0
    }
    query++
    const c0 = Math.max(0, col(minX)),
      c1 = Math.min(cols - 1, col(maxX))
    for (let r = Math.max(0, row(minY)), r1 = Math.min(rows - 1, row(maxY)); r <= r1; r++) {
      // The row's first held cell's list comes after those of every held cell before it.
      let k = r * cols + c0,
        list = before[k >>> 5]! + heldBelow(held[k >>> 5]!, k & 31)
      for (const last = k + c1 - c0; k <= last; k++) {
        if ((held[k >>> 5]! & (1 << (k & 31))) === 0) continue
        for (let j = starts[list]!, end = starts[list + 1]!; j < end; j++) {
          const item = items[j]!
          if (seen[item] === query) continue
          seen[item] = query
          visit(item)
        }
        list++
      }
    }
  }
}

/** How many of the `bit` low bits of `word` are set. */
const heldBelow = (word: number, bit: number): number => {
  let v = word & ((1 << bit) - 1)
  v -= (v >>> 1) & 0x55555555
  v = (v & 0x33333333) + ((v >>> 2) & 0x33333333)
  return Math.imul((v + (v >>> 4)) & 0x0f0f0f0f, 0x01010101) >>> 24
}

/**
 * `staticGrid`'s cells as a compact index of `count` items over `cols` × `rows` cells (item `i`'s box, at `boxes[4i]`, covers the
 * cells from its lowest corner's to its highest's on the lattice at (`ox`, `oy`) of `cellSize` m cells, counted from cell
 * (`c0`, `r0`)): a bit per cell, set when it holds an item (`held`, 32 cells a word), per word the held cells before it
 * (`before`), and the held cells' lists alone, in cell order: the n-th held cell's items are `items[starts[n]] … items[starts[n +
 * 1] − 1]`, by index. A list start for every cell, empty or not, took 4 bytes a cell: 4.8 MB a grid over Lunigiana's box at 32 m
 * cells, most of them empty, 54 MB over the game's grids with Pontremoli's part. The cell loops are written out in both passes,
 * not a callback per cell: a call a cell, in code not yet compiled (the browser's start), cost half of a grid's build.
 */
const cellIndex = (
  count: number,
  cols: number,
  rows: number,
  boxes: Float64Array,
  ox: number,
  oy: number,
  cellSize: number,
  c0: number,
  r0: number,
) => {
  const cellCount = cols * rows
  // Cell k's count at k + 1, then summed: where its list starts, then the fill's cursor. Each item's first and last cell column
  // and its first and last cell row, kept for the fill.
  const at = new Int32Array(cellCount + 1),
    span = new Int32Array(4 * count)
  for (let i = 0; i < count; i++) {
    const k = 4 * i,
      cLo = Math.floor((boxes[k]! - ox) / cellSize) - c0,
      cHi = Math.floor((boxes[k + 2]! - ox) / cellSize) - c0,
      rLo = Math.floor((boxes[k + 1]! - oy) / cellSize) - r0,
      rHi = Math.floor((boxes[k + 3]! - oy) / cellSize) - r0
    span[k] = cLo
    span[k + 1] = cHi
    span[k + 2] = rLo
    span[k + 3] = rHi
    for (let r = rLo; r <= rHi; r++) for (let c = cLo; c <= cHi; c++) at[r * cols + c + 1]!++
  }
  const held = new Int32Array((cellCount + 31) >>> 5),
    before = new Int32Array(held.length)
  let lists = 0,
    sum = 0
  for (let w = 0; w < held.length; w++) {
    before[w] = lists
    let bits = 0
    for (let b = 0, k = 32 * w, end = Math.min(32, cellCount - k); b < end; b++, k++) {
      // 1 for a cell that holds any, without a branch.
      const count = at[k + 1]!,
        any = (count | -count) >>> 31
      bits |= any << b
      lists += any
      sum += count
      at[k + 1] = sum
    }
    held[w] = bits
  }
  // The held cells' starts, word by word: most words hold none.
  const starts = new Int32Array(lists + 1)
  for (let w = 0, n = 0; w < held.length; w++)
    for (let bits = held[w]!; bits !== 0; bits &= bits - 1)
      starts[++n] = at[32 * w + 31 - Math.clz32(bits & -bits) + 1]!
  const items = new Int32Array(at[cellCount]!)
  for (let i = 0; i < count; i++) {
    const k = 4 * i,
      cHi = span[k + 1]!,
      rHi = span[k + 3]!
    for (let r = span[k + 2]!; r <= rHi; r++)
      for (let c = span[k]!; c <= cHi; c++) items[at[r * cols + c]!++] = i
  }
  return { held, before, starts, items }
}

/** Whether (x, y) is inside a flat ring [x0, y0, x1, y1, ...] (even-odd). */
export const pointInRing = (x: number, y: number, ring: ReadonlyArray<number>): boolean => {
  let inside = false
  const n = ring.length / 2
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = ring[2 * i]!,
      yi = ring[2 * i + 1]!,
      xj = ring[2 * j]!,
      yj = ring[2 * j + 1]!
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
  }
  return inside
}

/** Whether (x, y) is inside `rings`, even-odd over them all (a hole's inside is outside), as the land cover fills them. */
export const inRings = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  x: number,
  y: number,
): boolean => {
  let inside = false
  for (const ring of rings) if (pointInRing(x, y, ring)) inside = !inside
  return inside
}

/** Where along the segment a→b (a share, strictly inside it) it crosses the segment c→d; undefined where it does not. */
const crossAt = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): number | undefined => {
  const rx = bx - ax,
    ry = by - ay,
    sx = dx - cx,
    sy = dy - cy,
    den = rx * sy - ry * sx
  if (den === 0) return undefined
  const qx = cx - ax,
    qy = cy - ay,
    t = (qx * sy - qy * sx) / den,
    u = (qx * ry - qy * rx) / den
  return t > 0 && t < 1 && u >= 0 && u <= 1 ? t : undefined
}

/**
 * The parts of a segment a→b inside flat `rings` (even-odd over them all), as shares along it from
 * a, in order: the segment cut where it crosses their edges (found in a 32 m grid of them), each
 * part kept whose middle lies inside and that is `shortest` m long at least.
 */
export const insideSpans = (rings: ReadonlyArray<ReadonlyArray<number>>, shortest = 0) => {
  const edges: Array<number> = []
  for (const ring of rings)
    for (let k = 0, n = ring.length; k < n; k += 2)
      edges.push(ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!)
  const near = staticGrid(
    edges.length / 4,
    (i) => [
      Math.min(edges[4 * i]!, edges[4 * i + 2]!),
      Math.min(edges[4 * i + 1]!, edges[4 * i + 3]!),
      Math.max(edges[4 * i]!, edges[4 * i + 2]!),
      Math.max(edges[4 * i + 1]!, edges[4 * i + 3]!),
    ],
    32,
  )
  const inside = (x: number, y: number) =>
    rings.reduce((odd, ring) => odd !== pointInRing(x, y, ring), false)
  return (ax: number, ay: number, bx: number, by: number): Array<readonly [number, number]> => {
    const cuts = [0, 1]
    near(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by), (i) => {
      const e = 4 * i,
        t = crossAt(ax, ay, bx, by, edges[e]!, edges[e + 1]!, edges[e + 2]!, edges[e + 3]!)
      if (t !== undefined) cuts.push(t)
    })
    cuts.sort((p, q) => p - q)
    const out: Array<readonly [number, number]> = [],
      length2 = (bx - ax) * (bx - ax) + (by - ay) * (by - ay)
    for (let n = 0; n + 1 < cuts.length; n++) {
      const t0 = cuts[n]!,
        t1 = cuts[n + 1]!,
        t = (t0 + t1) / 2
      if (
        t1 > t0 &&
        (t1 - t0) * (t1 - t0) * length2 >= shortest * shortest &&
        inside(ax + (bx - ax) * t, ay + (by - ay) * t)
      )
        out.push([t0, t1])
    }
    return out
  }
}
