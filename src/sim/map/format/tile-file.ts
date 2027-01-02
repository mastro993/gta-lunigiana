/**
 * A tile file, `<name>/<i>_<j>.bin` (docs/map.md, "A tile"): its line is `TileJson`, which holds the
 * vectors round its square (`TileVectors`, as JSON: their doubles come back exact) with a vertex
 * count in place of each of their xy arrays; its sections, `TILE_LAYOUT`, hold those coordinates
 * first, then the dense layers of its square. Decoding is exact: every vector and wall coordinate
 * and every wall level is an integer number of decimetres divided by 10, the same double JSON would
 * give for a one-decimal number. The host hands each tile to `provideTile` (`../tiles.ts`).
 *
 * @module map/format/tile-file
 */
import type { Area, Barrier, Building, FarmEntry, Lamp, RoadLine, Water } from "../index.ts"
import { TILE } from "../kinds.ts"
import type { WallList } from "../wall-list.ts"
import { farmsOf, lampsOf, PLACED, type Placed } from "./baked-tables.ts"
import {
  decodeFile,
  encodeFile,
  fromRowDeltas,
  type Layout,
  lineAt,
  MAP_VERSION,
  onGrid,
  openFile,
  rowDeltas,
  type Section,
  sizesOf,
} from "./sections.ts"
import { placeTrees, TREES } from "./tree-guess.ts"
import { placeWalls, type SteppedWalls, stepWalls } from "./wall-edges.ts"

/** Nodes along a tile's side (its border nodes are its neighbours' too). */
export const TILE_NODES = 501
/** Land-cover cells along a tile's side. */
export const TILE_CELLS = 500

/** The layers of vectors the tiles hold (`TileVectors`). */
export const VECTOR_LAYERS = ["roads", "buildings", "water", "areas", "barriers"] as const
/** A layer of vectors. */
export type VectorLayer = (typeof VECTOR_LAYERS)[number]

/** A tile's features of one layer: each one's index in the whole map's list (ascending), and the feature. */
export interface Layer<T> {
  readonly ids: ReadonlyArray<number>
  readonly items: ReadonlyArray<T>
}

/**
 * The vectors a tile holds: every road line, river, barrier, building and area with a segment (a
 * ring's box) within `HALO` of its square (on the map's edge tiles, beyond the edge too; for an
 * unlisted tile round it, a listed one round that holds them), whole, in the whole map's order.
 */
export interface TileVectors {
  readonly roads: Layer<RoadLine>
  readonly buildings: Layer<Building>
  readonly water: Layer<Water>
  readonly areas: Layer<Area>
  readonly barriers: Layer<Barrier>
}

/** `TileVectors` with each xy array (a road's, a river's and a barrier's `pts`, a building's `outer` and `holes`, an area's `rings`) a `P`. */
interface VectorsWith<P> {
  readonly roads: Layer<Omit<RoadLine, "pts"> & { readonly pts: P }>
  readonly buildings: Layer<
    Omit<Building, "outer" | "holes"> & { readonly outer: P; readonly holes?: ReadonlyArray<P> }
  >
  readonly water: Layer<Omit<Water, "pts"> & { readonly pts: P }>
  readonly areas: Layer<Omit<Area, "rings"> & { readonly rings: ReadonlyArray<P> }>
  readonly barriers: Layer<Omit<Barrier, "pts"> & { readonly pts: P }>
}

/**
 * `vectors` with each xy array what `xy` makes of it, called with its layer in the order the
 * coordinates section holds them: layer by layer (`VECTOR_LAYERS`), feature by feature, a
 * building's outer ring before its holes. Every feature keeps its keys in their order (a building's
 * `holes` are its last).
 */
const mapXy = <A, B>(
  vectors: VectorsWith<A>,
  xy: (a: A, layer: VectorLayer) => B,
): VectorsWith<B> => {
  const { roads, buildings, water, areas, barriers } = vectors
  return {
    roads: { ...roads, items: roads.items.map((f) => ({ ...f, pts: xy(f.pts, "roads") })) },
    buildings: {
      ...buildings,
      items: buildings.items.map(({ holes, ...f }) => ({
        ...f,
        outer: xy(f.outer, "buildings"),
        ...(holes === undefined ? {} : { holes: holes.map((h) => xy(h, "buildings")) }),
      })),
    },
    water: { ...water, items: water.items.map((f) => ({ ...f, pts: xy(f.pts, "water") })) },
    areas: {
      ...areas,
      items: areas.items.map((f) => ({ ...f, rings: f.rings.map((r) => xy(r, "areas")) })),
    },
    barriers: {
      ...barriers,
      items: barriers.items.map((f) => ({ ...f, pts: xy(f.pts, "barriers") })),
    },
  }
}

/** A tile file's JSON line: the build it belongs to, which tile it is, how many walls, free walls (`./wall-edges.ts`), trees, forest-type cells, farms, lamps and vector coordinates its sections hold, and its vectors, each xy array's vertex count in its place. */
interface TileJson {
  readonly version: number
  /** `MonzoneMap.hash` of the build that wrote it: a tile from another build is refused. */
  readonly hash: string
  readonly i: number
  readonly j: number
  readonly walls: number
  readonly freeWalls: number
  readonly trees: number
  /** Every cell of the square where a forest type is mapped in the tile, else 0. */
  readonly forest: number
  readonly farms: number
  readonly lamps: number
  readonly coordinates: number
  readonly vectors: VectorsWith<number>
}

/** The line's `coordinates` and `vectors` for `vectors`: each xy array's vertex count in its place; an array of an odd length throws. */
const vectorsLine = (
  vectors: TileVectors,
  what: string,
): Pick<TileJson, "coordinates" | "vectors"> => {
  let coordinates = 0
  const counted = mapXy(vectors, (xy) => {
    if (xy.length % 2 !== 0) throw new Error(`${what}: an xy array of ${xy.length} values`)
    coordinates += xy.length
    return xy.length / 2
  })
  return { coordinates, vectors: counted }
}

/** A decoded tile: its square's terrain nodes, walls, trees, farms, lamps and land cover, and the vectors round it. */
export interface TileData {
  readonly hash: string
  readonly i: number
  readonly j: number
  /** `TILE_NODES` × `TILE_NODES` nodes, decimetres, row-major from the south-west corner; outside the map's bounds, the edge extended. */
  readonly heights: Int16Array
  /** The walls whose midpoint the tile holds (`WallList`), in the whole map's order, and each one's index in the whole map's list. */
  readonly walls: {
    readonly flat: Float64Array
    readonly flags: Uint8Array
    readonly levels: Float64Array
    readonly ids: Int32Array
  }
  /** Flat (x, y, size) triples of the trees standing in the tile, in the whole map's order (the size as `treeSize` in `../kinds.ts` packs it). */
  readonly trees: Float64Array
  /** Each tree's id (its lattice cell's number, a treetop's 4 m cell's past them, or an olive's; src/tools/trees.ts), ascending. */
  readonly ids: Int32Array
  /** `TILE_CELLS` × `TILE_CELLS` land-cover indices, row-major from the south-west cell (0 past the map's bounds, never read). */
  readonly cover: Uint8Array
  /** Each of those cells' forest type (`FOREST_TYPES` in `../forest-types.ts`: 0 none, else its place + 1); empty where the tile holds none. */
  readonly forest: Uint8Array
  readonly vectors: TileVectors
  /** The farms whose building's centre is in the tile (`buildingCentre`), in the whole map's order: each one's building, which ascends with its index in the whole map's list. */
  readonly farms: ReadonlyArray<FarmEntry>
  /** The lamps standing in the tile, each with its index in the whole map's list (ascending). */
  readonly lamps: Layer<Lamp>
}

/** What a tile file is packed from: a decoded tile, its dense layers as any arrays of numbers. */
type TileInput = Omit<TileData, "heights" | "cover" | "forest" | "walls"> & {
  readonly heights: ArrayLike<number>
  readonly cover: ArrayLike<number>
  readonly forest: ArrayLike<number>
  readonly walls: WallList & { readonly ids: ArrayLike<number> }
}

/** What a tile's sections are packed from: the tile, and its walls as steps along its vectors' edges. */
type Packed = TileInput & { readonly stepped: SteppedWalls }

/** A wall's level in a tile file where it has none, and stands at every level: below any ground (int16's least, decimetres). */
const NO_LEVEL = -32768

/** Where a tile's wall and vector coordinates count from, decimetres: 100 m south-west of its corner (outline walls stick out). */
const wallOrigin = (line: TileJson): { readonly x: number; readonly y: number } => ({
  x: Math.round(line.i * TILE * 10) - 1000,
  y: Math.round(line.j * TILE * 10) - 1000,
})

/**
 * Every xy array of the vectors in `mapXy`'s order, each vertex (x, y) in decimetres from
 * `wallOrigin`, each from the previous x or y: 4 bytes, as a feature lies whole in every tile it
 * comes near and an area reaches kilometres past its tile. It decodes, with the line's vectors, into
 * the vectors whole.
 */
const COORDINATES: Section<Pick<TileInput, "vectors">, TileJson, TileVectors> = {
  label: "coordinates",
  bytes: 4,
  stride: 2,
  count: (line) => line.coordinates,
  encode: (tile, line, what) => {
    const o = wallOrigin(line),
      all: Array<number> = []
    mapXy(tile.vectors, (xy) => {
      for (const v of xy) all.push(v)
    })
    return onGrid(all, 10, "decimetres", what).map((dm, k) => dm - (k % 2 === 0 ? o.x : o.y))
  },
  decode: (dm, line) => {
    const o = wallOrigin(line)
    let at = 0
    const vectors = mapXy(line.vectors, (n) => {
      const xy: Array<number> = []
      for (const stop = at + 2 * n; at < stop; at++)
        xy.push((dm[at]! + (at % 2 === 0 ? o.x : o.y)) / 10)
      // of its length, as `JSON.parse` gives it: a pushed array keeps up to half its length again spare
      return xy.slice()
    })
    if (at !== dm.length)
      throw new Error(
        `map: tile ${line.i}_${line.j}'s vectors hold ${at} of its ${dm.length} coordinates`,
      )
    return vectors
  },
}

/** The walls' sections: each wall's step along the edges, the free walls' segments, then each wall's index, byte and level. */
const WALLS = {
  /** Each wall's step along the vectors' edges (`./wall-edges.ts`): `placeWalls` gives the walls, as a section decodes alone. */
  wallSteps: {
    label: "wall steps",
    bytes: 4,
    stride: null,
    count: (line) => line.walls,
    encode: (tile) => tile.stepped.steps,
    decode: (steps) => steps,
  },
  /** The free walls' (ax, ay, bx, by) in decimetres from `wallOrigin`, each delta from the previous x or y. */
  walls: {
    label: "walls",
    bytes: 2,
    stride: 2,
    count: (line) => 4 * line.freeWalls,
    encode: (tile, line) => {
      const o = wallOrigin(line)
      return tile.stepped.free.map((v, k) => Math.round(v * 10) - (k % 2 === 0 ? o.x : o.y))
    },
    decode: (dm, line) => {
      const out = new Float64Array(dm.length),
        o = wallOrigin(line)
      for (let k = 0; k < dm.length; k++) out[k] = (dm[k]! + (k % 2 === 0 ? o.x : o.y)) / 10
      return out
    },
  },
  /** Each wall's index in the whole map's list (the broad phases answer in that order). */
  wallIds: {
    label: "wall ids",
    bytes: 4,
    stride: 1,
    count: (line) => line.walls,
    encode: (tile) => tile.walls.ids,
    decode: (ids) => ids,
  },
  /** Each wall's byte (`WALL` in `../wall-list.ts`). */
  wallFlags: {
    label: "wall flags",
    bytes: 1,
    stride: 1,
    count: (line) => line.walls,
    encode: (tile) => tile.walls.flags,
    decode: (flags) => new Uint8Array(flags),
  },
  /** Each wall's level (m a.s.l., NaN for none) in decimetres, `NO_LEVEL` for none: each must fit int16 above it, as the terrain does. */
  wallLevels: {
    label: "wall levels",
    bytes: 4,
    stride: 1,
    count: (line) => line.walls,
    encode: (tile, _, what) =>
      Array.from(tile.walls.levels, (v, k) => {
        if (Number.isNaN(v)) return NO_LEVEL
        const dm = Math.round(v * 10)
        if (dm <= NO_LEVEL || dm > 32767)
          throw new Error(`${what}: ${v} at ${k} does not fit int16`)
        return dm
      }),
    decode: (dm) => {
      const out = new Float64Array(dm.length)
      for (let k = 0; k < dm.length; k++) out[k] = dm[k] === NO_LEVEL ? NaN : dm[k]! / 10
      return out
    },
  },
} satisfies Layout<Packed, TileJson>

/** A tile file's sections, in file order (docs/map.md, "A tile"). */
export const TILE_LAYOUT = {
  coordinates: COORDINATES,
  /** 501 × 501 nodes, each row delta-coded from its first node, then from the node to the south. */
  heightmap: {
    label: "heightmap",
    bytes: 2,
    stride: TILE_NODES,
    count: () => TILE_NODES * TILE_NODES,
    encode: (tile, _, what) => rowDeltas(tile.heights, TILE_NODES, what),
    decode: (deltas) => fromRowDeltas(deltas, TILE_NODES),
  },
  ...WALLS,
  trees: TREES,
  /** Each tree's id, ascending: its look's seed (its lattice cell's number, src/tools/trees.ts), and its guess's (`./tree-guess.ts`). */
  ids: {
    label: "tree ids",
    bytes: 4,
    stride: 1,
    count: (line) => line.trees,
    encode: (tile) => tile.ids,
    decode: (ids) => ids,
  },
  /** 500 × 500 cells' land-cover index (`../cover.ts`), from the cell to the south. */
  cover: {
    label: "cover",
    bytes: 1,
    stride: TILE_CELLS,
    count: () => TILE_CELLS * TILE_CELLS,
    encode: (tile) => tile.cover,
    decode: (cover) => new Uint8Array(cover),
  },
  /** The same cells' forest types (`../forest-types.ts`), in a tile that holds any. */
  forest: {
    label: "forest types",
    bytes: 1,
    stride: TILE_CELLS,
    count: (line) => line.forest,
    encode: (tile) => tile.forest,
    decode: (forest) => new Uint8Array(forest),
  },
  ...PLACED,
} satisfies Layout<Packed, TileJson>

/** The gunzipped tile file `decodeTile` reads back into `tile`, and the bytes of its line (`json`) and of each section. */
export const encodeTile = (
  tile: TileInput,
): { readonly file: Uint8Array; readonly sizes: Readonly<Record<string, number>> } => {
  const { hash, i, j, walls, trees, forest, vectors, farms, lamps } = tile,
    prefix = `tile ${i}_${j} `,
    stepped = stepWalls(walls.flat, vectors)
  const line: TileJson = {
    version: MAP_VERSION,
    hash,
    i,
    j,
    walls: walls.flat.length / 4,
    freeWalls: stepped.free.length / 4,
    trees: trees.length / 3,
    forest: forest.length,
    farms: farms.length,
    lamps: lamps.items.length,
    ...vectorsLine(vectors, `${prefix}coordinates`),
  }
  return encodeFile(TILE_LAYOUT, line, { ...tile, stepped }, prefix)
}

/**
 * The file of a tile with what the bakes make of it, from `file`, its file with none of it, and the
 * bytes of its line, of each section and of each layer of vectors: what `encodeTile` gives for the tile
 * whole. The water's floors (`floors`, by water index) and the counts go on its line and the farms and
 * lamps after the rest, whose sections stand as they are packed.
 */
export const completeTile = (
  file: Uint8Array,
  floors: ReadonlyArray<ReadonlyArray<number>>,
  placed: Placed,
): { readonly file: Uint8Array; readonly sizes: Readonly<Record<string, number>> } => {
  const read = lineAt(file, "a tile file"),
    line = read.line as TileJson,
    { water } = line.vectors
  const vectors = {
      ...line.vectors,
      water: {
        ...water,
        items: water.items.map((w, k) => ({ ...w, floor: floors[water.ids[k]!] ?? [] })),
      },
    },
    complete: TileJson = {
      ...line,
      farms: placed.farms.length,
      lamps: placed.lamps.items.length,
      vectors,
    },
    packed = encodeFile(
      PLACED,
      complete,
      placed,
      `tile ${line.i}_${line.j} `,
      file.subarray(read.at),
    )
  return {
    file: packed.file,
    sizes: { ...sizesOf(TILE_LAYOUT, complete, packed.sizes["json"]!), ...vectorSizes(vectors) },
  }
}

/** What `TILE_LAYOUT`'s sections decode to, with the walls and the trees placed (`placeWalls`, `placeTrees`). */
type TileValues = Omit<
  ReturnType<typeof decodeFile<TileJson, typeof TILE_LAYOUT>>["values"],
  "trees" | "wallSteps"
> & {
  readonly trees: Float64Array
}

/** A tile from its JSON line and its sections' values: what `decodeTile` and the reader of the version before (src/tools/map-upgrade.ts) give. */
export const tileOf = (line: TileJson, values: TileValues): TileData => ({
  hash: line.hash,
  i: line.i,
  j: line.j,
  heights: values.heightmap,
  walls: {
    flat: values.walls,
    flags: values.wallFlags,
    levels: values.wallLevels,
    ids: values.wallIds,
  },
  trees: values.trees,
  ids: values.ids,
  cover: values.cover,
  forest: values.forest,
  vectors: values.coordinates,
  farms: farmsOf(values.farmBuildings, values.farmFlags),
  lamps: { ids: Array.from(values.lampIds), items: lampsOf(values.lamps, values.lampKinds) },
})

/** A tile from its gunzipped file. */
export const decodeTile = (file: Uint8Array): TileData => {
  const { line, values } = decodeFile<TileJson, typeof TILE_LAYOUT>(
    file,
    TILE_LAYOUT,
    "a tile file",
  )
  return tileOf(line, {
    ...values,
    walls: placeWalls(values.wallSteps, values.walls, values.coordinates),
    trees: placeTrees(values.ids, values.trees),
  })
}

/**
 * A tile from its gunzipped file, each layer decoded when it is read, and again at each read: for a
 * reader that takes a layer or two of it (the full map's detail its vectors, a join of the whole map
 * its roads), which leaves the others packed.
 */
export const openTile = (file: Uint8Array): TileData => {
  const { line, section } = openFile<TileJson, typeof TILE_LAYOUT>(file, TILE_LAYOUT, "a tile file")
  return {
    hash: line.hash,
    i: line.i,
    j: line.j,
    get heights() {
      return section("heightmap")
    },
    get walls() {
      return {
        flat: placeWalls(section("wallSteps"), section("walls"), section("coordinates")),
        flags: section("wallFlags"),
        levels: section("wallLevels"),
        ids: section("wallIds"),
      }
    },
    get trees() {
      return placeTrees(section("ids"), section("trees"))
    },
    get ids() {
      return section("ids")
    },
    get cover() {
      return section("cover")
    },
    get forest() {
      return section("forest")
    },
    get vectors() {
      return section("coordinates")
    },
    get farms() {
      return farmsOf(section("farmBuildings"), section("farmFlags"))
    },
    get lamps() {
      return {
        ids: Array.from(section("lampIds")),
        items: lampsOf(section("lamps"), section("lampKinds")),
      }
    },
  }
}

const utf8 = new TextEncoder()

/** The bytes in a tile file before gzip of each layer of `vectors`, its line's: its JSON there (UTF-8) and its coordinates, 4 bytes each. */
const vectorSizes = (vectors: VectorsWith<number>): Record<VectorLayer, number> => {
  const bytes = { roads: 0, buildings: 0, water: 0, areas: 0, barriers: 0 }
  mapXy(vectors, (vertices, layer) => {
    bytes[layer] += COORDINATES.bytes * 2 * vertices
  })
  for (const name of VECTOR_LAYERS) bytes[name] += utf8.encode(JSON.stringify(vectors[name])).length
  return bytes
}
