// Reads a map from disk whole (Node only): its global file and every tile it lists, joined back
// into one heightmap, wall list, tree list, land-cover raster and list of each layer of vectors
// (`joinTiles`, the cut of tile-map.ts undone). The tools that draw or compare a whole map read it
// at once (`readWholeMap`), the map tests and the bakes each layer as they come to it
// (`openWholeMap`). A region's map as built, a test region's too, is handed to the sim with
// `useDiskMap(builtMapUrl(region))` (src/sim/map/source.ts).

import { decodeMap } from "../sim/map/format/global-file.ts"
import {
  type Layer,
  openTile,
  TILE_CELLS,
  TILE_NODES,
  type TileData,
  type TileVectors,
  type VectorLayer,
} from "../sim/map/format/tile-file.ts"
import type {
  Area,
  Barrier,
  Building,
  FarmEntry,
  Lamp,
  MonzoneMap,
  Road,
  Water,
} from "../sim/map/index.ts"
import { TILE, tileKey } from "../sim/map/kinds.ts"
import { MAP_URL, readMapFile } from "../sim/map/source.ts"
import type { WallList } from "../sim/map/wall-list.ts"
import { decodeUpgraded } from "./map-upgrade.ts"
import { mapDir, type Region } from "./region.ts"
import { mergeTrees } from "./trees.ts"

/** The whole map joined back from its global map and tiles: the dense layers and the vectors whole again, next to everything global. */
export interface JoinedMap extends Omit<
  MonzoneMap,
  "heightmap" | "walls" | "vectors" | "derived" | "roads"
> {
  /** Every road, its attributes (global) and its line (the tiles'). */
  readonly roads: ReadonlyArray<Road>
  readonly buildings: ReadonlyArray<Building>
  readonly water: ReadonlyArray<Water>
  readonly areas: ReadonlyArray<Area>
  readonly barriers: ReadonlyArray<Barrier>
  /** `cols` × `rows` nodes, decimetres, row-major from the south-west node. */
  readonly heightmap: MonzoneMap["heightmap"] & { readonly data: ArrayLike<number> }
  /** The global walls' broad-phase facts, and every wall in the whole map's order. */
  readonly walls: MonzoneMap["walls"] & WallList
  /** Every farm, in the whole map's order (by building). */
  readonly farms: ReadonlyArray<FarmEntry>
  /** Every lamp, in the whole map's order (by id). */
  readonly lamps: ReadonlyArray<Lamp>
  /** Flat (x, y, size) triples in the whole map's order: by id (the size as `treeSize` packs it). */
  readonly trees: ArrayLike<number>
  /** Each tree's id (its look's seed, trees.ts), ascending. */
  readonly treeIds: ArrayLike<number>
  /** Every land-cover cell, `(cols − 1) × (rows − 1)`. */
  readonly cover: ArrayLike<number>
  /** Each of those cells' forest type (`FOREST_TYPES`: 0 none). */
  readonly forest: ArrayLike<number>
}

interface Grid {
  readonly x0: number
  readonly y0: number
  readonly cols: number
  readonly rows: number
}

/** The whole map back from the global map and its decoded tiles: what the tools and the map tests read. */
export const joinTiles = (global: MonzoneMap, tiles: ReadonlyArray<TileData>): JoinedMap => {
  const byKey = new Map(tiles.map((t) => [tileKey(t.i, t.j), t]))
  const listed = global.tiles.map(({ i, j }) => {
    const t = byKey.get(tileKey(i, j))
    if (t === undefined) throw new Error(`join: tile ${tileKey(i, j)} missing`)
    return t
  })
  const { roadIds: _, ...map } = joined(global, listed, global.heightmap, true)
  return map
}

/** A window of a map: the tiles' share of it joined back, its roads each with its index in the whole map's list (`roadIds`). */
export interface MapWindow extends JoinedMap {
  /** Each road's index in the whole map's list of roads (what `roadLevel` and the road lookups take), ascending. */
  readonly roadIds: ReadonlyArray<number>
}

/**
 * The part of the map the tiles `tiles` hold, which must be listed in `global`, joined back as
 * `joinTiles` does, for a test of one place that reads only the tiles round it: the heightmap and
 * land cover are the grid those tiles span (clipped to the map's), the vectors the features in
 * any of them, each once, in the whole map's order, the walls and trees those tiles hold, each once,
 * in the tiles' order.
 */
export const joinWindow = (global: MonzoneMap, tiles: ReadonlyArray<TileData>): MapWindow => {
  const { cell, cols, rows, x0, y0 } = global.heightmap,
    n = TILE / cell
  for (const t of tiles)
    if (!global.tiles.some(({ i, j }) => i === t.i && j === t.j))
      throw new Error(`join: tile ${tileKey(t.i, t.j)} is not in the map`)
  const first = Math.max(Math.round(x0 / cell), n * Math.min(...tiles.map((t) => t.i))),
    firstRow = Math.max(Math.round(y0 / cell), n * Math.min(...tiles.map((t) => t.j))),
    last = Math.min(Math.round(x0 / cell) + cols - 1, n * (1 + Math.max(...tiles.map((t) => t.i)))),
    lastRow = Math.min(
      Math.round(y0 / cell) + rows - 1,
      n * (1 + Math.max(...tiles.map((t) => t.j))),
    )
  const grid = {
    x0: first * cell,
    y0: firstRow * cell,
    cols: last - first + 1,
    rows: lastRow - firstRow + 1,
  }
  return joined(global, tiles, { ...global.heightmap, ...grid }, false)
}

const joined = (
  global: MonzoneMap,
  listed: ReadonlyArray<TileData>,
  grid: Grid & { readonly cell: number },
  whole: boolean,
): MapWindow => {
  for (const t of listed) ofBuild(global, t)
  const { heightmap, walls, vectors: _, derived: __, ...rest } = global
  return {
    ...rest,
    ...joinVectors(global, listed, whole),
    ...joinPlaced(listed, whole),
    ...joinTrees(listed),
    heightmap: { ...heightmap, ...grid, data: joinHeights(listed, grid) },
    walls: { ...walls, ...joinWalls(listed, whole) },
    cover: joinCells("cover", listed, grid),
    forest: joinCells("forest", listed, grid),
  }
}

/** Throws unless tile `t` is of the build `global` is. */
const ofBuild = (global: MonzoneMap, t: TileData): void => {
  if (t.hash !== global.hash)
    throw new Error(
      `join: tile ${tileKey(t.i, t.j)} is from another build (${t.hash}, not ${global.hash})`,
    )
}

// The joins, a layer each: every one goes over the tiles once and reads that layer alone of them.

/** Copies into `out`, `cols` × `rows` values from the lattice's (x0, y0), the `n` × `n` of tile (i, j) that lie on it. */
const paste = (
  out: Int16Array | Uint8Array,
  { x0, y0, cols, rows, cell }: Grid & { readonly cell: number },
  { i, j }: Pick<TileData, "i" | "j">,
  values: Int16Array | Uint8Array,
  n: number,
): void => {
  const west = (TILE / cell) * i - Math.round(x0 / cell),
    south = (TILE / cell) * j - Math.round(y0 / cell),
    from = Math.max(0, -west),
    to = Math.min(n, cols - west)
  if (from >= to) return
  for (let r = Math.max(0, -south); r < Math.min(n, rows - south); r++)
    out.set(values.subarray(r * n + from, r * n + to), (south + r) * cols + west + from)
}

/** The tiles' nodes on `grid`, 0 where no tile holds one. */
const joinHeights = (
  tiles: Iterable<TileData>,
  grid: Grid & { readonly cell: number },
): Int16Array => {
  const data = new Int16Array(grid.cols * grid.rows)
  for (const t of tiles) paste(data, grid, t, t.heights, TILE_NODES)
  return data
}

/** The tiles' cells of `layer` between `grid`'s nodes, 0 where no tile holds one. */
const joinCells = (
  layer: "cover" | "forest",
  tiles: Iterable<TileData>,
  grid: Grid & { readonly cell: number },
): Uint8Array => {
  const cells = { ...grid, cols: grid.cols - 1, rows: grid.rows - 1 },
    data = new Uint8Array(cells.cols * cells.rows)
  for (const t of tiles) {
    const held = t[layer]
    // a tile with no wood holds no forest type
    if (held.length > 0) paste(data, cells, t, held, TILE_CELLS)
  }
  return data
}

/** The tiles' walls: in the whole map's order for all its tiles (`whole`), which hold each in one, else in the tiles'. */
const joinWalls = (tiles: Iterable<TileData>, whole: boolean): WallList => {
  const held = Array.from(tiles, (t) => t.walls),
    count = held.reduce((sum, { ids }) => sum + ids.length, 0),
    flat = new Float64Array(4 * count),
    flags = new Uint8Array(count),
    levels = new Float64Array(count)
  let next = 0
  for (const from of held)
    for (let k = 0; k < from.ids.length; k++) {
      const at = whole ? from.ids[k]! : next++
      if (at >= count) throw new Error(`join: a wall before wall ${at} is in no tile`)
      for (let d = 0; d < 4; d++) flat[4 * at + d] = from.flat[4 * k + d]!
      flags[at] = from.flags[k]!
      levels[at] = from.levels[k]!
    }
  return { flat, flags, levels }
}

/** The tiles' trees by id. */
const joinTrees = (tiles: Iterable<TileData>): Pick<JoinedMap, "trees" | "treeIds"> => {
  const { trees, ids } = mergeTrees(
    Array.from(tiles, (t) => ({ trees: t.trees, ids: t.ids })),
    (n) => new Float64Array(n),
  )
  return { trees, treeIds: ids }
}

/**
 * The tiles' farms and lamps back in the whole map's order, each once (the first tile that holds it
 * gives it): a whole join has every lamp, ids 0 to the last with none missing.
 */
const joinPlaced = (
  tiles: Iterable<TileData>,
  whole: boolean,
): Pick<JoinedMap, "farms" | "lamps"> => {
  const farms = new Map<number, FarmEntry>(),
    lamps = new Map<number, Lamp>()
  for (const t of tiles) {
    for (const farm of t.farms) if (!farms.has(farm.building)) farms.set(farm.building, farm)
    const { ids, items } = t.lamps
    ids.forEach((id, k) => {
      if (!lamps.has(id)) lamps.set(id, items[k]!)
    })
  }
  const ids = [...lamps.keys()].sort((a, b) => a - b)
  if (whole)
    ids.forEach((id, k) => {
      if (id !== k) throw new Error(`join: lamp ${k} is in no tile`)
    })
  return {
    farms: [...farms.values()].sort((a, b) => a.building - b.building),
    lamps: ids.map((id) => lamps.get(id)!),
  }
}

/**
 * Each layer of vectors back in the whole map's order from the tiles holding its features (the first
 * that holds one: every copy is the same), each road its global attributes with its line.
 */
const joinVectors = (
  global: MonzoneMap,
  tiles: Iterable<TileData>,
  whole: boolean,
): Pick<JoinedMap, VectorLayer> & { readonly roadIds: ReadonlyArray<number> } => {
  const held = Array.from(tiles, (t) => t.vectors)
  const layer = <T>(name: VectorLayer, of: (v: TileVectors) => Layer<T>) => {
    const byId = new Map<number, T>()
    for (const vectors of held) {
      const { ids, items } = of(vectors)
      ids.forEach((id, k) => {
        if (!byId.has(id)) byId.set(id, items[k]!)
      })
    }
    const ids = [...byId.keys()].sort((a, b) => a - b)
    if (whole)
      for (let k = 0; k < global.vectors.counts[name]; k++)
        if (ids[k] !== k) throw new Error(`join: ${name} ${k} is in no tile`)
    return { ids, items: ids.map((id) => byId.get(id)!) }
  }
  const roads = layer("roads", (v) => v.roads)
  return {
    roads: roads.items.map((line, k) => ({ ...global.roads[roads.ids[k]!]!, ...line })),
    roadIds: roads.ids,
    buildings: layer("buildings", (v) => v.buildings).items,
    water: layer("water", (v) => v.water).items,
    areas: layer("areas", (v) => v.areas).items,
    barriers: layer("barriers", (v) => v.barriers).items,
  }
}

/**
 * The map whose global file is at `url` (its tiles in the directory named after it beside it), whole:
 * a build of the format version before reads as one of today's (`decodeUpgraded`), so map-diff
 * compares the build before a format change with one after it.
 */
export const readWholeMap = (url: URL): JoinedMap => {
  const { global, decodeTile } = decodeUpgraded(readMapFile(url))
  return joinTiles(
    global,
    global.tiles.map(({ i, j }) =>
      decodeTile(readMapFile(new URL(`${global.name}/${tileKey(i, j)}.bin`, url))),
    ),
  )
}

/** The tiles of the map at `url` whose keys are `keys`, joined (`joinWindow`): only those files are read. */
export const readMapWindow = (url: URL, keys: ReadonlyArray<string>): MapWindow => {
  const { global, decodeTile } = decodeUpgraded(readMapFile(url))
  return joinWindow(
    global,
    keys.map((key) => decodeTile(readMapFile(new URL(`${global.name}/${key}.bin`, url)))),
  )
}

/** `make`'s value, made the first time it is asked for. */
const once = <T>(make: () => T): (() => T) => {
  let made: { readonly value: T } | undefined
  return () => (made ??= { value: make() }).value
}

/**
 * The map whose global file is at `url` whole, as `readWholeMap` gives it, but each layer joined the
 * first time it is read, from that layer alone of every tile: most of what reads a whole map reads
 * its vectors, 1.1 of the 15 ms one of Lunigiana's tiles takes to decode. Each layer opens every
 * tile file again, so what reads them all reads `readWholeMap`'s.
 */
export const openWholeMap = (url: URL): JoinedMap => {
  const global = decodeMap(readMapFile(url)),
    { heightmap, walls, vectors: _, derived: __, ...rest } = global
  function* tiles() {
    for (const { i, j } of global.tiles) {
      const tile = openTile(readMapFile(new URL(`${global.name}/${tileKey(i, j)}.bin`, url)))
      ofBuild(global, tile)
      yield tile
    }
  }
  const vectors = once(() => joinVectors(global, tiles(), true)),
    placed = once(() => joinPlaced(tiles(), true)),
    trees = once(() => joinTrees(tiles())),
    heights = once(() => joinHeights(tiles(), heightmap)),
    list = once(() => joinWalls(tiles(), true)),
    cover = once(() => joinCells("cover", tiles(), heightmap)),
    forest = once(() => joinCells("forest", tiles(), heightmap))
  return {
    ...rest,
    heightmap: {
      ...heightmap,
      get data() {
        return heights()
      },
    },
    walls: {
      ...walls,
      get flat() {
        return list().flat
      },
      get flags() {
        return list().flags
      },
      get levels() {
        return list().levels
      },
    },
    get roads() {
      return vectors().roads
    },
    get buildings() {
      return vectors().buildings
    },
    get water() {
      return vectors().water
    },
    get areas() {
      return vectors().areas
    },
    get barriers() {
      return vectors().barriers
    },
    get farms() {
      return placed().farms
    },
    get lamps() {
      return placed().lamps
    },
    get trees() {
      return trees().trees
    },
    get treeIds() {
      return trees().treeIds
    },
    get cover() {
      return cover()
    },
    get forest() {
      return forest()
    },
  }
}

const opened = new Map<string, JoinedMap>()
/** The shipped map `name` (`monzone`, `cesena`) whole (`openWholeMap`), one for the process. */
export const wholeMap = (name = "monzone"): JoinedMap => {
  let map = opened.get(name)
  if (map === undefined) {
    map = openWholeMap(new URL(`${name}.bin`, MAP_URL))
    opened.set(name, map)
  }
  return map
}

/** Where `region`'s global file is built: in src/sim/map, or a test region's in test-maps (its tiles in the directory named after it beside it). */
export const builtMapUrl = (region: Region): URL =>
  new URL(`../../${mapDir(region)}/${region.file}.bin`, import.meta.url)
