// The deterministic tree scatter: a jittered lattice inside the woods, sparse trees on the banks of
// the wider streams, and the olive groves' trees on a 7 m lattice of their own. The lattices and
// their 2 m masks (woods, olive groves, other areas, buildings) start at the region's anchor, fixed
// for good, and a tree's id is its lattice cell's number (a bank tree's, its 4 m cell's, past every
// lattice cell's; an olive's, its cell's past every bank cell's, from OLIVE_TREES), so no lattice
// tree moves, and no tree changes its id or its look, as parts are added (a bank tree keeps its step
// along its way, but stands off its piece's bed, which may change where the outline cuts the way).
// The scatter works a window at a time (in the build, each of the region's 2 km tiles), rasterising
// the masks over the window alone; a tree belongs to the window holding its rounded point, so two
// lattice points that round onto one spot meet in one window, which keeps the first.
import type { Area } from "../sim/map/index.ts"
import { isWood, OLIVE_TREES, TILE } from "../sim/map/kinds.ts"
import { fillRank } from "../sim/map/raster.ts"
import { collect } from "./collect.ts"
import type { BuildingF, RailF, RoadF, WaterF } from "./features.ts"
import { arcLengths, fillPolygon, hash01, pointAt, ringBox } from "./geometry.ts"
import type { Rect, Region } from "./region.ts"
import { segIndex } from "./spatial-index.ts"

const TREE_AREA = 50 // m² per tree
/** The lattice's step, m: one cell, and at most one tree, per TREE_AREA. */
const STEP = Math.sqrt(TREE_AREA)
const MASK_RES = 2
/** A bank tree may stand every BANK_STEP m along its stream's way, on either side. */
const BANK_STEP = 9
/** One bank tree per BANK_CELL m cell from the anchor (its id): tile seams fall on cell edges. */
const BANK_CELL = 4
/** Lattice cells numbered each way from the anchor: 8192, 57.9 km. */
const SPAN = 8192
/** Bank cells numbered each way from the anchor: 16384, 65.5 km. */
const BANK_SPAN = 16384
/** The olive groves' lattice step, m: a tree a cell, as the Lunigiana's groves are planted. */
const OLIVE_STEP = 7
/**
 * How far an olive stands off the whole metre by its cell's middle at most, m, either way: a
 * grove's rows, not a grid. Rounded to the metre, it stands 2, 3 or 4 m into its cell (a quarter,
 * a half and a quarter of them), 5–9 m from the next in its row.
 */
const OLIVE_JITTER = 1
/**
 * The first bank tree's id, past every lattice cell's number (2^28; the last is 2^28 + 2^30 - 1). A
 * look's seeds, 3 * id and one more for a mirror (render/trees.ts), pass int32 for bank trees and
 * reach 4,026,531,838: hash01 takes them through ToInt32, which keeps any two below 2^32 apart.
 */
const BANKS = 4 * SPAN * SPAN

/** The features the trees keep off: roads (w/2 + 2 m), buildings (2 m), stream beds, the rail (6 m). */
interface KeptOff {
  readonly roads: ReadonlyArray<RoadF>
  readonly buildings: ReadonlyArray<BuildingF>
  readonly water: ReadonlyArray<WaterF>
  readonly rail: ReadonlyArray<RailF>
}

/** What the trees grow in (the woods, `WOODS`, and the olive groves) and keep out of (the other areas, and every feature). */
export interface TreeFeatures extends KeptOff {
  readonly areas: ReadonlyArray<Area>
  /**
   * The roads, water, rail and buildings beyond the play area, which the map leaves out
   * (`clipBeyond`): the trees keep off them there too, but grow no bank trees by their streams.
   */
  readonly beyond?: KeptOff
}

/** The id of lattice cell (gi, gj) from the anchor: its number, south to north, then west to east. */
const latticeId = (gi: number, gj: number): number => {
  if (gi < -SPAN || gi >= SPAN || gj < -SPAN || gj >= SPAN)
    throw new Error(`tree lattice cell (${gi}, ${gj}) is past the ${SPAN} cells the ids number`)
  return (gj + SPAN) * 2 * SPAN + gi + SPAN
}

/**
 * The id of olive cell (gi, gj) from the anchor: OLIVE_TREES plus its number, SPAN cells (57.3 km)
 * each way, the last below 2^31 (OLIVE_TREES + 2^28 - 1). Most olives' look's seeds (3 × id, a
 * mirror's one more: render/trees.ts) pass 2^32, and `hash01` wraps them (ToInt32): an olive's
 * onto a seed no other tree has (2 more than a multiple of 3), but a mirror's onto a wood's tree's
 * id × 3, a tree over 38 km away (its id 1,431,655,765 lower).
 */
const oliveId = (gi: number, gj: number): number => {
  if (gi < -SPAN || gi >= SPAN || gj < -SPAN || gj >= SPAN)
    throw new Error(`olive cell (${gi}, ${gj}) is past the ${SPAN} cells the ids number`)
  return OLIVE_TREES + (gj + SPAN) * 2 * SPAN + gi + SPAN
}

/** The id of bank cell (ci, cj) from the anchor: its number, past every lattice cell's. */
const bankId = (ci: number, cj: number): number => {
  if (ci < -BANK_SPAN || ci >= BANK_SPAN || cj < -BANK_SPAN || cj >= BANK_SPAN)
    throw new Error(`bank cell (${ci}, ${cj}) is past the ${BANK_SPAN} cells the ids number`)
  return BANKS + (cj + BANK_SPAN) * 2 * BANK_SPAN + ci + BANK_SPAN
}

/**
 * The bank trees' candidates of every stream at least 4 m wide, keyed by its OSM way, the step
 * along the whole way (pieces the outline cut count from the way's start, `WaterF.from`) and the
 * side, in that key order: where each stands, rounded and not, and its scale.
 */
const bankCandidates = (water: ReadonlyArray<WaterF>) => {
  const x: Array<number> = [],
    y: Array<number> = [],
    scale: Array<number> = []
  const wide = water.filter((w) => w.w >= 4).sort((a, b) => a.id - b.id || a.from - b.from)
  for (const w of wide) {
    const s = arcLengths(w.pts),
      end = w.from + s.at(-1)!
    for (let k = Math.ceil(w.from / BANK_STEP); k * BANK_STEP < end; k++)
      for (const side of [1, -1]) {
        if (hash01(w.id, k, side, 4) > 0.55) continue
        const p = pointAt(w.pts, s, k * BANK_STEP - w.from),
          off = side * (w.bed + 2 + 3 * hash01(w.id, k, side, 5))
        x.push(p.x - p.ty * off)
        y.push(p.y + p.tx * off)
        scale.push(0.8 + 0.5 * hash01(w.id, k, side, 6))
      }
  }
  return { x, y, scale }
}

/**
 * The scatter of `features` on `ground`'s lattices. `(window)` gives the trees whose rounded point
 * lies in the window [x0, y0, x1, y1) (whole metres) in id order (`TreeList`): in the woods, then
 * on the banks, each clear of the other areas, then in the olive groves, clear of the areas drawn
 * over them; all clear of the buildings (2 m), roads (w/2 + 2 m), stream beds and the rail (6 m),
 * 1 m inside the built terrain. Any cut of the ground into windows gives the same trees with the
 * same ids.
 */
export const treeScatter = (
  features: TreeFeatures,
  ground: Pick<Region, "anchor" | "bounds">,
): ((window: Rect) => TreeList) => {
  const { x: ax, y: ay } = ground.anchor,
    { minX, minY, maxX, maxY } = ground.bounds
  if (ax % BANK_CELL !== 0 || ay % BANK_CELL !== 0)
    throw new Error(`the tree anchor (${ax}, ${ay}) is off the ${BANK_CELL} m bank cells`)
  const { areas, water } = features
  const keptOff = features.beyond === undefined ? [features] : [features, features.beyond]
  const keepOut = segIndex<null>()
  for (const { roads, buildings, water, rail } of keptOff) {
    for (const r of roads) keepOut.addLine(r.pts, r.w / 2 + 2, null)
    for (const b of buildings) keepOut.addLine([...b.outer, b.outer[0]!, b.outer[1]!], 2, null)
    for (const w of water) keepOut.addLine(w.pts, w.bed, null)
    for (const r of rail) if (r.tunnel !== true) keepOut.addLine(r.pts, 6, null)
  }
  const WOOD = 0,
    OPEN = 1,
    BUILT = 2,
    GROVE = 3,
    OVER = 4
  // Each mask's polygons, with their boxes: the woods, every other area (the groves among them), the
  // buildings, the olive groves, and the areas the land cover draws over a grove (`FILL` in
  // sim/map/raster.ts), so the olives grow where it draws one.
  const over = fillRank("olive")
  const kinds = [
    areas.filter((a) => isWood(a.kind)).map((a) => a.rings),
    areas.filter((a) => !isWood(a.kind)).map((a) => a.rings),
    keptOff.flatMap(({ buildings }) => buildings.map((b) => [b.outer, ...(b.holes ?? [])])),
    areas.filter((a) => a.kind === "olive").map((a) => a.rings),
    areas.filter((a) => fillRank(a.kind) > over).map((a) => a.rings),
  ].map((polys) =>
    polys.map((rings) => {
      const box = [Infinity, Infinity, -Infinity, -Infinity]
      for (const ring of rings) {
        const [x0, y0, x1, y1] = ringBox(ring)
        box[0] = Math.min(box[0]!, x0)
        box[1] = Math.min(box[1]!, y0)
        box[2] = Math.max(box[2]!, x1)
        box[3] = Math.max(box[3]!, y1)
      }
      return { rings, box }
    }),
  )
  const bank = bankCandidates(water)
  const bankAt = bank.x.map((x, b) => [Math.round(x), Math.round(bank.y[b]!)] as const)
  return ([x0, y0, x1, y1]) => {
    // The masks over the window and a metre round it (a point rounds into it from up to 0.5 m
    // out), on the anchor's 2 m pixels: the pixels one raster of the whole ground has there.
    const c0 = Math.floor((x0 - 1 - ax) / MASK_RES),
      r0 = Math.floor((y0 - 1 - ay) / MASK_RES)
    const block = {
      c0,
      r0,
      cols: Math.ceil((x1 + 1 - ax) / MASK_RES) - c0,
      rows: Math.ceil((y1 + 1 - ay) / MASK_RES) - r0,
    }
    const ex0 = ax + c0 * MASK_RES,
      ey0 = ay + r0 * MASK_RES,
      ex1 = ex0 + block.cols * MASK_RES,
      ey1 = ey0 + block.rows * MASK_RES
    // Even-odd within each polygon (fillPolygon visits a pixel once per polygon), OR across them.
    const masks = kinds.map((polys) => {
      const m = new Uint8Array(block.cols * block.rows)
      for (const { rings, box } of polys)
        if (box[0]! <= ex1 && box[2]! >= ex0 && box[1]! <= ey1 && box[3]! >= ey0)
          fillPolygon(rings, ax, ay, MASK_RES, block, (k) => (m[k] = 1))
      return m
    })
    const at = (kind: number, x: number, y: number) => {
      const c = Math.floor((x - ax) / MASK_RES) - c0,
        r = Math.floor((y - ay) / MASK_RES) - r0
      return (
        c >= 0 &&
        r >= 0 &&
        c < block.cols &&
        r < block.rows &&
        masks[kind]![r * block.cols + c] === 1
      )
    }
    /** Clear of the buildings and every feature, 1 m inside the built terrain. */
    const clear = (x: number, y: number) =>
      x >= minX + 1 &&
      x <= maxX - 1 &&
      y >= minY + 1 &&
      y <= maxY - 1 &&
      !at(BUILT, x, y) &&
      !keepOut.covers(x, y)
    const free = (x: number, y: number) => clear(x, y) && !at(OPEN, x, y)
    const mine = (tx: number, ty: number) => tx >= x0 && tx < x1 && ty >= y0 && ty < y1
    // Rounded to the metre, two jittered points can land on one spot: keep the first (a bit per
    // metre of the window).
    const across = x1 - x0,
      taken = new Uint8Array(Math.ceil((across * (y1 - y0)) / 8))
    const take = (tx: number, ty: number) => {
      const bit = (ty - y0) * across + tx - x0
      if ((taken[bit >> 3]! >> (bit & 7)) & 1) return false
      taken[bit >> 3]! |= 1 << (bit & 7)
      return true
    }
    const trees: Array<number> = [],
      ids: Array<number> = []
    // Rows south to north, each west to east: id order, and the first of two on a spot kept.
    for (let gj = Math.floor((y0 - 1 - ay) / STEP) - 1; ay + gj * STEP < y1; gj++)
      for (let gi = Math.floor((x0 - 1 - ax) / STEP) - 1; ax + gi * STEP < x1; gi++) {
        const x = ax + (gi + hash01(gi, gj, 1)) * STEP,
          y = ay + (gj + hash01(gi, gj, 2)) * STEP
        const tx = Math.round(x),
          ty = Math.round(y)
        if (mine(tx, ty) && at(WOOD, x, y) && free(x, y) && take(tx, ty)) {
          trees.push(tx, ty, dm(0.8 + 0.5 * hash01(gi, gj, 3)))
          ids.push(latticeId(gi, gj))
        }
      }
    // Then the banks, in key order, each where no tree stands and no earlier bank tree took its cell.
    const banks: Array<readonly [number, number, number, number]> = [],
      cells = new Set<number>()
    bankAt.forEach(([tx, ty], b) => {
      const x = bank.x[b]!,
        y = bank.y[b]!
      if (!mine(tx, ty) || at(WOOD, x, y) || !free(x, y)) return
      const id = bankId(Math.floor((tx - ax) / BANK_CELL), Math.floor((ty - ay) / BANK_CELL))
      if (cells.has(id) || !take(tx, ty)) return
      cells.add(id)
      banks.push([id, tx, ty, dm(bank.scale[b]!)])
    })
    for (const [id, tx, ty, scale] of banks.sort((a, b) => a[0] - b[0])) {
      trees.push(tx, ty, scale)
      ids.push(id)
    }
    // Then the olives, in id order, each in a grove no other area draws over, where no tree stands.
    // The anchor is on whole metres and the step odd: jittered round its middle's half metre, an
    // olive would round to one of two spots.
    const half = Math.floor(OLIVE_STEP / 2)
    for (let gj = Math.floor((y0 - 1 - ay) / OLIVE_STEP) - 1; ay + gj * OLIVE_STEP < y1; gj++)
      for (let gi = Math.floor((x0 - 1 - ax) / OLIVE_STEP) - 1; ax + gi * OLIVE_STEP < x1; gi++) {
        const x = ax + gi * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(gi, gj, 21) - 1),
          y = ay + gj * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(gi, gj, 22) - 1)
        const tx = Math.round(x),
          ty = Math.round(y)
        if (mine(tx, ty) && at(GROVE, x, y) && !at(OVER, x, y) && clear(x, y) && take(tx, ty)) {
          trees.push(tx, ty, dm(0.8 + 0.5 * hash01(gi, gj, 23)))
          ids.push(oliveId(gi, gj))
        }
      }
    return { trees: Int32Array.from(trees), ids: Int32Array.from(ids) }
  }
}

/** A tree's scale in whole decimetres: read as `/ 10`, the scale rounded to 0.1 (`r1`), bit for bit. */
const dm = (scale: number) => Math.round(scale * 10)

/**
 * Trees as flat (x, y, scale) triples, x and y whole metres and the scale whole decimetres (`dm`),
 * and each one's id (its look's seed), ascending. In 32-bit integers: Lunigiana's 8.9 million trees
 * took 214 MB as `Float64Array`, twice over while the tiles' scatters were merged.
 */
export interface TreeList {
  readonly trees: Int32Array
  readonly ids: Int32Array
}

/**
 * The trees of `parts` (each in ascending id order, no id in two) merged in id order, into an array
 * `make` gives (their triples as they are): each next tree the least of the parts' next, from a heap
 * of the parts by their next id (a sort of every tree's id, part and place took 118 MB at
 * Lunigiana's 7.4 million).
 */
export const mergeTrees = <A extends Float64Array | Int32Array>(
  parts: ReadonlyArray<{ readonly trees: ArrayLike<number>; readonly ids: ArrayLike<number> }>,
  make: (length: number) => A,
): { readonly trees: A; readonly ids: Int32Array } => {
  const n = parts.reduce((sum, p) => sum + p.ids.length, 0)
  // Each part's next tree, and the parts with trees left, a binary min-heap by their next id.
  const next = new Int32Array(parts.length)
  const heap = parts.flatMap((p, q) => (p.ids.length > 0 ? [q] : []))
  const idOf = (q: number) => parts[q]!.ids[next[q]!]!
  const sift = (k: number) => {
    for (;;) {
      const l = 2 * k + 1,
        r = l + 1
      let m = k
      if (l < heap.length && idOf(heap[l]!) < idOf(heap[m]!)) m = l
      if (r < heap.length && idOf(heap[r]!) < idOf(heap[m]!)) m = r
      if (m === k) return
      ;[heap[k], heap[m]] = [heap[m]!, heap[k]!]
      k = m
    }
  }
  for (let k = (heap.length >> 1) - 1; k >= 0; k--) sift(k)
  const trees = make(3 * n),
    ids = new Int32Array(n)
  for (let o = 0; o < n; o++) {
    const q = heap[0]!,
      from = parts[q]!,
      m = next[q]!
    trees[3 * o] = from.trees[3 * m]!
    trees[3 * o + 1] = from.trees[3 * m + 1]!
    trees[3 * o + 2] = from.trees[3 * m + 2]!
    ids[o] = from.ids[m]!
    next[q]!++
    if (next[q] === from.ids.length) {
      const last = heap.pop()!
      if (heap.length > 0) heap[0] = last
    }
    sift(0)
  }
  return { trees, ids }
}

/**
 * The trees of each tile of `region`, scattered on its own (`treeScatter`) in the order of its tiles;
 * the scatter's indexes and masks are unreachable once this returns.
 */
const tileParts = (
  features: TreeFeatures,
  region: Pick<Region, "anchor" | "bounds" | "tiles">,
): Array<TreeList> => {
  const scatter = treeScatter(features, region)
  return region.tiles.map(({ i, j }) =>
    scatter([TILE * i, TILE * j, TILE * (i + 1), TILE * (j + 1)]),
  )
}

/**
 * The trees of every tile of `region` (`tileParts`), merged in id order (`TreeList`). The scatter's
 * indexes and masks are collected before the merge, which holds the parts beside the merged list.
 */
export const scatterTrees = (
  features: TreeFeatures,
  region: Pick<Region, "anchor" | "bounds" | "tiles">,
): TreeList => {
  const parts = tileParts(features, region)
  collect()
  return mergeTrees(parts, (n) => new Int32Array(n))
}

/**
 * The trees' 16 m broad-phase corner (`walls.lattice.trees`): fixed per region, so a query's
 * trunks keep their order as parts are added; 1 m north-east of the anchor, where each map's lowest
 * tree stood when the corner was taken from the trees.
 */
export const treeCorner = ({ anchor }: Pick<Region, "anchor">): readonly [number, number] => [
  anchor.x + 1,
  anchor.y + 1,
]
