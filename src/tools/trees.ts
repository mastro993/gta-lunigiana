// The deterministic tree scatter (ADR 0004): trees on a jittered lattice where the canopy is TREE_MIN
// or more, then on the treetops the lattice misses, and the olive groves' trees on a 7 m lattice of
// their own where the canopy shows an olive's crown. The canopy is the pinned one (`canopy.ts`)
// where a source measured it, else the flat canopy: FLAT_WOOD where the land cover draws a wood,
// FLAT_GROVE where it draws an olive grove, none elsewhere. The lattices and the 2 m pixels the
// scatter reads (the canopy, the land cover as it draws it, the buildings) start at the region's
// anchor, fixed for good, and a tree's id is its lattice cell's number (a treetop's, its 4 m cell's,
// past every lattice cell's; an olive's, its cell's past every treetop cell's, from OLIVE_TREES), so
// no tree moves, and no tree changes its id or its look, as parts are added. The scatter works a
// window at a time (in the build, each of the region's 2 km tiles), reading the canopy and the land
// cover over the window and MARGIN round it. Every test reads a tree's point rounded to the metre,
// which the map stores: a tree belongs to the window holding that point, so two lattice points that
// round onto one spot meet in one window, which keeps the first. Each tree is then as tall as the
// canopy's highest within TOP_REACH of it (TALLEST_TREE at most), and its crown as wide as the canopy round it, never
// wider than half the way to the next tree: the scatter places the trees out to SIZE_REACH round
// the window, so a tree by the window's edge sees its neighbours past it.
import type { Area } from "../sim/map/index.ts"
import {
  AREA_KINDS,
  CROWN_RADII,
  isWaterArea,
  isWood,
  OLIVE_TREES,
  TALLEST_TREE,
  TILE,
  treeSize,
} from "../sim/map/kinds.ts"
import { fillRank } from "../sim/map/raster.ts"
import { type CanopySource, NO_CANOPY, PIXEL, steps } from "./canopy.ts"
import type { BuildingF, RailF, RoadF, WaterF } from "./features.ts"
import { fillPolygon, hash01, ringBox, type V } from "./geometry.ts"
import type { Rect, Region } from "./region.ts"
import { segIndex } from "./spatial-index.ts"

const TREE_AREA = 50 // m² per tree
/** The lattice's step, m: one cell, and at most one tree, per TREE_AREA. */
const STEP = Math.sqrt(TREE_AREA)
/** The least canopy a tree stands in (3 m): under it the canopy is scrub, vines or crops. */
export const TREE_MIN = steps(3)
/** The least canopy an olive stands in (1.5 m): an olive's crown. */
export const OLIVE_MIN = steps(1.5)
/**
 * The canopy from which the woods have taken an olive grove back (8 m): a wood's trees stand there,
 * not olives. "8 m or more", not "over 8 m": the canopy's half-metre steps hold 8.0–8.49 m alike.
 */
export const TAKEN_BACK = steps(8)
/** The flat canopy of a wood and of an olive grove (12 m, 4 m: design values). */
const FLAT_WOOD = steps(12),
  FLAT_GROVE = steps(4)
/** A treetop is a candidate where no lattice tree stands within NEAR m of it. */
export const NEAR = 4
/** A candidate gets its tree where no higher candidate stands within RIVAL m: a 4 m cell's diagonal, so a cell holds one. */
export const RIVAL = 6
/**
 * How far round its window the scatter reads, m: to a rival candidate (RIVAL), on to that one's
 * lattice trees (NEAR), a pixel for its 3 × 3, and the metre a lattice point moves when rounded.
 */
const MARGIN = RIVAL + NEAR + PIXEL + 1
/** How far from its point a tree's top is looked for, m: the canopy's highest within it is its height. */
const TOP_REACH = 2
/**
 * How far round its window the scatter places trees, m: a tree's crown is at most half the way to
 * its nearest, and never wider than `CROWN_RADII.most`, so no tree farther than twice that counts.
 */
const SIZE_REACH = 2 * CROWN_RADII.most
/** How far apart a crown's radius is sampled along each ray, m: half a pixel, so it is found to a quarter. */
const RAY_STEP = PIXEL / 2
/** The eight ways a crown's radius is measured along: the axes and the diagonals, unit vectors. */
const RAYS = [
  [1, 0],
  [Math.SQRT1_2, Math.SQRT1_2],
  [0, 1],
  [-Math.SQRT1_2, Math.SQRT1_2],
  [-1, 0],
  [-Math.SQRT1_2, -Math.SQRT1_2],
  [0, -1],
  [Math.SQRT1_2, -Math.SQRT1_2],
] as const
/** One treetop's tree per TREETOP_CELL m cell from the anchor (its id): tile seams fall on cell edges. */
const TREETOP_CELL = 4
/** Lattice cells numbered each way from the anchor: 8192, 57.9 km. */
const SPAN = 8192
/** Treetop cells numbered each way from the anchor: 16384, 65.5 km. */
const TREETOP_SPAN = 16384
/** The olive groves' lattice step, m: a tree a cell, as the Lunigiana's groves are planted. */
const OLIVE_STEP = 7
/**
 * How far an olive stands off the whole metre by its cell's middle at most, m, either way: a
 * grove's rows, not a grid. Rounded to the metre, it stands 2, 3 or 4 m into its cell (a quarter,
 * a half and a quarter of them), 5–9 m from the next in its row.
 */
const OLIVE_JITTER = 1
/**
 * The first treetop's tree's id, past every lattice cell's number (2^28; the last is 2^28 + 2^30 -
 * 1). A look's seeds, 3 * id and one more for a mirror (render/trees.ts), pass int32 for treetops'
 * trees and reach 4,026,531,838: hash01 takes them through ToInt32, which keeps any two below 2^32
 * apart.
 */
const TREETOPS = 4 * SPAN * SPAN

/** The features the trees keep off: roads (w/2 + 2 m), buildings (2 m), stream beds, the rail (6 m). */
interface KeptOff {
  readonly roads: ReadonlyArray<Line & Pick<RoadF, "w">>
  readonly buildings: ReadonlyArray<Pick<BuildingF, "outer" | "holes">>
  readonly water: ReadonlyArray<Line & Pick<WaterF, "bed">>
  readonly rail: ReadonlyArray<Line & Pick<RailF, "tunnel">>
}

/** A line, as the build's vertices or as flat x, y pairs. */
interface Line {
  readonly pts: ReadonlyArray<V> | ReadonlyArray<number>
}

/** The land cover the trees read (the woods and groves of the flat canopy, and the water and sand they keep out of), and every feature they keep off. */
export interface TreeFeatures extends KeptOff {
  readonly areas: ReadonlyArray<Pick<Area, "kind" | "rings">>
  /** The roads, water, rail and buildings beyond the play area, which the map leaves out (`clipBeyond`): the trees keep off them there too. */
  readonly beyond?: KeptOff
}

/** `features` with what the trees read of them alone, each line as flat pairs: a tenth of the objects to hand another process. */
export const treeNeeds = ({ areas, beyond, ...kept }: TreeFeatures): TreeFeatures => {
  const flat = ({ pts }: Line): ReadonlyArray<number> =>
    (pts as ReadonlyArray<V | number>).flatMap((v) => (typeof v === "number" ? [v] : [v.x, v.y]))
  const needs = ({ roads, buildings, water, rail }: KeptOff): KeptOff => ({
    roads: roads.map((r) => ({ pts: flat(r), w: r.w })),
    buildings: buildings.map(({ outer, holes }) => ({
      outer,
      ...(holes === undefined ? {} : { holes }),
    })),
    water: water.map((w) => ({ pts: flat(w), bed: w.bed })),
    rail: rail.map((r) => ({ pts: flat(r), ...(r.tunnel === true ? { tunnel: true } : {}) })),
  })
  return {
    ...needs(kept),
    areas: areas.map(({ kind, rings }) => ({ kind, rings })),
    ...(beyond === undefined ? {} : { beyond: needs(beyond) }),
  }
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

/** The id of treetop cell (ci, cj) from the anchor: its number, past every lattice cell's. */
const treetopId = (ci: number, cj: number): number => {
  if (ci < -TREETOP_SPAN || ci >= TREETOP_SPAN || cj < -TREETOP_SPAN || cj >= TREETOP_SPAN)
    throw new Error(`treetop cell (${ci}, ${cj}) is past the ${TREETOP_SPAN} cells the ids number`)
  return TREETOPS + (cj + TREETOP_SPAN) * 2 * TREETOP_SPAN + ci + TREETOP_SPAN
}

/** What the land cover draws at a pixel, as the flat canopy and the olives read it. */
const OTHER = 0,
  WOOD = 1,
  GROVE = 2
/**
 * Each kind's class by its place in the fill (`fillRank` + 1, 0 where no area lies): the woods and
 * the olive groves; any other kind draws neither.
 */
const classOfRank = (() => {
  const of = new Uint8Array(256)
  for (const kind of AREA_KINDS)
    of[fillRank(kind) + 1] = isWood(kind) ? WOOD : kind === "olive" ? GROVE : OTHER
  return of
})()

/**
 * Whether no tree stands in an area of `kind`, whatever the land cover draws over it: the water
 * areas, the sand and the pistes, among them the corridor cut under every lift (`lifts.ts`, the
 * user's decision of 11 December 2026, where the surface model reads a pylon as a crown).
 */
const isBare = (kind: string): boolean => isWaterArea(kind) || kind === "sand" || kind === "piste"

/** Points in buckets of `cell` m over the box from (x0, y0), `cols` × `rows` buckets: each found again by `within`. */
const pointBuckets = (x0: number, y0: number, cols: number, rows: number, cell: number) => {
  const head = new Int32Array(cols * rows).fill(-1),
    next: Array<number> = [],
    xs: Array<number> = [],
    ys: Array<number> = []
  const bucketOf = (x: number, y: number) =>
    Math.floor((y - y0) / cell) * cols + Math.floor((x - x0) / cell)
  return {
    /** Adds (x, y), which must lie in the box; returns its number. */
    add: (x: number, y: number): number => {
      const b = bucketOf(x, y),
        n = xs.length
      xs.push(x)
      ys.push(y)
      next.push(head[b]!)
      head[b] = n
      return n
    },
    /** Whether `test` holds for some point within `r` m of (x, y), within the box less `r`, given its number. */
    some: (x: number, y: number, r: number, test: (n: number) => boolean): boolean => {
      const i0 = Math.floor((x - r - x0) / cell),
        i1 = Math.floor((x + r - x0) / cell),
        j0 = Math.floor((y - r - y0) / cell),
        j1 = Math.floor((y + r - y0) / cell)
      for (let j = j0; j <= j1; j++)
        for (let i = i0; i <= i1; i++)
          for (let n = head[j * cols + i]!; n >= 0; n = next[n]!) {
            const dx = xs[n]! - x,
              dy = ys[n]! - y
            if (dx * dx + dy * dy <= r * r && test(n)) return true
          }
      return false
    },
    /** The distance from point `n`, (x, y), to the nearest other point within `r` m of it (`Infinity`: none), within the box less `r` and a bucket. */
    nearest: (x: number, y: number, r: number, n: number): number => {
      const ci = Math.floor((x - x0) / cell),
        cj = Math.floor((y - y0) / cell)
      let least = Infinity
      // The buckets a ring at a time: ring k's points lie past k - 1 buckets' width from the point.
      for (let k = 0; (k - 1) * cell < Math.min(r, Math.sqrt(least)); k++)
        for (let j = cj - k; j <= cj + k; j++)
          for (let i = ci - k; i <= ci + k; i += Math.abs(j - cj) === k ? 1 : 2 * k)
            for (let m = head[j * cols + i]!; m >= 0; m = next[m]!) {
              const dx = xs[m]! - x,
                dy = ys[m]! - y,
                d2 = dx * dx + dy * dy
              if (m !== n && d2 <= r * r && d2 < least) least = d2
            }
      return Math.sqrt(least)
    },
  }
}

/**
 * The scatter of `features` on `ground`'s lattices over `canopy`. `(window)` gives the trees whose
 * rounded point lies in the window [x0, y0, x1, y1) (whole metres) in id order (`TreeList`): the
 * lattice's, where the canopy is TREE_MIN or more (in an olive grove, TAKEN_BACK or more); the
 * treetops' (`treeScatter`'s second pass); then the olives, in a grove where the canopy is OLIVE_MIN
 * or more and under TAKEN_BACK. Each stands clear of the buildings (2 m), roads (w/2 + 2 m), stream beds and the
 * rail (6 m), off the water areas, the sand and the pistes, 1 m inside the built terrain. A treetop is a
 * pixel of the pinned canopy, TREE_MIN or more, where a tree may stand, that none of its eight
 * neighbours tops (a tie goes to the pixel first in id order, south to north, then west to east); a
 * candidate is a treetop with no lattice tree within NEAR m, and it gets a tree, at its pixel's
 * centre, where no higher candidate lies within RIVAL m (as high: the one first in id order). Each
 * is as tall as the canopy's highest within TOP_REACH of it (TALLEST_TREE at most), and its crown's radius the rays' mean
 * of where the canopy falls under half that height (`crownAt`), at most half the way to its
 * nearest tree, CROWN_RADII.least to most. Any cut of the ground into windows gives the same trees
 * with the same ids and sizes.
 */
export const treeScatter = (
  features: TreeFeatures,
  ground: Pick<Region, "anchor" | "bounds">,
  canopy: CanopySource,
): ((window: Rect) => TreeList) => {
  const { x: ax, y: ay } = ground.anchor,
    { minX, minY, maxX, maxY } = ground.bounds
  if (ax % TREETOP_CELL !== 0 || ay % TREETOP_CELL !== 0)
    throw new Error(`the tree anchor (${ax}, ${ay}) is off the ${TREETOP_CELL} m treetop cells`)
  const keptOff = features.beyond === undefined ? [features] : [features, features.beyond]
  const keepOut = segIndex<null>()
  for (const { roads, buildings, water, rail } of keptOff) {
    for (const r of roads) keepOut.addLine(r.pts, r.w / 2 + 2, null)
    for (const b of buildings) keepOut.addLine([...b.outer, b.outer[0]!, b.outer[1]!], 2, null)
    for (const w of water) keepOut.addLine(w.pts, w.bed, null)
    for (const r of rail) if (r.tunnel !== true) keepOut.addLine(r.pts, 6, null)
  }
  /** Each polygon's rings and box, and its rank in the land cover's fill + 1 (0 for a building or the bare ground). */
  const boxed = (rings: ReadonlyArray<ReadonlyArray<number>>, rank: number) => {
    const box = [Infinity, Infinity, -Infinity, -Infinity]
    for (const ring of rings) {
      const [x0, y0, x1, y1] = ringBox(ring)
      box[0] = Math.min(box[0]!, x0)
      box[1] = Math.min(box[1]!, y0)
      box[2] = Math.max(box[2]!, x1)
      box[3] = Math.max(box[3]!, y1)
    }
    return { rings, box, rank }
  }
  // A meadow, first in the fill, draws over nothing the trees read.
  const areas = features.areas
    .filter((a) => fillRank(a.kind) > 0)
    .map((a) => boxed(a.rings, fillRank(a.kind) + 1))
  // The buildings and the bare ground, each a mask of its own.
  const buildings = keptOff.flatMap((k) =>
      k.buildings.map((b) => boxed([b.outer, ...(b.holes ?? [])], 0)),
    ),
    bareAreas = features.areas.filter((a) => isBare(a.kind)).map((a) => boxed(a.rings, 0))
  return (window) => {
    // The trees are placed out to SIZE_REACH round the window, and the pixels read out to MARGIN
    // round that, on the anchor's 2 m lattice.
    const [x0, y0, x1, y1] = [
      window[0] - SIZE_REACH,
      window[1] - SIZE_REACH,
      window[2] + SIZE_REACH,
      window[3] + SIZE_REACH,
    ]
    const c0 = Math.floor((x0 - MARGIN - ax) / PIXEL),
      r0 = Math.floor((y0 - MARGIN - ay) / PIXEL)
    const block = {
      c0,
      r0,
      cols: Math.ceil((x1 + MARGIN - ax) / PIXEL) - c0,
      rows: Math.ceil((y1 + MARGIN - ay) / PIXEL) - r0,
    }
    const { cols, rows } = block,
      ex0 = ax + c0 * PIXEL,
      ey0 = ay + r0 * PIXEL,
      ex1 = ex0 + cols * PIXEL,
      ey1 = ey0 + rows * PIXEL
    const meets = (box: ReadonlyArray<number>) =>
      box[0]! <= ex1 && box[2]! >= ex0 && box[1]! <= ey1 && box[3]! >= ey0
    // The land cover's class at each pixel: the area drawn last over it (even-odd within each
    // polygon, as fillPolygon visits a pixel once per polygon); the buildings; the bare ground.
    const rank = new Uint8Array(cols * rows),
      built = new Uint8Array(cols * rows),
      bare = new Uint8Array(cols * rows)
    for (const a of areas)
      if (meets(a.box))
        fillPolygon(a.rings, ax, ay, PIXEL, block, (k) => {
          if (a.rank > rank[k]!) rank[k] = a.rank
        })
    for (const b of buildings)
      if (meets(b.box)) fillPolygon(b.rings, ax, ay, PIXEL, block, (k) => (built[k] = 1))
    for (const b of bareAreas)
      if (meets(b.box)) fillPolygon(b.rings, ax, ay, PIXEL, block, (k) => (bare[k] = 1))
    const drawn = rank.map((r) => classOfRank[r]!)
    // The canopy, pinned or flat, and which pixels a source measured.
    const pinned = canopy(block),
      height = pinned.map((h, k) =>
        h === NO_CANOPY ? (drawn[k] === WOOD ? FLAT_WOOD : drawn[k] === GROVE ? FLAT_GROVE : 0) : h,
      )
    const pixel = (x: number, y: number) =>
      (Math.floor((y - ay) / PIXEL) - r0) * cols + Math.floor((x - ax) / PIXEL) - c0
    /** Whether a tree may stand at (x, y), on pixel k: inside the built terrain by 1 m, clear of every feature, off the bare ground. */
    const may = (x: number, y: number, k: number) =>
      x >= minX + 1 &&
      x <= maxX - 1 &&
      y >= minY + 1 &&
      y <= maxY - 1 &&
      built[k] === 0 &&
      bare[k] === 0 &&
      !keepOut.covers(x, y)
    /** Whether pixel k's canopy holds a wood's tree: TREE_MIN or more, and TAKEN_BACK or more in a grove. */
    const woody = (k: number) =>
      height[k]! >= TREE_MIN && (drawn[k] !== GROVE || height[k]! >= TAKEN_BACK)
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
    // Each placed tree's (x, y), and its id.
    const points: Array<number> = [],
      ids: Array<number> = []
    // The lattice's trees out to RIVAL + NEAR round the window, which the candidates there count;
    // those in it go out in rows south to north, each west to east: id order, the first of two on a
    // spot kept.
    const reach = RIVAL + NEAR,
      buckets = () =>
        pointBuckets(
          ex0,
          ey0,
          Math.ceil((ex1 - ex0) / TREETOP_CELL),
          Math.ceil((ey1 - ey0) / TREETOP_CELL),
          TREETOP_CELL,
        )
    const lattice = buckets()
    for (let gj = Math.floor((y0 - reach - 1 - ay) / STEP) - 1; ay + gj * STEP < y1 + reach; gj++)
      for (
        let gi = Math.floor((x0 - reach - 1 - ax) / STEP) - 1;
        ax + gi * STEP < x1 + reach;
        gi++
      ) {
        const tx = Math.round(ax + (gi + hash01(gi, gj, 1)) * STEP),
          ty = Math.round(ay + (gj + hash01(gi, gj, 2)) * STEP)
        if (tx < x0 - reach || tx >= x1 + reach || ty < y0 - reach || ty >= y1 + reach) continue
        const k = pixel(tx, ty)
        if (!woody(k) || !may(tx, ty, k)) continue
        lattice.add(tx, ty)
        if (mine(tx, ty) && take(tx, ty)) {
          points.push(tx, ty)
          ids.push(latticeId(gi, gj))
        }
      }
    // The treetops within RIVAL of the window with no lattice tree within NEAR: the candidates.
    const candidates = buckets(),
      at: Array<number> = []
    const pc0 = Math.floor((x0 - RIVAL - ax) / PIXEL) - c0,
      pc1 = Math.ceil((x1 + RIVAL - ax) / PIXEL) - c0,
      pr0 = Math.floor((y0 - RIVAL - ay) / PIXEL) - r0,
      pr1 = Math.ceil((y1 + RIVAL - ay) / PIXEL) - r0
    for (let r = pr0; r < pr1; r++)
      for (let c = pc0; c < pc1; c++) {
        const k = r * cols + c,
          h = pinned[k]!
        if (h === NO_CANOPY || !woody(k)) continue
        let top = true
        for (let dr = -1; dr <= 1 && top; dr++)
          for (let dc = -1; dc <= 1; dc++) {
            const n = k + dr * cols + dc
            if (n !== k && (height[n]! > h || (height[n] === h && n < k))) {
              top = false
              break
            }
          }
        if (!top) continue
        const px = ex0 + c * PIXEL + PIXEL / 2,
          py = ey0 + r * PIXEL + PIXEL / 2
        if (!may(px, py, k) || lattice.some(px, py, NEAR, () => true)) continue
        candidates.add(px, py)
        at.push(k)
      }
    // Each candidate in the window whose rivals within RIVAL are all lower, or as high and later.
    const tops: Array<readonly [number, number, number]> = []
    at.forEach((k, n) => {
      const c = k % cols,
        r = (k - c) / cols,
        px = ex0 + c * PIXEL + PIXEL / 2,
        py = ey0 + r * PIXEL + PIXEL / 2
      if (!mine(px, py)) return
      const h = pinned[k]!
      const beaten = candidates.some(px, py, RIVAL, (m) => {
        const q = at[m]!
        return m !== n && (pinned[q]! > h || (pinned[q] === h && q < k))
      })
      if (beaten || !take(px, py)) return
      const ci = Math.floor((px - ax) / TREETOP_CELL),
        cj = Math.floor((py - ay) / TREETOP_CELL)
      tops.push([treetopId(ci, cj), px, py])
    })
    for (const [id, px, py] of tops.sort((a, b) => a[0] - b[0])) {
      points.push(px, py)
      ids.push(id)
    }
    // Then the olives, in id order, each in a grove the land cover draws, where no tree stands. The
    // anchor is on whole metres and the step odd: jittered round its middle's half metre, an olive
    // would round to one of two spots.
    const half = Math.floor(OLIVE_STEP / 2)
    for (let gj = Math.floor((y0 - 1 - ay) / OLIVE_STEP) - 1; ay + gj * OLIVE_STEP < y1; gj++)
      for (let gi = Math.floor((x0 - 1 - ax) / OLIVE_STEP) - 1; ax + gi * OLIVE_STEP < x1; gi++) {
        const tx = Math.round(
            ax + gi * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(gi, gj, 21) - 1),
          ),
          ty = Math.round(ay + gj * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(gi, gj, 22) - 1))
        if (!mine(tx, ty)) continue
        const k = pixel(tx, ty)
        if (
          drawn[k] === GROVE &&
          height[k]! >= OLIVE_MIN &&
          height[k]! < TAKEN_BACK &&
          may(tx, ty, k) &&
          take(tx, ty)
        ) {
          points.push(tx, ty)
          ids.push(oliveId(gi, gj))
        }
      }
    // Each tree of the window sized by the canopy round it and the trees round it.
    const placed = buckets()
    for (let n = 0; n < ids.length; n++) placed.add(points[2 * n]!, points[2 * n + 1]!)
    /** The canopy's highest within TOP_REACH of (x, y), in its half-metre steps: the pixels whose centres lie within it. */
    const highest = (x: number, y: number) => {
      let top = 0
      for (let r = Math.floor((y - TOP_REACH - ey0) / PIXEL); ey0 + r * PIXEL <= y + TOP_REACH; r++)
        for (
          let c = Math.floor((x - TOP_REACH - ex0) / PIXEL);
          ex0 + c * PIXEL <= x + TOP_REACH;
          c++
        ) {
          const dx = ex0 + c * PIXEL + PIXEL / 2 - x,
            dy = ey0 + r * PIXEL + PIXEL / 2 - y
          if (dx * dx + dy * dy <= TOP_REACH * TOP_REACH) top = Math.max(top, height[r * cols + c]!)
        }
      return top
    }
    /**
     * The pixels each ray crosses from a tree, and the crown's radius where the canopy ends in each: for
     * a tree on each of a pixel's four square metres (trees stand on whole metres), west to east, then
     * south to north, each ray's pixels as their places from the tree's own.
     */
    const rays = [0, 1, 2, 3].map((metre) => {
      const x = ex0 + (metre & 1),
        y = ey0 + (metre >> 1)
      return RAYS.map(([ux, uy]) => {
        const met: Array<{ readonly at: number; readonly edge: number }> = []
        for (let d = RAY_STEP; d <= CROWN_RADII.most; d += RAY_STEP) {
          const at = pixel(x + d * ux, y + d * uy)
          if (at !== met.at(-1)?.at) met.push({ at, edge: d - RAY_STEP / 2 })
        }
        return met
      })
    })
    /**
     * The crown's radius of the tree `n` at (x, y), `top` steps tall, m: along each ray, RAY_STEP
     * apart, half a step short of the first canopy under half its height (all the way out, none),
     * the rays' mean; at most half the way to its nearest tree; CROWN_RADII.least to most.
     */
    const crownAt = (x: number, y: number, top: number, n: number) => {
      const own = pixel(x, y)
      let sum = 0
      for (const met of rays[((y - ey0) % PIXEL) * 2 + ((x - ex0) % PIXEL)]!) {
        let edge: number = CROWN_RADII.most
        for (const { at, edge: before } of met)
          if (2 * height[own + at]! < top) {
            edge = before
            break
          }
        sum += edge
      }
      // No tree past twice the rays' mean could narrow it: the nearest is looked for no farther.
      const mean = sum / RAYS.length,
        crown = Math.min(mean, placed.nearest(x, y, 2 * mean, n) / 2)
      return Math.min(CROWN_RADII.most, Math.max(CROWN_RADII.least, crown))
    }
    const out: Array<number> = [],
      kept: Array<number> = []
    ids.forEach((id, n) => {
      const x = points[2 * n]!,
        y = points[2 * n + 1]!
      if (x < window[0] || x >= window[2] || y < window[1] || y >= window[3]) return
      const top = Math.min(highest(x, y), steps(TALLEST_TREE))
      out.push(x, y, treeSize({ height: top / 2, crown: crownAt(x, y, top, n) }))
      kept.push(id)
    })
    return { trees: Int32Array.from(out), ids: Int32Array.from(kept) }
  }
}

/**
 * Trees as flat (x, y, size) triples, x and y whole metres and the size as `treeSize`
 * (src/sim/map/kinds.ts) packs its height and crown, and each one's id (its look's seed),
 * ascending. In 32-bit integers: Lunigiana's 8.9 million trees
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
 * The trees of every tile of `region`, each scattered on its own (`treeScatter`) over `canopy`: a
 * part for each tile, in the region's order, each in id order. The build keeps them apart: merged
 * in id order (`mergeTrees`) they were held twice over at the merge, 0.2 GB on Lunigiana's 13
 * million, which macOS's allocator kept resident once the parts were freed, and the cut sends each
 * tile its part's trees as they are.
 */
export const scatterTrees = (
  features: TreeFeatures,
  region: Pick<Region, "anchor" | "bounds" | "tiles">,
  canopy: CanopySource,
): ReadonlyArray<TreeList> => {
  const scatter = treeScatter(features, region, canopy)
  return region.tiles.map(({ i, j }) =>
    scatter([TILE * i, TILE * j, TILE * (i + 1), TILE * (j + 1)]),
  )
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
