// Reads a map from disk whole (Node only): its global file and every tile it lists, joined back
// into one heightmap, wall list, tree list, land-cover raster and list of each layer of vectors
// (`joinTiles`, the cut of tile-map.ts undone). The tools that draw or compare a whole map and the
// map tests read it this way. A region's map as built, a test region's too, is handed to the sim
// with `useDiskMap(builtMapUrl(region))` (src/sim/map/source.ts).

import {
  type Layer,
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
  /** The global walls' broad-phase facts, and every flat (ax, ay, bx, by) wall in the whole map's order. */
  readonly walls: MonzoneMap["walls"] & {
    readonly walk: ArrayLike<number>
    readonly shore: ArrayLike<number>
    readonly drive: ArrayLike<number>
    /** Each walk and drive wall's level, m a.s.l. (a bridge's parapet's, a wall's under a deck or of a house or a barrier over a bore), NaN for one that stands at every level. */
    readonly levels: { readonly walk: ArrayLike<number>; readonly drive: ArrayLike<number> }
  }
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
  const { cell } = grid,
    { cols, rows } = grid
  const n = TILE / cell,
    cx = Math.round(grid.x0 / cell),
    cy = Math.round(grid.y0 / cell)
  for (const t of listed)
    if (t.hash !== global.hash)
      throw new Error(
        `join: tile ${tileKey(t.i, t.j)} is from another build (${t.hash}, not ${global.hash})`,
      )
  const data = new Int16Array(cols * rows),
    cover = new Uint8Array((cols - 1) * (rows - 1)),
    forest = new Uint8Array(cover.length)
  const flat = (kind: "walk" | "shore" | "drive") => {
    const out = new Float64Array(listed.reduce((sum, t) => sum + t.walls[kind].length, 0))
    if (whole)
      for (const t of listed)
        t.wallIds[kind].forEach((id, k) =>
          out.set(t.walls[kind].subarray(4 * k, 4 * k + 4), 4 * id),
        )
    else {
      let at = 0
      for (const t of listed) {
        out.set(t.walls[kind], at)
        at += t.walls[kind].length
      }
    }
    return out
  }
  const levels = (kind: "walk" | "drive") => {
    const out = new Float64Array(listed.reduce((sum, t) => sum + t.wallIds[kind].length, 0))
    if (whole)
      for (const t of listed) t.wallIds[kind].forEach((id, k) => (out[id] = t.wallLevels[kind][k]!))
    else {
      let at = 0
      for (const t of listed) {
        out.set(t.wallLevels[kind], at)
        at += t.wallLevels[kind].length
      }
    }
    return out
  }
  for (const t of listed) {
    const { i, j } = t
    for (let r = 0; r < TILE_NODES; r++)
      for (let c = 0; c < TILE_NODES; c++) {
        const gi = n * i + c - cx,
          gj = n * j + r - cy
        if (gi >= 0 && gi < cols && gj >= 0 && gj < rows)
          data[gj * cols + gi] = t.heights[r * TILE_NODES + c]!
      }
    for (let r = 0; r < TILE_CELLS; r++)
      for (let c = 0; c < TILE_CELLS; c++) {
        const ci = n * i + c - cx,
          cj = n * j + r - cy
        if (ci < 0 || ci >= cols - 1 || cj < 0 || cj >= rows - 1) continue
        cover[cj * (cols - 1) + ci] = t.cover[r * TILE_CELLS + c]!
        forest[cj * (cols - 1) + ci] = t.forest[r * TILE_CELLS + c] ?? 0
      }
  }
  const { trees, ids } = mergeTrees(listed, (n) => new Float64Array(n))
  const { heightmap, vectors: _, derived: __, ...rest } = global
  const { farms, lamps } = joinPlaced(listed, whole)
  const { roads, roadIds, ...layers } = joinVectors(global, listed, whole)
  return {
    ...rest,
    ...layers,
    roads,
    roadIds,
    heightmap: { ...heightmap, ...grid, data },
    walls: {
      ...global.walls,
      walk: flat("walk"),
      shore: flat("shore"),
      drive: flat("drive"),
      levels: { walk: levels("walk"), drive: levels("drive") },
    },
    farms,
    lamps,
    trees,
    treeIds: ids,
    cover,
    forest,
  }
}

/**
 * The tiles' farms and lamps back in the whole map's order, each once (the first tile that holds it
 * gives it): a whole join has every lamp, ids 0 to the last with none missing.
 */
const joinPlaced = (
  listed: ReadonlyArray<TileData>,
  whole: boolean,
): Pick<JoinedMap, "farms" | "lamps"> => {
  const farms = new Map<number, FarmEntry>(),
    lamps = new Map<number, Lamp>()
  for (const t of listed) {
    for (const farm of t.farms) if (!farms.has(farm.building)) farms.set(farm.building, farm)
    t.lamps.ids.forEach((id, k) => {
      if (!lamps.has(id)) lamps.set(id, t.lamps.items[k]!)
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
  listed: ReadonlyArray<TileData>,
  whole: boolean,
): Pick<JoinedMap, VectorLayer> & { readonly roadIds: ReadonlyArray<number> } => {
  const layer = <T>(name: VectorLayer, of: (v: TileVectors) => Layer<T>) => {
    const byId = new Map<number, T>()
    for (const t of listed) {
      const { ids, items } = of(t.vectors)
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

const read = new Map<string, JoinedMap>()
/** The shipped map `name` (`monzone`, `cesena`) whole, read once per process. */
export const wholeMap = (name = "monzone"): JoinedMap => {
  let map = read.get(name)
  if (map === undefined) {
    map = readWholeMap(new URL(`${name}.bin`, MAP_URL))
    read.set(name, map)
  }
  return map
}

/** Where `region`'s global file is built: in src/sim/map, or a test region's in test-maps (its tiles in the directory named after it beside it). */
export const builtMapUrl = (region: Region): URL =>
  new URL(`../../${mapDir(region)}/${region.file}.bin`, import.meta.url)
