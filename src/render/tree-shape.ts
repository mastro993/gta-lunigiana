/**
 * The site shapes: how the ground under a tree and the trees round it shape its crown
 * (docs/specs/tree-canopy.md, slice 6). On a slope steeper than `STEEP` a tree leans downhill; near
 * the treeline (`HIGH`) and on a crest (`CREST`) its crown stands flatter and wider (`FLATTEN`) and
 * leans downwind (`DOWNWIND`); a wood's tree with open ground on half its round or more (`EDGE`)
 * leans out to it. A lean here is east and north, in shares of the most a tree leans (render/trees'
 * `LEAN`). Read by render/tree-species's `siteAt`, so a tree's shape is the same whichever tile or
 * chunk asks.
 *
 * @module render/tree-shape
 */
import { MAP, treesIn } from "../sim/map/index.ts"
import { CELL, cellBox } from "../sim/map/lattice.ts"
import { REGIME_SPECS } from "../sim/sky/regimes.ts"
import { TOWARD } from "../sim/sky/weather.ts"

/** The slope (rise over run of a tree's `SLOPE` square) from which a tree leans downhill, and at which it leans all `LEAN` (design values). */
export const STEEP = { from: 0.3, full: 1 } as const
/** The height, m a.s.l., from which crowns flatten toward the treeline, and at which they are flattest: past the top of the beech's belt (design values). */
export const HIGH = { from: 1450, full: 1650 } as const
/** How far a crest stands over the ground round it, m (`siteAt`), where its crowns start to flatten and where they are flattest (design values). */
export const CREST = { from: 2, full: 6 } as const
/** A flattest crown's height and radius, as shares less and more than a sheltered one's (design values): its tree's height stays. */
export const FLATTEN = { tall: 0.35, wide: 0.25 } as const
/** Where an exposed crown leans, rad counter-clockwise from east: downwind of the windy regime's cold northerly, the tramontana (sim/sky/weather). */
export const DOWNWIND = TOWARD[REGIME_SPECS.windy.flow]
/**
 * How far round a wood's tree its neighbours are looked for, m: with none on half its round or
 * more, it stands at the wood's edge (a design value). The spec's 8 m found a gap round half the
 * woods' trees well inside them on tiles 0_0 and −2_4 (the lattice's 7.07 m cells jitter): 14 m
 * finds one round 0.1%, and round 72–75% of the trees at a clear edge.
 */
export const EDGE = 14

/** How far `v` stands into `range`, 0 at its `from` … 1 at its `full` and past. */
const ramp = (v: number, { from, full }: { readonly from: number; readonly full: number }) =>
  Math.min(1, Math.max(0, (v - from) / (full - from)))

/** How flat and wide a crown stands, 0 … 1 (`FLATTEN`): its ground's height `z` m a.s.l. near the treeline, or its `crest` m over the ground round it, whichever more. */
export const flatOf = (z: number, crest: number): number =>
  Math.max(ramp(z, HIGH), ramp(crest, CREST))

/**
 * The lean the ground gives a tree, east and north, shares of `LEAN`: down its slope, rising `east`
 * and `north` (rise over run), as far as `STEEP` says, and downwind by its crown's `flat`.
 */
export const groundLean = (east: number, north: number, flat: number): [number, number] => {
  const slope = Math.hypot(east, north),
    down = slope === 0 ? 0 : ramp(slope, STEEP) / slope
  return [-east * down + flat * Math.cos(DOWNWIND), -north * down + flat * Math.sin(DOWNWIND)]
}

/**
 * The trees round a box, every tree of the map within `EDGE` of it (its tiles in memory) and its
 * mirrors past the map edges: cell (cx, cy) of `EDGE` m cells from (x0, y0) holds those from
 * `starts[k]` to `starts[k + 1]` in `xs` and `ys`, k = cy · nx + cx.
 */
export interface Stand {
  readonly x0: number
  readonly y0: number
  readonly nx: number
  readonly ny: number
  readonly starts: Int32Array
  readonly xs: Float64Array
  readonly ys: Float64Array
}

/** The map box the trees round box (minX, minY, maxX, maxY) are read from (`standOver`): its tiles must be in memory. */
export const standReads = (
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
): readonly [number, number, number, number] =>
  cellBox(MAP.walls.lattice.trees, CELL, minX - EDGE, minY - EDGE, maxX + EDGE, maxY + EDGE)

/** The trees round the box (minX, minY, maxX, maxY): every one within `EDGE` of it and its mirrors (`Stand`). */
export const standOver = (minX: number, minY: number, maxX: number, maxY: number): Stand => {
  const bounds = MAP.bounds,
    x0 = minX - EDGE,
    y0 = minY - EDGE,
    x1 = maxX + EDGE,
    y1 = maxY + EDGE
  const found: Array<number> = []
  // A point past the box is dropped (a mirror past no edge is NaN, and so dropped too).
  const keep = (x: number, y: number) => {
    if (x >= x0 && x <= x1 && y >= y0 && y <= y1) found.push(x, y)
  }
  treesIn(x0, y0, x1, y1, (x, y) => {
    keep(x, y)
    // A tree within EDGE of an edge is mirrored across it (render/trees' apron): its images
    // stand within EDGE of the box only if it does.
    const mx =
        x - bounds.minX < EDGE
          ? 2 * bounds.minX - x
          : bounds.maxX - x < EDGE
            ? 2 * bounds.maxX - x
            : Number.NaN,
      my =
        y - bounds.minY < EDGE
          ? 2 * bounds.minY - y
          : bounds.maxY - y < EDGE
            ? 2 * bounds.maxY - y
            : Number.NaN
    keep(mx, y)
    keep(x, my)
    keep(mx, my)
  })
  const nx = Math.floor((x1 - x0) / EDGE) + 1,
    ny = Math.floor((y1 - y0) / EDGE) + 1,
    count = found.length / 2,
    cells = new Int32Array(count),
    starts = new Int32Array(nx * ny + 1)
  for (let n = 0; n < count; n++) {
    const k =
      Math.floor((found[2 * n + 1]! - y0) / EDGE) * nx + Math.floor((found[2 * n]! - x0) / EDGE)
    cells[n] = k
    starts[k + 1]!++
  }
  for (let k = 0; k < nx * ny; k++) starts[k + 1]! += starts[k]!
  const xs = new Float64Array(count),
    ys = new Float64Array(count),
    next = starts.slice(0, -1)
  for (let n = 0; n < count; n++) {
    const at = next[cells[n]!]!++
    xs[at] = found[2 * n]!
    ys[at] = found[2 * n + 1]!
  }
  return { x0, y0, nx, ny, starts, xs, ys }
}

/**
 * Half the round, rad, less what the bearings' floats lose: trees stand on whole metres, so two
 * neighbours within `EDGE` either stand exactly opposite or a gap is 1/EDGE² rad off half the round.
 */
const HALF = Math.PI - 1e-9
/** Scratch for a tree's neighbours' bearings, grown as needed. */
let bearings = new Float64Array(64)

/**
 * Where the tree at (x, y), inside `stand`'s box, stands open, rad counter-clockwise from east: the
 * middle of the widest gap, half its round or more, between its neighbours within `EDGE`; NaN with
 * none that wide, or no neighbour at all. Read from the neighbours' bearings alone, in order, so the
 * same whichever box they were gathered over.
 */
export const edgeOf = (stand: Stand, x: number, y: number): number => {
  const { x0, y0, nx, ny, starts, xs, ys } = stand,
    cx = Math.floor((x - x0) / EDGE),
    cy = Math.floor((y - y0) / EDGE),
    i0 = Math.max(0, cx - 1),
    i1 = Math.min(nx - 1, cx + 1),
    j0 = Math.max(0, cy - 1),
    j1 = Math.min(ny - 1, cy + 1)
  // A neighbour in each of the four open quadrants leaves no gap of half the round: most of a
  // wood's trees, told without a bearing.
  let quadrants = 0,
    count = 0
  // The tree's own row first, where its four quadrants are likeliest met.
  for (let r = 0; r < 3; r++) {
    const j = r === 0 ? cy : r === 1 ? cy - 1 : cy + 1
    if (j < j0 || j > j1) continue
    for (let p = starts[j * nx + i0]!; p < starts[j * nx + i1 + 1]!; p++) {
      const dx = xs[p]! - x,
        dy = ys[p]! - y,
        d2 = dx * dx + dy * dy
      if (d2 === 0 || d2 > EDGE * EDGE) continue
      count++
      if (dx === 0 || dy === 0) continue
      quadrants |= 1 << ((dx > 0 ? 0 : 1) + (dy > 0 ? 0 : 2))
      if (quadrants === 15) return Number.NaN
    }
  }
  if (count === 0) return Number.NaN
  if (count > bearings.length) bearings = new Float64Array(2 * count)
  let n = 0
  for (let j = j0; j <= j1; j++)
    for (let p = starts[j * nx + i0]!; p < starts[j * nx + i1 + 1]!; p++) {
      const dx = xs[p]! - x,
        dy = ys[p]! - y,
        d2 = dx * dx + dy * dy
      if (d2 !== 0 && d2 <= EDGE * EDGE) bearings[n++] = Math.atan2(dy, dx)
    }
  const sorted = bearings.subarray(0, count).sort()
  let widest = sorted[0]! + 2 * Math.PI - sorted[count - 1]!,
    from = sorted[count - 1]!
  for (let k = 1; k < count; k++)
    if (sorted[k]! - sorted[k - 1]! > widest) {
      widest = sorted[k]! - sorted[k - 1]!
      from = sorted[k - 1]!
    }
  return widest >= HALF ? from + widest / 2 : Number.NaN
}

/** Where the tree at (x, y) stands open (`edgeOf`), from the trees round it alone (their tiles in memory). */
export const edgeAround = (x: number, y: number): number => edgeOf(standOver(x, y, x, y), x, y)
