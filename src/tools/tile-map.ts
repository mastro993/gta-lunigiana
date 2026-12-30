// Cuts the map the build makes (one heightmap, every wall and tree, the land cover rasterised tile
// by tile, every vector) into the global map and its 2 km tiles (src/sim/map/format/), one tile at
// a time, and stamps them with the build hash. The cut is exact: joining the tiles back (`joinTiles`
// in map-file.ts, for the tools that read a whole map) gives back every node, wall, tree, cover cell
// and vector, in order (the trees in id order: merged by id, `mergeTrees` in trees.ts).
import { deflateRawSync, inflateRawSync } from "node:zlib"

import type { PixelBlock } from "../sim/collide.ts"
import {
  encodeTile,
  TILE_CELLS,
  TILE_NODES,
  type VectorLayer,
} from "../sim/map/format/tile-file.ts"
import type { Area, Barrier, Building, MonzoneMap, Road, Spawn, Water } from "../sim/map/index.ts"
import { TILE, tileKey } from "../sim/map/kinds.ts"
import { placeFrom } from "../sim/sky/place.ts"
import { type Bakes, landBakes } from "./bake-landings.ts"
import { listedNodes } from "./grid-tiles.ts"
import { placement } from "./placement.ts"
import { NO_VECTORS, tilesOf, vectorFacts, vectorMembers } from "./tile-vectors.ts"
import { mergeTrees } from "./trees.ts"

/** The map as the build makes it: the global map's sparse parts with the dense layers whole, before the tables baked from them. */
export interface BuiltMap extends Omit<
  MonzoneMap,
  | "name"
  | "hash"
  | "heightmap"
  | "tiles"
  | "place"
  | "coarse"
  | "walls"
  | "vectors"
  | "derived"
  | "roads"
  | "spawns"
  | "lanes"
> {
  /** Every road, its attributes and its line (the cut keeps the attributes in the global file and puts the lines in the tiles). */
  readonly roads: ReadonlyArray<Road>
  readonly buildings: ReadonlyArray<Building>
  readonly areas: ReadonlyArray<Area>
  readonly barriers: ReadonlyArray<Barrier>
  /**
   * `cols` × `rows` nodes, decimetres, row-major from the south-west node (x0, y0) (`decimetre` in
   * terrain.ts fits them to int16: the finished grid's own array); a node no listed tile holds is
   * the edge's (`extendEdges` in grid-tiles.ts), which no tile writes and the place leaves out.
   */
  readonly heightmap: MonzoneMap["heightmap"] & { readonly data: Int16Array }
  /** The tiles to cut and write, the region's (`tiles` in region.ts): those of the bounds' box its parts leave out (an L's notch) are not. */
  readonly tiles: ReadonlyArray<{ readonly i: number; readonly j: number }>
  readonly walls: {
    readonly walk: ArrayLike<number>
    readonly shore: ArrayLike<number>
    readonly drive: ArrayLike<number>
    /** Each walk and drive wall's level, m a.s.l. (a bridge's parapet's, a wall's under a deck or of a house or a barrier over a bore), NaN for one that stands at every level. */
    readonly levels: { readonly walk: ArrayLike<number>; readonly drive: ArrayLike<number> }
  }
  /**
   * The trees in parts, each a tile's (the scatter's, trees.ts) or any other cut of them, in id
   * order, no id in two: each part's flat (x, y, size) triples, x and y whole metres and the size
   * as `treeSize` (src/sim/map/kinds.ts) packs it, and each tree's id, ascending (its lattice cell's number, a treetop's 4 m
   * cell's past them, or an olive's). A tile's trees are those of every part that fall in it, merged by id.
   */
  readonly trees: ReadonlyArray<{
    readonly trees: ArrayLike<number>
    readonly ids: ArrayLike<number>
  }>
  /** The trees' broad-phase corner, `walls.lattice.trees`: fixed per region (trees.ts `treeCorner`). */
  readonly treeCorner: readonly [number, number]
  /** The land cover of a block of the heightmap's `(cols − 1) × (rows − 1)` cells (`coverBlocks`), row-major. */
  readonly cover: (block: PixelBlock) => ArrayLike<number>
  /** The same cells' forest types (`forestBlocks`), 0 where none is mapped. */
  readonly forest: (block: PixelBlock) => ArrayLike<number>
  readonly water: ReadonlyArray<Omit<Water, "floor">>
  readonly spawns: Omit<MonzoneMap["spawns"], "parked" | "carabinieri"> & {
    readonly parked: ReadonlyArray<Spawn>
  }
}

/** Lattice step of the coarse grid (`MonzoneMap.coarse`), m. */
const COARSE = 64

/** The tile index holding lattice step `n` (cells from the origin), clamped to the list, as src/sim/map/tiles.ts reads it. */
const indexOf = (n: number, lo: number, hi: number, nodes: number) =>
  Math.min(hi, Math.max(lo, Math.floor(n / nodes)))

/** The items of each of `slots` slots, in order: a stable counting sort of `slotOf` over `count` items. */
const bySlot = (count: number, slots: number, slotOf: (item: number) => number) => {
  const slot = new Int32Array(count),
    starts = new Int32Array(slots + 1)
  for (let k = 0; k < count; k++) starts[(slot[k] = slotOf(k)) + 1]!++
  for (let s = 0; s < slots; s++) starts[s + 1]! += starts[s]!
  const items = new Int32Array(count),
    next = starts.slice(0, -1)
  for (let k = 0; k < count; k++) items[next[slot[k]!]!++] = k
  return (s: number) => items.subarray(starts[s], starts[s + 1])
}

/** A map cut into its tiles, and the global map: both completed by the bakes, each missing one empty (the provisional map). */
export interface MapCut {
  /** Tile `key`'s gunzipped file with `bakes`, as `tiles` makes it: one at a time, for the bake to read. */
  readonly tile: (key: string, bakes?: Partial<Bakes>) => Uint8Array
  /**
   * Each tile's gunzipped file with `bakes` (the water's floors, the farms and the lamps) and an empty hash, by key, south to
   * north then west to east, and the bytes of each layer of vectors in them, summed.
   */
  readonly tiles: (bakes?: Partial<Bakes>) => {
    readonly files: ReadonlyMap<string, Uint8Array>
    readonly sizes: Readonly<Record<VectorLayer, number>>
    /** The bytes of each of the farms' and lamps' sections in them, summed. */
    readonly placed: Readonly<Record<string, number>>
  }
  /** The global map with `bakes`, before its hash. */
  readonly global: (bakes?: Partial<Bakes>) => Omit<MonzoneMap, "hash">
  /** The whole map's vectors, for the bakes that read them all (the water before its floors). */
  readonly whole: Pick<BuiltMap, "roads" | "buildings" | "water">
  /** The bytes of each part of the tiles' dense layers, summed (`json` with the hash and the vectors still empty, `coordinates` none). */
  readonly sizes: Readonly<Record<string, number>>
  /** What `openCut` makes this cut again from, given the tiles' files. */
  readonly parts: CutParts
}

/** A cut's plain data but its tiles' files: what a stage of the build hands a later one through a file (cut-files.ts). */
export interface CutParts {
  /** The tiles' keys, south to north then west to east. */
  readonly keys: ReadonlyArray<string>
  readonly header: Header
  readonly facts: GlobalFacts
  readonly copies: Pick<MonzoneMap["derived"], "crossings" | "platforms" | "stations">
  readonly spawns: BuiltMap["spawns"]
  /** The whole map's vectors, and by slot which of them each tile holds (`vectorMembers`). */
  readonly vectors: Pick<BuiltMap, VectorLayer>
  readonly members: ReturnType<typeof vectorMembers>
  readonly sizes: Readonly<Record<string, number>>
}

/**
 * The cut whose data is `parts`, its tile `key` as `dense` gives it: a gunzipped file whose dense
 * layers are the tile's, whatever its vectors, farms and lamps.
 */
export const openCut = (parts: CutParts, dense: (key: string) => Uint8Array): MapCut => {
  const { keys, header, facts, copies, spawns, vectors, members, sizes } = parts
  const { slotOf, slotAt } = placement(header.bounds, header.tiles, header.heightmap.cell)
  const slots = new Map(
    keys.map((key) => {
      const [i, j] = key.split("_").map(Number)
      return [key, slotOf(i!, j!)] as const
    }),
  )
  const { roads, buildings, water } = vectors
  return {
    ...tilesOf(keys, dense, slots, vectors, members, slotAt),
    sizes,
    whole: { roads, buildings, water },
    global: globalOf(header, facts, copies, spawns),
    parts,
  }
}

/**
 * `map` named `name` cut into its tiles (`map.tiles`), one at a time, each packed as it is cut: its
 * terrain nodes, its land cover and forest types (asked of `map.cover` and `map.forest` for its
 * cells alone; a tile with no type holds no cells of them), and its walls and trees
 * (with their ids) in the whole map's order; and the vectors round it (tile-vectors.ts), which the
 * bakes complete (`tiles`). A wall or tree whose midpoint falls in a tile of the bounds' box left
 * off the list goes to the listed tile round it (`tilesRound`) nearest it, which a lookup there
 * reads, and the coarse grid's nodes there read what the game's lookups read: the nearest listed
 * node and cell. What the cut returns holds the packed tiles (deflated, at level 1: Lunigiana's 220
 * with Bagnone's part took about 0.34 GB unstamped, through the cut, the bake and the write), the
 * vectors and the global map's sparse parts alone, so the dense layers can go once the cut is done.
 * Deterministic.
 */
export const cutMap = (map: BuiltMap, name: string): MapCut => {
  const { cell, cols, rows, x0, y0, ax, ay, data } = map.heightmap
  const n = TILE / cell,
    cx = Math.round(x0 / cell),
    cy = Math.round(y0 / cell)
  if (n !== TILE_CELLS || cx * cell !== x0 || cy * cell !== y0)
    throw new Error(`the ${cell} m heightmap at (${x0}, ${y0}) does not line up with the tiles`)
  const { range, slots, slotOf, listed, around, slotAt } = placement(map.bounds, map.tiles, cell)
  const node = (gi: number, gj: number) =>
    data[Math.min(rows - 1, Math.max(0, gj)) * cols + Math.min(cols - 1, Math.max(0, gi))]!
  // Each wall in the tile of its midpoint, and each kind's lattice corner: the lowest corner of any
  // of its walls, where the whole map's broad phase put it.
  let reach = 0
  const low = {
    walk: [Infinity, Infinity],
    shore: [Infinity, Infinity],
    drive: [Infinity, Infinity],
  }
  const wallsOf = Object.fromEntries(
    (["walk", "shore", "drive"] as const).map((kind) => {
      const flat = map.walls[kind]
      return [
        kind,
        bySlot(flat.length / 4, slots, (w) => {
          const ax = flat[4 * w]!,
            ay = flat[4 * w + 1]!,
            bx = flat[4 * w + 2]!,
            by = flat[4 * w + 3]!
          reach = Math.max(reach, Math.abs(bx - ax) / 2, Math.abs(by - ay) / 2)
          low[kind][0] = Math.min(low[kind][0]!, ax, bx)
          low[kind][1] = Math.min(low[kind][1]!, ay, by)
          return slotAt((ax + bx) / 2, (ay + by) / 2)
        }),
      ]
    }),
  ) as Record<"walk" | "shore" | "drive", (s: number) => Int32Array>
  const treesOf = map.trees.map(({ trees }) =>
    bySlot(trees.length / 3, slots, (t) => slotAt(trees[3 * t]!, trees[3 * t + 1]!)),
  )
  // Each vector in every listed tile it comes within the halo of (tile-vectors.ts), the tile
  // indices clamped to the list as a lookup's are (`tilesOver` in src/sim/map/tiles.ts: on an
  // edge tile, beyond the edge too); for an unlisted slot (an L's notch), the listed tiles round it.
  const members = vectorMembers(map, slots, (x0, y0, x1, y1, add) => {
    for (
      let tj = indexOf(y0 / cell, range.j0, range.j1, n);
      tj <= indexOf(y1 / cell, range.j0, range.j1, n);
      tj++
    )
      for (
        let ti = indexOf(x0 / cell, range.i0, range.i1, n);
        ti <= indexOf(x1 / cell, range.i0, range.i1, n);
        ti++
      ) {
        const t = slotOf(ti, tj)
        if (listed[t] === 1) add(t)
        else for (const [ai, aj] of around[t]!) add(slotOf(ai, aj))
      }
  })
  /**
   * Where the game reads lattice point (ni, nj), counted from the origin, a node (`cells` 0: a tile
   * holds N + 1 along each side) or a cell (1: N): in its tile when listed, else in the listed tile
   * round it (`around`) holding the point nearest it, the first in key order on a tie (`nearest` in
   * src/sim/map/tiles.ts). Gives [slot, ni, nj].
   */
  const readAt = (ni: number, nj: number, cells: 0 | 1): readonly [number, number, number] => {
    const s = slotOf(indexOf(ni, range.i0, range.i1, n), indexOf(nj, range.j0, range.j1, n))
    if (listed[s] === 1) return [s, ni, nj]
    let best = Infinity,
      at: readonly [number, number, number] = [s, ni, nj]
    for (const [ti, tj] of around[s]!) {
      const x = Math.min(cx + cols - 1 - cells, n * ti + n - cells, Math.max(cx, n * ti, ni)),
        y = Math.min(cy + rows - 1 - cells, n * tj + n - cells, Math.max(cy, n * tj, nj)),
        d = (x - ni) * (x - ni) + (y - nj) * (y - nj)
      if (d < best) [best, at] = [d, [slotOf(ti, tj), x, y]]
    }
    return at
  }
  // The coarse grid: every COARSE m on the origin's multiples, over the bounds, each node the
  // terrain's node there and the land cover of the cell north-east of it (both clamped to the
  // grid), as the game's lookups read them: in an unlisted tile (an L's notch), the nearest listed.
  const gx0 = COARSE * Math.floor(map.bounds.minX / COARSE),
    gy0 = COARSE * Math.floor(map.bounds.minY / COARSE),
    gcols = (COARSE * Math.ceil(map.bounds.maxX / COARSE) - gx0) / COARSE + 1,
    grows = (COARSE * Math.ceil(map.bounds.maxY / COARSE) - gy0) / COARSE + 1
  const coarseHeights = new Int16Array(gcols * grows),
    coarseCover = new Uint8Array(gcols * grows)
  /** Coarse node k's lattice point (clamped to the grid's nodes, or cells), counted from the origin. */
  const coarsePoint = (k: number, cells: 0 | 1) => {
    const c = k % gcols,
      r = Math.floor(k / gcols)
    return readAt(
      cx + Math.min(cols - 1 - cells, Math.max(0, (gx0 + c * COARSE - x0) / cell)),
      cy + Math.min(rows - 1 - cells, Math.max(0, (gy0 + r * COARSE - y0) / cell)),
      cells,
    )
  }
  const coarseCells = Array.from({ length: gcols * grows }, (_, k) => coarsePoint(k, 1))
  const coarseOf = bySlot(gcols * grows, slots, (k) => coarseCells[k]![0])
  const files = new Map<string, Uint8Array>(),
    sizes: Record<string, number> = {},
    list: Array<MonzoneMap["tiles"][number]> = []
  for (let j = range.j0; j <= range.j1; j++)
    for (let i = range.i0; i <= range.i1; i++) {
      const s = slotOf(i, j)
      if (listed[s] !== 1) continue
      // The tile's cells on the heightmap; cells past the bounds stay 0.
      const c0 = Math.max(0, n * i - cx),
        r0 = Math.max(0, n * j - cy)
      const block = {
        c0,
        r0,
        cols: Math.min(cols - 1, n * (i + 1) - cx) - c0,
        rows: Math.min(rows - 1, n * (j + 1) - cy) - r0,
      }
      const squareOf = (cells: ArrayLike<number>): Uint8Array => {
        const square = new Uint8Array(TILE_CELLS * TILE_CELLS)
        for (let r = 0; r < block.rows; r++)
          for (let c = 0; c < block.cols; c++)
            square[(r0 + r + cy - n * j) * TILE_CELLS + c0 + c + cx - n * i] =
              cells[r * block.cols + c]!
        return square
      }
      const cover = squareOf(map.cover(block)),
        forest = squareOf(map.forest(block))
      for (const k of coarseOf(s)) {
        const [, ni, nj] = coarseCells[k]!
        coarseCover[k] = cover[(nj - n * j) * TILE_CELLS + ni - n * i]!
      }
      const heights = new Int16Array(TILE_NODES * TILE_NODES)
      let zmin = Number.MAX_SAFE_INTEGER,
        zmax = -Number.MAX_SAFE_INTEGER
      for (let r = 0; r < TILE_NODES; r++)
        for (let c = 0; c < TILE_NODES; c++) {
          const z = node(n * i + c - cx, n * j + r - cy)
          heights[r * TILE_NODES + c] = z
          ;[zmin, zmax] = [Math.min(zmin, z), Math.max(zmax, z)]
        }
      const flatOf = (from: ArrayLike<number>, items: Int32Array, stride: number) => {
        const out = new Float64Array(items.length * stride)
        items.forEach((k, m) => {
          for (let d = 0; d < stride; d++) out[m * stride + d] = from[k * stride + d]!
        })
        return out
      }
      const walk = wallsOf.walk(s),
        shore = wallsOf.shore(s),
        drive = wallsOf.drive(s)
      // The part's trees that fall in the tile, a part at a time, and merged by id: a tile's own part
      // is the only one in the build.
      const trees = mergeTrees(
        map.trees.flatMap(({ trees, ids }, q) => {
          const at = treesOf[q]!(s)
          return at.length === 0
            ? []
            : [{ trees: flatOf(trees, at, 3), ids: Int32Array.from(at, (k) => ids[k]!) }]
        }),
        (n) => new Float64Array(n),
      )
      const tile = encodeTile({
        hash: "",
        i,
        j,
        heights,
        walls: {
          walk: flatOf(map.walls.walk, walk, 4),
          shore: flatOf(map.walls.shore, shore, 4),
          drive: flatOf(map.walls.drive, drive, 4),
        },
        wallIds: { walk, shore, drive },
        wallLevels: {
          walk: flatOf(map.walls.levels.walk, walk, 1),
          drive: flatOf(map.walls.levels.drive, drive, 1),
        },
        trees: trees.trees,
        ids: trees.ids,
        cover,
        forest: forest.some((type) => type !== 0) ? forest : [],
        vectors: NO_VECTORS,
        farms: [],
        lamps: { ids: [], items: [] },
      })
      files.set(tileKey(i, j), deflateRawSync(tile.file, { level: 1 }))
      for (const [part, bytes] of Object.entries(tile.sizes))
        sizes[part] = (sizes[part] ?? 0) + bytes
      list.push({ i, j, zmin, zmax })
    }
  for (let k = 0; k < gcols * grows; k++) {
    const [, ni, nj] = coarsePoint(k, 0)
    coarseHeights[k] = node(ni - cx, nj - cy)
  }
  const corner = (
    ...kinds: ReadonlyArray<"walk" | "shore" | "drive">
  ): readonly [number, number] => [
    Math.min(...kinds.map((k) => low[k][0]!)),
    Math.min(...kinds.map((k) => low[k][1]!)),
  ]
  const walls: MonzoneMap["walls"] = {
    // Every wall reaches at most this far past its midpoint; the margin keeps a box's rounding inside it.
    reach: Math.ceil(reach) + 1,
    lattice: {
      walk: corner("walk"),
      land: corner("walk", "shore"),
      drive: corner("drive"),
      traffic: corner("drive", "shore"),
      trees: map.treeCorner,
    },
    counts: { walk: map.walls.walk.length / 4, drive: map.walls.drive.length / 4 },
  }
  // Over the listed tiles' nodes: an unlisted tile's have no ground of their own.
  const place = placeFrom(map.origin, map.heightmap, listedNodes(map.heightmap, map.tiles))
  const header = {
    version: map.version,
    name,
    origin: map.origin,
    mPerDeg: map.mPerDeg,
    bounds: map.bounds,
    outline: map.outline,
    heightmap: { cell, cols, rows, x0, y0, ...(ax === undefined ? {} : { ax, ay }) },
    tiles: list,
    place: { floor: place.floor, downslope: place.downslope },
    coarse: {
      cell: COARSE,
      cols: gcols,
      rows: grows,
      x0: gx0,
      y0: gy0,
      heights: coarseHeights,
      cover: coarseCover,
    },
  }
  const {
    roads,
    buildings,
    rail,
    railway,
    areas,
    pois,
    busStops,
    lifts,
    districts,
    graph,
    spawns,
  } = map
  const { water, barriers } = map
  return openCut(
    {
      keys: [...files.keys()],
      header,
      facts: {
        // the roads' attributes: their lines are in the tiles
        roads: roads.map((road) => {
          const { pts: _, z: __, ...info } = road
          return info
        }),
        rail,
        railway,
        pois,
        busStops,
        lifts,
        districts,
        graph,
        walls,
        vectors: vectorFacts(map),
      },
      copies: {
        crossings: railway.crossings.map((c) => ({ pts: roads[c.road]!.pts, z: roads[c.road]!.z })),
        platforms: railway.platforms.map((p) => areas[p.area]!.rings),
        stations: railway.stations.map(
          (st) => buildings.find((b) => b.type === "station" && b.name === st.name) ?? null,
        ),
      },
      spawns,
      vectors: { roads, buildings, water, areas, barriers },
      members,
      sizes,
    },
    (key) => inflateRawSync(files.get(key)!),
  )
}

/** The global map's parts that come before the vectors, in file order. */
type Header = Pick<
  MonzoneMap,
  | "version"
  | "name"
  | "origin"
  | "mPerDeg"
  | "bounds"
  | "outline"
  | "heightmap"
  | "tiles"
  | "place"
  | "coarse"
>

/** The global map's parts between the header and the spawns: what the bakes leave as the build makes it. */
type GlobalFacts = Pick<
  MonzoneMap,
  | "roads"
  | "rail"
  | "railway"
  | "pois"
  | "busStops"
  | "lifts"
  | "districts"
  | "graph"
  | "walls"
  | "vectors"
>

/**
 * The global map with the bakes, from its parts (in the file's key order) and the landings
 * (`landBakes`): made apart from `cutMap`, so the closure holds these alone and not the dense
 * layers the cut read.
 */
const globalOf =
  (
    header: Header,
    v: GlobalFacts,
    copies: CutParts["copies"],
    { player, parked, police }: BuiltMap["spawns"],
  ) =>
  (bakes?: Partial<Bakes>): Omit<MonzoneMap, "hash"> =>
    landBakes(
      {
        ...header,
        roads: v.roads,
        rail: v.rail,
        railway: v.railway,
        pois: v.pois,
        busStops: v.busStops,
        // only where the map has aerialways, so a map with none writes the file it always did
        ...(v.lifts === undefined || v.lifts.length === 0 ? {} : { lifts: v.lifts }),
        districts: v.districts,
        graph: v.graph,
        walls: v.walls,
        vectors: v.vectors,
        spawns: { player, parked, ...(police === undefined ? {} : { police }) },
      },
      copies,
      bakes,
    )
