// Water areas for the map build: a lake's level, the waterways a river polygon follows, and the
// carving under both, node by node. A node belongs to a water area when one of its four cells does
// (the cell's centre in the polygon, the cells the land cover paints), so the water drawn over the
// area's cells always lies on carved ground.
import { insideSpans } from "../sim/collide.ts"
import type { Area } from "../sim/map/index.ts"
import { IN_POLYGON, isWaterArea, TILE, tileKey } from "../sim/map/kinds.ts"
import type { Dem } from "./dtm.ts"
import type { WaterF } from "./features.ts"
import { fillPolygon, inRings, r1, ringBox, segDist2 } from "./geometry.ts"
import type { Profile } from "./profile-fit.ts"
import { REGION, type Region } from "./region.ts"
import { anchorNode, gridLattice, type Grid } from "./terrain.ts"
import { carveAll } from "./water.ts"

/** A lake's bed deepens by this much a metre from its shore (m/m) … */
const SHELF = 0.1
/** … down to this far under its level, m. */
const DEEPEST = 3
/**
 * Ground inside a water area higher than this over its water's top (a lake's level, the ground a
 * river's surface was sampled on) is a bank the polygon reaches up, m, left as it is: a quarry face
 * a pond's outline climbs, an island.
 */
const BANK = 1
/** A river's gravel bar (`pebble` inside its polygon) stands this far above its water's surface, m. */
const BAR = 0.3
/**
 * A river polygon's bed lies this far under its river's floor, m: half the step the grid is rounded
 * to, so no node of it rounds above the floor the game's water stands on (`Water.floor`).
 */
const HALF_STEP = 0.05
/** The buckets of the waterways' segments a river node's nearest point is looked up in, m. */
const BUCKET = 32

/** A water area as the tile pass carves it. */
export interface CarvedArea {
  readonly rings: ReadonlyArray<ReadonlyArray<number>>
  /** The box of its outer ring: minX, minY, maxX, maxY. */
  readonly box: readonly [number, number, number, number]
  /** Still water's level, m; a river polygon takes its waterways' surface instead. */
  readonly level?: number
  /** A river polygon's waterways, indices in the water. */
  readonly waters?: ReadonlyArray<number>
  /**
   * Per waterway (as `waters`), the parts of its profile's 2 m segments inside the polygon
   * (`insideSpans`): the segment from sample k, from share t0 to t1 along it. The water there is
   * read on those alone (`nearestOn`).
   */
  readonly within?: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>>
  /** The gravel bars inside a river polygon: the `pebble` areas whose box meets its own. */
  readonly bars: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>
  /** The sea's floor at a node, m a.s.l. (`seaFloor`): the sea is carved to it node by node. */
  readonly floor?: (x: number, y: number) => number
}

/**
 * Whether `rings` hold a cell of the grid's lattice in one of `tiles` (its centre inside, filled from
 * the anchor as the land cover is): a water area holding none holds no water the game draws or
 * carves. A notch's cells, in no listed tile, have no ground: a lake 1.2 m of whose 77 lay south of
 * the notch beyond Bagnone's tiles, at (−15373, 14074), took a level from the DTM's edge drawn on
 * over it and stood over the listed nodes it reached (issue #22).
 */
export const holdsCell = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  tiles: Region["tiles"] = REGION.tiles,
): boolean => {
  const g = gridLattice(),
    [x0, y0, x1, y1] = ringBox(rings[0]!)
  const c0 = Math.floor((x0 - g.ax) / g.cell) - 1,
    r0 = Math.floor((y0 - g.ay) / g.cell) - 1,
    cols = Math.ceil((x1 - x0) / g.cell) + 3
  const listed = new Set(tiles.map(({ i, j }) => tileKey(i, j)))
  let held = false
  fillPolygon(
    rings,
    g.ax,
    g.ay,
    g.cell,
    { c0, r0, cols, rows: Math.ceil((y1 - y0) / g.cell) + 3 },
    (k) => {
      const x = g.ax + (c0 + (k % cols) + 0.5) * g.cell,
        y = g.ay + (r0 + Math.floor(k / cols) + 0.5) * g.cell
      if (listed.has(tileKey(Math.floor(x / TILE), Math.floor(y / TILE)))) held = true
    },
  )
  return held
}

/** Squared distance from (x, y) to the nearest edge of `rings`. */
const shore2 = (rings: ReadonlyArray<ReadonlyArray<number>>, x: number, y: number) => {
  let best = Number.MAX_VALUE
  for (const ring of rings)
    for (let k = 0, n = ring.length; k < n; k += 2) {
      const { d2 } = segDist2(x, y, ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!)
      best = Math.min(best, d2)
    }
  return best
}

/**
 * The box of flat points [x0, y0, x1, y1, ...], a metre wider each way. A point outside such a box
 * of rings is in none of them, to the bit: so far out, no edge crosses its row in `inRings`, or each
 * one that does crosses it to its east, an even count.
 */
const nearBox = (points: ReadonlyArray<number>): readonly [number, number, number, number] => {
  const [x0, y0, x1, y1] = ringBox(points)
  return [x0 - 1, y0 - 1, x1 + 1, y1 + 1]
}

/** Whether two boxes (minX, minY, maxX, maxY) meet. */
const meet = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) =>
  a[0]! <= b[2]! && b[0]! <= a[2]! && a[1]! <= b[3]! && b[1]! <= a[3]!

/** The areas whose box meets `g`'s window and the ring of cells round it: those a node of it may belong to. */
const inWindow = <A extends { readonly box: CarvedArea["box"] }>(
  g: Grid,
  areas: ReadonlyArray<A>,
): Array<A> => {
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  const reach = [
    g.x0 + (span.i0 - 1) * g.cell,
    g.y0 + (span.j0 - 1) * g.cell,
    g.x0 + (span.i0 + span.cols) * g.cell,
    g.y0 + (span.j0 + span.rows) * g.cell,
  ]
  return areas.filter((a) => meet(a.box, reach))
}

/**
 * Cells over `g`'s window and the ring of cells round it: `filled` (`span.cols + 1` by
 * `span.rows + 1`, from the cell south-west of the window's first node) holds 1 for each cell
 * `fillCells` filled, and rows r0…r1, columns c0…c1 bound those cells (none while r0 > r1).
 */
interface Cells {
  readonly filled: Uint8Array
  r0: number
  r1: number
  c0: number
  c1: number
}

/**
 * The cells of `rings` over `g`'s window and the ring of cells round it, filled from the anchor as
 * the land cover is (so a cell comes out the same in every window that holds it), into `cells`.
 */
const fillCells = (g: Grid, rings: ReadonlyArray<ReadonlyArray<number>>, cells: Cells) => {
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  const [ai, aj] = anchorNode(g)
  fillPolygon(
    rings,
    g.ax,
    g.ay,
    g.cell,
    { c0: span.i0 - 1 - ai, r0: span.j0 - 1 - aj, cols: span.cols + 1, rows: span.rows + 1 },
    (k) => {
      const r = Math.floor(k / (span.cols + 1)),
        c = k - r * (span.cols + 1)
      cells.filled[k] = 1
      cells.r0 = Math.min(cells.r0, r)
      cells.r1 = Math.max(cells.r1, r)
      cells.c0 = Math.min(cells.c0, c)
      cells.c1 = Math.max(cells.c1, c)
    },
  )
}

/** Fresh cells for `g`'s window and the ring round it, none filled (`fillCells`). */
const cellMask = (g: Grid): Cells => {
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  return {
    filled: new Uint8Array((span.cols + 1) * (span.rows + 1)),
    r0: Infinity,
    r1: -1,
    c0: Infinity,
    c1: -1,
  }
}

/**
 * Calls `set` with the index in `g.z` of each node `g` holds that a cell of `cells` touches, and
 * whether a cell outside `whole` touches it too (the node is on the water's edge; `whole` is all the
 * water there, so the seam between two polygons of one river is no edge).
 */
const eachNode = (
  g: Grid,
  cells: Cells,
  set: (k: number, edge: boolean) => void,
  whole: Cells = cells,
): void => {
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  const cols = span.cols + 1,
    { filled } = cells,
    all = whole.filled
  // Node (c, r) touches cells c and c + 1 of rows r and r + 1: past the filled cells' box, none.
  for (let r = Math.max(0, cells.r0 - 1); r <= Math.min(span.rows - 1, cells.r1); r++)
    for (let c = Math.max(0, cells.c0 - 1); c <= Math.min(span.cols - 1, cells.c1); c++) {
      const k = r * cols + c
      if (filled[k]! + filled[k + 1]! + filled[k + cols]! + filled[k + cols + 1]! > 0)
        set(r * span.cols + c, all[k]! + all[k + 1]! + all[k + cols]! + all[k + cols + 1]! < 4)
    }
}

/**
 * Calls `set` with the index in `g.z` of each node of `g`'s window inside `rings` (even-odd), filled
 * from the anchor as the cells are, on a lattice of cells centred on the nodes: a node comes out the
 * same in every window that holds it.
 */
const nodesIn = (
  g: Grid,
  rings: ReadonlyArray<ReadonlyArray<number>>,
  set: (k: number) => void,
): void => {
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  const [ai, aj] = anchorNode(g)
  fillPolygon(
    rings,
    g.ax - g.cell / 2,
    g.ay - g.cell / 2,
    g.cell,
    { c0: span.i0 - ai, r0: span.j0 - aj, cols: span.cols, rows: span.rows },
    set,
  )
}

/** Calls `set` with each node of `g` a cell of `rings` touches, and whether it is on their edge (`eachNode`). */
const nodesOf = (
  g: Grid,
  rings: ReadonlyArray<ReadonlyArray<number>>,
  set: (k: number, edge: boolean) => void,
): void => {
  const cells = cellMask(g)
  fillCells(g, rings, cells)
  eachNode(g, cells, set)
}

/** The median of `values` (the lower of the middle two), sorted in place. */
const median = (values: Array<number>) => {
  values.sort((a, b) => a - b)
  return values[(values.length - 1) >> 1]!
}

/**
 * A still water's level, m: the median of the uncarved grid's nodes inside its rings (LiDAR flies
 * over a lake's surface, and reads it flat), or of the DTM at its vertices when no node falls inside,
 * but no higher than the lowest node of its edge, where it would spill: an outline the 4 m grid reads
 * up a slope, a cascade or a quarry face would otherwise hold its water over the ground beside it.
 * A lake no node of whose cells lies inside its edge holds no water of its own, and the streams
 * through it carry theirs: its spill is read on the ground as their channels (`water`, on the
 * profiles `wp`) cut it, carved twice as the tile pass carves them, so it never stands over them.
 * Two pools on the Torrente Arcinasso by the Fosso di Paretola's mouth (OSM 1473224065 and
 * 1473224067) kept the LiDAR's 258.0 and 265.2 m once Aulla's part carved the stream through them,
 * over every node of theirs; carved once, the Cascata del Corso's pool (−14157, 1256) stood at
 * 244.5 m over its edge's 243.9, on the bank of the stream falling past it.
 * OSM's `ele` (`ele`, m) raises that level to itself where it stands over it, but only as high as
 * the terrain's highest node inside the lake: one over every node of the lake is no water level the
 * terrain can hold, a rim built round the water to it. Lago Peloso's 1,244 m stood 3.8 m over the
 * 1,240.2 m the LiDAR reads flat over it, and Lago Grande's 1,550 m 27 m over its 1,522.3 m, each
 * with its shore raised to the `ele` round a pond at the LiDAR's level (the Zeri part, issue #26);
 * Lago Pradaccio's 1,362 m and Lago Martini's 1,714 m lie among the heights inside theirs.
 */
const levelOf = (
  rings: ReadonlyArray<ReadonlyArray<number>>,
  dem: Dem,
  water: ReadonlyArray<WaterF>,
  wp: ReadonlyArray<Profile>,
  ele?: number,
) => {
  const lattice = gridLattice(),
    [x0, y0, x1, y1] = ringBox(rings[0]!)
  // The nodes round the rings' box, and a node more: every node a cell of the rings touches.
  const i0 = Math.max(0, Math.floor((x0 - lattice.x0) / lattice.cell) - 1),
    i1 = Math.min(lattice.cols - 1, Math.ceil((x1 - lattice.x0) / lattice.cell) + 1),
    j0 = Math.max(0, Math.floor((y0 - lattice.y0) / lattice.cell) - 1),
    j1 = Math.min(lattice.rows - 1, Math.ceil((y1 - lattice.y0) / lattice.cell) + 1)
  const win = dem.grid({ i0, j0, cols: i1 - i0 + 1, rows: j1 - j0 + 1 })
  const inside: Array<number> = [],
    edges: Array<number> = []
  let held = false
  nodesOf(win, rings, (k, edge) => {
    const x = lattice.x0 + (i0 + (k % (i1 - i0 + 1))) * lattice.cell,
      y = lattice.y0 + (j0 + Math.floor(k / (i1 - i0 + 1))) * lattice.cell
    if (inRings(rings, x, y)) inside.push(win.z[k]!)
    if (edge) edges.push(k)
    else held = true
  })
  // As the tile pass carves them: before the claims and again after them (build-grid.ts), each time
  // lowering a bank's node toward the gravel of every segment in reach (`carve`). Both times on the
  // water as first settled and with no road core kept: the decks' caps and the claims come later.
  if (!held) for (let pass = 0; pass < 2; pass++) carveAll(win, water, wp)
  const spill = Math.min(...edges.map((k) => win.z[k]!))
  if (inside.length === 0) {
    const outer = rings[0]!
    for (let k = 0; k < outer.length; k += 2) inside.push(dem.at(outer[k]!, outer[k + 1]!))
  }
  const high = inside.reduce((a, b) => Math.max(a, b), -Infinity),
    terrain = r1(Math.min(median(inside), spill))
  return ele !== undefined && ele <= high ? Math.max(ele, terrain) : terrain
}

/**
 * The water areas of `areas` with what the game reads of them (a lake's `level`, a river
 * polygon's `waters`: the pieces of `water` with a sample of `wp` inside it, or its `level` when it
 * has none, the map having cut its river away), in their order, and each as the tile pass carves it,
 * the sea on `seaFloor` (throws on a sea with none).
 */
export const waterAreas = (
  areas: ReadonlyArray<Area>,
  water: ReadonlyArray<WaterF>,
  wp: ReadonlyArray<Profile>,
  dem: Dem,
  seaFloor?: (x: number, y: number) => number,
): { readonly areas: Array<Area>; readonly carved: Array<CarvedArea> } => {
  const pebbles = areas
    .filter((a) => a.kind === "pebble")
    .map((a) => ({ rings: a.rings, box: ringBox(a.rings[0]!) }))
  const carved: Array<CarvedArea> = []
  const lines = wp.map((p) => nearBox(p.x.flatMap((x, k) => [x, p.y[k]!])))
  const out = areas.map((a): Area => {
    if (!isWaterArea(a.kind)) return a
    const box = ringBox(a.rings[0]!),
      near = { rings: a.rings, box: nearBox(a.rings.flat()) }
    const waters =
      a.kind === "river"
        ? water.flatMap((_, i) => {
            const p = wp[i]!
            if (meet(lines[i]!, near.box))
              for (let k = 0; k < p.x.length; k++) if (holds(near, p.x[k]!, p.y[k]!)) return [i]
            return []
          })
        : []
    if (waters.length > 0) {
      const bars = pebbles.filter((b) => meet(b.box, box)).map((b) => b.rings)
      const spans = insideSpans(a.rings, IN_POLYGON)
      const within = waters.map((i) => {
        const p = wp[i]!,
          out: Array<readonly [number, number, number]> = []
        for (let k = 0; k + 1 < p.x.length; k++)
          for (const [t0, t1] of spans(p.x[k]!, p.y[k]!, p.x[k + 1]!, p.y[k + 1]!))
            out.push([k, t0, t1])
        return out
      })
      carved.push({ rings: a.rings, box, waters, within, bars })
      return { ...a, waters }
    }
    // OSM's `ele` raises a lake over the terrain's level, never lowers it under it: Lago Frasconi's
    // 1,602 m stood 4.1 m under the flat 1,606 the LiDAR reads over it (issue #22), and the water
    // never showed over the ground the game draws. Nor over every node of the lake (`levelOf`).
    const level = a.kind === "sea" ? a.level! : levelOf(a.rings, dem, water, wp, a.level)
    if (a.kind === "sea" && seaFloor === undefined) throw new Error("a sea area with no floor")
    carved.push({
      rings: a.rings,
      box,
      level,
      bars: [],
      ...(a.kind === "sea" ? { floor: seaFloor } : {}),
    })
    return { ...a, level }
  })
  return { areas: out, carved }
}

/** The nearest point on a river polygon's waterways: its surface there (m) and that water's depth. */
type Nearest = (x: number, y: number) => { readonly surface: number; readonly depth: number }

/** Each river polygon's lookup on each set of profiles it was asked on: every window it meets asks for it again. */
const lookups = new WeakMap<CarvedArea, WeakMap<ReadonlyArray<Profile>, Nearest>>()

/**
 * Nearest-point lookups on the profiles `wp` of each carved river polygon's waterways, on their
 * segments inside it (`within`; all of them where none is): a waterway's course outside the polygon
 * holds none of its water. Read on the whole course, a ditch along the Magra's polygon on the plain
 * (1070845492) held it at 8.6 m over ground at 6.0 at (−15744, −4608), 7.3 m over the Magra's 1.3,
 * from its stretch 259 m off on the terrace beside it.
 */
const nearestOn = (
  areas: ReadonlyArray<CarvedArea>,
  water: ReadonlyArray<WaterF>,
  wp: ReadonlyArray<Profile>,
): Map<CarvedArea, Nearest> => {
  const out = new Map<CarvedArea, Nearest>()
  for (const area of areas) {
    if (area.waters === undefined) continue
    const made = lookups.get(area)?.get(wp)
    if (made !== undefined) {
      out.set(area, made)
      continue
    }
    // Each part of a sample segment of the area's waterways inside it (all of them where none is):
    // its water, its sample and its ends' shares along it, bucketed; a lookup searches rings of
    // buckets out from its own until the next ring lies farther than the best found.
    const segs: Array<readonly [number, number, number, number]> = [],
      buckets = new Map<number, Array<number>>()
    const key = (i: number, j: number) => (i + 32768) * 65536 + (j + 32768)
    /** Sample segment k of `p` from share `t0` to `t1`: its ends. */
    const ends = (p: Profile, k: number, t0: number, t1: number) => {
      const dx = p.x[k + 1]! - p.x[k]!,
        dy = p.y[k + 1]! - p.y[k]!
      return [p.x[k]! + dx * t0, p.y[k]! + dy * t0, p.x[k]! + dx * t1, p.y[k]! + dy * t1] as const
    }
    const any = area.within?.some((parts) => parts.length > 0) ?? false
    for (const [n0, w] of area.waters.entries()) {
      const p = wp[w]!
      const parts = any
        ? area.within![n0]!
        : Array.from({ length: Math.max(0, p.x.length - 1) }, (_, k) => [k, 0, 1] as const)
      for (const [k, t0, t1] of parts) {
        const n = segs.length,
          [ax, ay, bx, by] = ends(p, k, t0, t1)
        segs.push([w, k, t0, t1])
        for (
          let i = Math.floor(Math.min(ax, bx) / BUCKET);
          i <= Math.floor(Math.max(ax, bx) / BUCKET);
          i++
        )
          for (
            let j = Math.floor(Math.min(ay, by) / BUCKET);
            j <= Math.floor(Math.max(ay, by) / BUCKET);
            j++
          ) {
            const list = buckets.get(key(i, j))
            if (list === undefined) buckets.set(key(i, j), [n])
            else list.push(n)
          }
      }
    }
    const nearest: Nearest = (x, y) => {
      const bi = Math.floor(x / BUCKET),
        bj = Math.floor(y / BUCKET)
      let best = Number.MAX_VALUE,
        hit = -1,
        at = 0
      for (let ring = 0; ring < 4096; ring++) {
        for (let i = bi - ring; i <= bi + ring; i++) {
          // The ring's own buckets: its first and last columns whole, the top and bottom of the rest.
          const side = i === bi - ring || i === bi + ring
          for (let j = bj - ring; j <= bj + ring; j += side || ring === 0 ? 1 : 2 * ring)
            for (const n of buckets.get(key(i, j)) ?? []) {
              const [w, k, t0, t1] = segs[n]!,
                [ax, ay, bx, by] = ends(wp[w]!, k, t0, t1)
              const { d2, t } = segDist2(x, y, ax, ay, bx, by)
              // The nearest, the first in the waters' order and along them on a tie: one answer
              // whatever order the buckets are searched in.
              if (d2 < best || (d2 === best && n < hit))
                [best, hit, at] = [d2, n, t0 + (t1 - t0) * t]
            }
        }
        // What the rings past this one hold lies at least `ring` buckets away.
        const searched = ring * BUCKET
        if (hit >= 0 && searched * searched >= best) break
      }
      const [w, k] = segs[hit]!,
        p = wp[w]!
      return { surface: p.z[k]! + (p.z[k + 1]! - p.z[k]!) * at, depth: water[w]!.depth }
    }
    out.set(area, nearest)
    lookups.set(area, (lookups.get(area) ?? new WeakMap()).set(wp, nearest))
  }
  return out
}

/**
 * Carves the water areas into the window `g`: the sea's nodes (those inside it) to its floor in the
 * pass without `raiseBars`, node by node, its shore left as the terrain has it; a lake's nodes to
 * its level less SHELF a metre from its shore (DEEPEST at most), and its edge raised to the level
 * (by a rounding at most: the level is no higher than its spill), so the shore holds the water
 * drawn over its cells; a river polygon's inner nodes to its waterways' floor at the nearest point
 * (depth/2 under their surface, where the river line itself is carved, and HALF_STEP more), its
 * edge left, so its bank starts on its outline, but raised to that floor (and HALF_STEP over it)
 * where it lies lower in the pass without `raiseBars`, and with `raiseBars` its bars raised to BAR
 * over that surface (the pass under the water kept below the decks: a bar never stands over a
 * capped surface). Ground BANK over a lake's or a river's top is left. Run this before the lines
 * are carved, which then cut their channels through the sea's floor, a lake's edge and a river's
 * bars.
 */
export const carveAreas = (
  g: Grid,
  areas: ReadonlyArray<CarvedArea>,
  water: ReadonlyArray<WaterF>,
  wp: ReadonlyArray<Profile>,
  raiseBars: boolean,
): void => {
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  // All the water the window holds: a node is on the edge only where it meets dry ground.
  const here = inWindow(g, areas),
    whole = cellMask(g),
    near = nearestOn(here, water, wp)
  const node = (k: number): readonly [number, number] => [
    g.x0 + (span.i0 + (k % span.cols)) * g.cell,
    g.y0 + (span.j0 + Math.floor(k / span.cols)) * g.cell,
  ]
  for (const area of here) fillCells(g, area.rings, whole)
  for (const area of here) {
    const { floor } = area
    if (floor !== undefined) {
      if (!raiseBars)
        nodesIn(g, area.rings, (k) => {
          const [x, y] = node(k)
          g.z[k] = floor(x, y)
        })
      continue
    }
    const nearest = near.get(area)
    const bar = new Uint8Array(nearest === undefined ? 0 : g.z.length)
    if (nearest !== undefined) for (const rings of area.bars) nodesOf(g, rings, (k) => (bar[k] = 1))
    const own = cellMask(g)
    fillCells(g, area.rings, own)
    eachNode(
      g,
      own,
      (k, edge) => {
        const [x, y] = node(k),
          z = g.z[k]!
        if (nearest === undefined) {
          const level = area.level!
          if (edge) g.z[k] = Math.max(z, level)
          else if (z <= level + BANK) {
            const d = inRings(area.rings, x, y) ? Math.sqrt(shore2(area.rings, x, y)) : 0
            g.z[k] = Math.min(z, level - Math.min(DEEPEST, SHELF * d))
          }
          return
        }
        const { surface, depth } = nearest(x, y)
        if (edge && bar[k] === 0) {
          // Raised to the floor where it lies under it, before the claims (a road keeps its own):
          // OSM maps the Tassonaro 6 m off the LiDAR's channel above its mouth, and the water drawn
          // to the outline stood 0.7 m over the channel's gravel there.
          if (!raiseBars) g.z[k] = Math.max(z, surface - depth / 2 + HALF_STEP)
          return
        }
        if (bar[k] === 1) {
          if (raiseBars) g.z[k] = Math.max(z, surface + BAR)
        } else if (z <= surface + depth / 2 + BANK)
          g.z[k] = Math.min(z, surface - depth / 2 - HALF_STEP)
      },
      whole,
    )
  }
}

/**
 * The nodes of the window `g` (by index in `g.z`) on a lake's edge, which `carveAreas` raises to its
 * level so the shore holds the water drawn over its cells, with that level (the highest of two).
 */
export const lakeEdges = (
  g: Grid,
  areas: ReadonlyArray<CarvedArea>,
): Array<readonly [number, number]> => {
  const here = inWindow(g, areas),
    whole = cellMask(g),
    out = new Map<number, number>()
  for (const area of here) fillCells(g, area.rings, whole)
  for (const { rings, level, floor } of here) {
    if (level === undefined || floor !== undefined) continue
    const own = cellMask(g)
    fillCells(g, rings, own)
    eachNode(
      g,
      own,
      (k, edge) => {
        if (edge) out.set(k, Math.max(out.get(k) ?? -Infinity, level))
      },
      whole,
    )
  }
  return [...out]
}

/** Whether each node of the window `g` (by its index in `g.z`) is the sea's: one `carveAreas` carves to its floor. */
export const seaNodes = (g: Grid, areas: ReadonlyArray<CarvedArea>): Uint8Array => {
  const out = new Uint8Array(g.z.length)
  for (const { rings, floor } of inWindow(g, areas))
    if (floor !== undefined) nodesIn(g, rings, (k) => (out[k] = 1))
  return out
}

/**
 * Raises each node of the window `g` a cell of an area of `raised` touches to at least its `top`,
 * m a.s.l. (a pier's area, a breakwater: shore.ts), after the sea is carved under it; the nodes it
 * raised, by their index in `g.z` (1), which no river line carves after (`carveAll`'s `keep`).
 */
export const raiseAreas = (
  g: Grid,
  raised: ReadonlyArray<Ringed & { readonly top: number }>,
): Uint8Array => {
  const out = new Uint8Array(g.z.length)
  for (const { rings, top } of inWindow(g, raised))
    nodesOf(g, rings, (k) => {
      g.z[k] = Math.max(g.z[k]!, top)
      out[k] = 1
    })
  return out
}

/** A beach's ground stands at most this high, m a.s.l. (issue #21: beach cells at 0–3 m), within BEACH_REACH of the shore. */
const BEACH_TOP = 3
/**
 * How far from the shore a sand area's ground is held to BEACH_TOP, m: the beaches of Marina di
 * Carrara run 150 m back from the waterline over the dunes and the bathing establishments' terraces
 * the 10 m DTM reads up to 3.6 m, and a sand area further in (a river's bar, a dune in the hills)
 * keeps its ground.
 */
const BEACH_REACH = 200
/**
 * How far over BEACH_TOP a dune's crest may stand to be trimmed, m: ground higher still under a sand
 * area is a slope the polygon overruns (the Gulf's coves round Lerici, 2–9 m down), not a beach, and
 * keeps its height.
 */
const CREST = 1
/** The beach face on the land side, as the sea's shoreface (`PROFILE` in sea-floor.ts) mirrors it: the ground rises 8 % from the waterline to 0.6 m, 7.5 m in. */
const FACE = { top: 0.6, reach: 7.5 }

/**
 * Holds the ground under the beaches inside the beach face and BEACH_TOP, but the sea's own nodes
 * (`seaNodes`): in the window `g`, each node a cell of a sand or pebble area of `beaches` touches is
 * lifted to the beach face's height at its distance from the shore (`shoreDistance`: the distance
 * to the shore, m, or the cap given when it is farther; 0 m at the waterline, 0.6 m from 7.5 m in,
 * within BEACH_REACH of it), whatever the terrain sources read there, and each of a sand area's
 * within reach of the shore, and no more than CREST over BEACH_TOP, is lowered to BEACH_TOP. Nothing is kept: a stream's bed across a beach is carved after.
 */
export const floorBeaches = (
  g: Grid,
  beaches: ReadonlyArray<Ringed & { readonly sand: boolean }>,
  areas: ReadonlyArray<CarvedArea>,
  shoreDistance: (x: number, y: number, cap?: number) => number,
): void => {
  const sea = seaNodes(g, areas)
  const span = g.span ?? { i0: 0, j0: 0, cols: g.cols, rows: g.rows }
  for (const { rings, sand } of inWindow(g, beaches))
    nodesOf(g, rings, (k) => {
      if (sea[k] === 1) return
      const x = g.x0 + (span.i0 + (k % span.cols)) * g.cell,
        y = g.y0 + (span.j0 + Math.floor(k / span.cols)) * g.cell,
        d = shoreDistance(x, y, BEACH_REACH)
      const face = d >= BEACH_REACH ? 0 : Math.min(FACE.top, (FACE.top * d) / FACE.reach)
      const z = Math.max(g.z[k]!, face)
      g.z[k] = sand && d < BEACH_REACH && z <= BEACH_TOP + CREST ? Math.min(z, BEACH_TOP) : z
    })
}

/** An area's rings and the box of its outer one. */
interface Ringed {
  readonly rings: CarvedArea["rings"]
  readonly box: CarvedArea["box"]
}

/** Whether (x, y) lies in `a` (its box, then its rings). */
const holds = (a: Ringed, x: number, y: number): boolean =>
  x >= a.box[0] && x <= a.box[2] && y >= a.box[1] && y <= a.box[3] && inRings(a.rings, x, y)

/** Whether (x, y) lies in one of `areas`. */
const inAny =
  (areas: ReadonlyArray<Ringed>) =>
  (x: number, y: number): boolean =>
    areas.some((a) => holds(a, x, y))

/**
 * The level of the lake (or another still water area) of `areas` holding (x, y), the highest of
 * several; undefined where none does. The water there at that level is the lake's.
 */
export const stillLevel = (areas: ReadonlyArray<CarvedArea>) => {
  const still = areas.filter((a) => a.level !== undefined)
  return (x: number, y: number): number | undefined => {
    let level: number | undefined
    for (const a of still)
      if (holds(a, x, y) && (level === undefined || a.level! > level)) level = a.level
    return level
  }
}

/**
 * The water's level at a point of the carved `areas` (`waterAreas`): a still water's (`stillLevel`:
 * a lake's, the sea's 0 m), else a river polygon's waterways' surface at the nearest point (on `wp`);
 * undefined on dry ground.
 */
export const waterLevel = (
  areas: ReadonlyArray<CarvedArea>,
  water: ReadonlyArray<WaterF>,
  wp: ReadonlyArray<Profile>,
) => {
  const still = stillLevel(areas),
    near = nearestOn(areas, water, wp)
  return (x: number, y: number): number | undefined => {
    const level = still(x, y)
    if (level !== undefined) return level
    for (const [area, nearest] of near) if (holds(area, x, y)) return nearest(x, y).surface
    return undefined
  }
}

/** Whether (x, y) lies in an area of `areas` whose kind `keep` takes. */
export const inAreas = (areas: ReadonlyArray<Area>, keep: (kind: string) => boolean) =>
  inAny(
    areas.filter((a) => keep(a.kind)).map((a) => ({ rings: a.rings, box: ringBox(a.rings[0]!) })),
  )

/** Whether (x, y) lies in a water area (`isWaterArea`) of `areas`. */
export const inWater = (areas: ReadonlyArray<Area>) => inAreas(areas, isWaterArea)

/**
 * Whether each node of the window `g` (by its index in `g.z`) is the water's, which roads may not
 * claim: a node of a lake or a river polygon, but a river polygon's outer edge, which is left as the
 * ground it was (a lake's edge holds its water).
 */
export const waterNodes = (g: Grid, areas: ReadonlyArray<CarvedArea>): Uint8Array => {
  const here = inWindow(g, areas),
    whole = cellMask(g),
    still = cellMask(g)
  for (const area of here) fillCells(g, area.rings, area.level === undefined ? whole : still)
  for (const area of here) if (area.level !== undefined) fillCells(g, area.rings, whole)
  const out = new Uint8Array(g.z.length)
  eachNode(g, whole, (k, edge) => (out[k] = edge ? 0 : 1))
  eachNode(g, still, (k) => (out[k] = 1))
  return out
}
