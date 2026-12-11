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
import {
  FARM_FLAGS,
  farmsOf,
  fromWords,
  LAMP_FIELDS,
  LAMP_KINDS,
  LAMP_WORDS,
  lampsOf,
  toWords,
} from "./baked-tables.ts"
import {
  concat,
  decodeFile,
  decodeHead,
  encodeFile,
  fromRowDeltas,
  type Layout,
  lineOf,
  MAP_VERSION,
  onGrid,
  relined,
  rowDeltas,
  type Section,
} from "./sections.ts"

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

/** A tile file's JSON line: the build it belongs to, which tile it is, how many walls, trees, farms, lamps and vector coordinates its sections hold, and its vectors, each xy array's vertex count in its place. */
interface TileJson {
  readonly version: number
  /** `MonzoneMap.hash` of the build that wrote it: a tile from another build is refused. */
  readonly hash: string
  readonly i: number
  readonly j: number
  readonly walls: { readonly walk: number; readonly shore: number; readonly drive: number }
  readonly trees: number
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
  /** Flat (ax, ay, bx, by) segments, m, each in the tile holding its midpoint, in the whole map's order. */
  readonly walls: {
    readonly walk: Float64Array
    readonly shore: Float64Array
    readonly drive: Float64Array
  }
  /** Each wall's index in the whole map's list of its kind. */
  readonly wallIds: {
    readonly walk: Int32Array
    readonly shore: Int32Array
    readonly drive: Int32Array
  }
  /** Each walk and drive wall's level, m a.s.l. (a bridge's parapet's: its deck's top), NaN for one that stands at every level; the shore's have none. */
  readonly wallLevels: { readonly walk: Float64Array; readonly drive: Float64Array }
  /** Flat (x, y, scale) triples of the trees standing in the tile, in the whole map's order. */
  readonly trees: Float64Array
  /** Each tree's id (its lattice cell's number, or its bank cell's past them; src/tools/trees.ts), ascending. */
  readonly ids: Int32Array
  /** `TILE_CELLS` × `TILE_CELLS` land-cover indices, row-major from the south-west cell (0 past the map's bounds, never read). */
  readonly cover: Uint8Array
  readonly vectors: TileVectors
  /** The farms whose building's centre is in the tile (`buildingCentre`), in the whole map's order: each one's building, which ascends with its index in the whole map's list. */
  readonly farms: ReadonlyArray<FarmEntry>
  /** The lamps standing in the tile, each with its index in the whole map's list (ascending). */
  readonly lamps: Layer<Lamp>
}

/** What a tile file is packed from: a decoded tile, its dense layers as any arrays of numbers. */
type TileInput = Omit<TileData, "heights" | "cover" | "wallLevels"> & {
  readonly heights: ArrayLike<number>
  readonly cover: ArrayLike<number>
  readonly wallLevels: { readonly walk: ArrayLike<number>; readonly drive: ArrayLike<number> }
}

/** A wall's level in a tile file where it has none, and stands at every level: below any ground (int16's least, decimetres). */
const NO_LEVEL = -32768

/** Where a tile's wall and vector coordinates count from, decimetres: 100 m south-west of its corner (outline walls stick out). */
const wallOrigin = (line: TileJson): { readonly x: number; readonly y: number } => ({
  x: Math.round(line.i * TILE * 10) - 1000,
  y: Math.round(line.j * TILE * 10) - 1000,
})

/** Where a tile's tree coordinates count from, whole metres (they are planted on whole metres): `wallOrigin` rounded down to the metre. */
const treeOrigin = (line: TileJson): { readonly x: number; readonly y: number } => {
  const o = wallOrigin(line)
  return { x: Math.floor(o.x / 10), y: Math.floor(o.y / 10) }
}

type WallKind = keyof TileData["walls"]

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

/** A kind's walls: (ax, ay, bx, by) in decimetres from `wallOrigin`, each delta from the previous x or y. */
const walls = (kind: WallKind): Section<TileInput, TileJson, Float64Array> => ({
  label: `${kind} walls`,
  bytes: 2,
  stride: 2,
  count: (line) => 4 * line.walls[kind],
  encode: (tile, line) => {
    const o = wallOrigin(line)
    return Array.from(tile.walls[kind], (v, k) => Math.round(v * 10) - (k % 2 === 0 ? o.x : o.y))
  },
  decode: (dm, line) => {
    const out = new Float64Array(dm.length),
      o = wallOrigin(line)
    for (let k = 0; k < dm.length; k++) out[k] = (dm[k]! + (k % 2 === 0 ? o.x : o.y)) / 10
    return out
  },
})

/** A kind's wall ids: each wall's index in the whole map's list of its kind (the broad phases answer in that order). */
const wallIds = (kind: WallKind): Section<TileInput, TileJson, Int32Array> => ({
  label: `${kind} wall ids`,
  bytes: 4,
  stride: 1,
  count: (line) => line.walls[kind],
  encode: (tile) => tile.wallIds[kind],
  decode: (ids) => ids,
})

/** A kind's wall levels (m a.s.l., NaN for none) in decimetres, `NO_LEVEL` for none: each must fit int16 above it, as the terrain does. */
const wallLevels = (
  kind: keyof TileData["wallLevels"],
): Section<TileInput, TileJson, Float64Array> => ({
  label: `${kind} wall levels`,
  bytes: 4,
  stride: 1,
  count: (line) => line.walls[kind],
  encode: (tile, _, what) =>
    Array.from(tile.wallLevels[kind], (v, k) => {
      if (Number.isNaN(v)) return NO_LEVEL
      const dm = Math.round(v * 10)
      if (dm <= NO_LEVEL || dm > 32767) throw new Error(`${what}: ${v} at ${k} does not fit int16`)
      return dm
    }),
  decode: (dm) => Float64Array.from(dm, (v) => (v === NO_LEVEL ? NaN : v / 10)),
})

/**
 * The sections a tile file ends with, which the bakes complete (`relineTile`): each farm's building
 * (its index in the whole map's list of buildings: they ascend with the farms), each farm's flags,
 * each lamp's id (its index in the whole map's list of lamps), its kind and its numbers. A tile
 * holds the farms whose centre and the lamps whose point it holds.
 */
const PLACED = {
  farmBuildings: {
    label: "farm buildings",
    bytes: 4,
    stride: 1,
    count: (line) => line.farms,
    encode: (tile) => tile.farms.map((f) => f.building),
    decode: (buildings) => buildings,
  },
  /** Each farm's `FARM_FLAGS`: 1 where it is rural, 2 where pigs are kept by it. */
  farmFlags: {
    label: "farm flags",
    bytes: 1,
    stride: null,
    count: (line) => line.farms,
    encode: (tile) =>
      tile.farms.map((f) => (f.rural ? FARM_FLAGS.rural : 0) | (f.pen ? FARM_FLAGS.pen : 0)),
    decode: (flags) => flags,
  },
  lampIds: {
    label: "lamp ids",
    bytes: 4,
    stride: 1,
    count: (line) => line.lamps,
    encode: (tile) => tile.lamps.ids,
    decode: (ids) => ids,
  },
  /** Each lamp's kind, its index in `LAMP_KINDS`. */
  lampKinds: {
    label: "lamp kinds",
    bytes: 1,
    stride: null,
    count: (line) => line.lamps,
    encode: (tile, _, what) =>
      tile.lamps.items.map(({ kind }, k) => {
        const index = LAMP_KINDS.indexOf(kind)
        if (index < 0) throw new Error(`${what}: ${kind} at ${k} is not ${LAMP_KINDS.join(" or ")}`)
        return index
      }),
    decode: (kinds) => kinds,
  },
  /** Every lamp's x, then every one's y, z, nx and ny (`LAMP_WORDS`), as `toWords`. */
  lamps: {
    label: "lamps",
    bytes: 4,
    stride: null,
    count: (line) => 2 * LAMP_FIELDS.length * line.lamps,
    encode: (tile, _, what) => {
      const n = tile.lamps.items.length,
        values = new Float64Array(LAMP_FIELDS.length * n)
      for (const field of LAMP_FIELDS)
        tile.lamps.items.forEach((lamp, k) => (values[LAMP_WORDS[field] * n + k] = lamp[field]))
      return toWords(values, what)
    },
    decode: fromWords,
  },
} satisfies Layout<Pick<TileInput, "farms" | "lamps">, TileJson>

/** The sections a tile file opens with, which `decodeTileVectors` reads alone: the vectors' coordinates. */
const VECTORS_HEAD = { coordinates: COORDINATES }

/** A tile file's sections, in file order (docs/map.md, "A tile"): `VECTORS_HEAD` first, so the vectors decode alone (`decodeTileVectors`). */
const TILE_LAYOUT = {
  ...VECTORS_HEAD,
  /** 501 × 501 nodes, each row delta-coded from its first node, then from the node to the south. */
  heightmap: {
    label: "heightmap",
    bytes: 2,
    stride: TILE_NODES,
    count: () => TILE_NODES * TILE_NODES,
    encode: (tile, _, what) => rowDeltas(tile.heights, TILE_NODES, what),
    decode: (deltas) => fromRowDeltas(deltas, TILE_NODES),
  },
  walk: walls("walk"),
  shore: walls("shore"),
  drive: walls("drive"),
  walkIds: wallIds("walk"),
  shoreIds: wallIds("shore"),
  driveIds: wallIds("drive"),
  /** (x, y) whole metres from `treeOrigin`, the scale in hundredths, each from the previous tree's. */
  trees: {
    label: "trees",
    bytes: 2,
    stride: 3,
    count: (line) => 3 * line.trees,
    encode: (tile, line) => {
      const o = treeOrigin(line)
      return Array.from(tile.trees, (v, k) => {
        const c = k % 3
        return c === 2 ? Math.round(v * 100) : v - (c === 0 ? o.x : o.y)
      })
    },
    decode: (w, line) => {
      const out = new Float64Array(w.length),
        o = treeOrigin(line)
      for (let k = 0; k < w.length; k++) {
        const c = k % 3
        out[k] = c === 2 ? w[k]! / 100 : w[k]! + (c === 0 ? o.x : o.y)
      }
      return out
    },
  },
  /** Each tree's id, ascending: its look's seed (its lattice cell's number, src/tools/trees.ts). */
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
    decode: (cover) => Uint8Array.from(cover),
  },
  walkLevels: wallLevels("walk"),
  driveLevels: wallLevels("drive"),
  ...PLACED,
} satisfies Layout<TileInput, TileJson>

/** The gunzipped tile file `decodeTile` reads back into `tile`, and the bytes of its line (`json`) and of each section. */
export const encodeTile = (
  tile: TileInput,
): { readonly file: Uint8Array; readonly sizes: Readonly<Record<string, number>> } => {
  const { hash, i, j, walls, trees, vectors, farms, lamps } = tile,
    prefix = `tile ${i}_${j} `
  const line: TileJson = {
    version: MAP_VERSION,
    hash,
    i,
    j,
    walls: {
      walk: walls.walk.length / 4,
      shore: walls.shore.length / 4,
      drive: walls.drive.length / 4,
    },
    trees: trees.length / 3,
    farms: farms.length,
    lamps: lamps.items.length,
    ...vectorsLine(vectors, `${prefix}coordinates`),
  }
  return encodeFile(TILE_LAYOUT, line, tile, prefix)
}

/** A tile from its gunzipped file. */
export const decodeTile = (file: Uint8Array): TileData => {
  const { line, values } = decodeFile<TileJson, typeof TILE_LAYOUT>(
    file,
    TILE_LAYOUT,
    "a tile file",
  )
  return {
    hash: line.hash,
    i: line.i,
    j: line.j,
    heights: values.heightmap,
    walls: { walk: values.walk, shore: values.shore, drive: values.drive },
    wallIds: { walk: values.walkIds, shore: values.shoreIds, drive: values.driveIds },
    wallLevels: { walk: values.walkLevels, drive: values.driveLevels },
    trees: values.trees,
    ids: values.ids,
    cover: values.cover,
    vectors: values.coordinates,
    farms: farmsOf(values.farmBuildings, values.farmFlags),
    lamps: { ids: Array.from(values.lampIds), items: lampsOf(values.lamps, values.lampKinds) },
  }
}

/** A tile's vectors alone from its gunzipped file, with which tile and build it is: its line and its coordinates read, its dense layers left unread. */
export const decodeTileVectors = (
  file: Uint8Array,
): Pick<TileData, "hash" | "i" | "j" | "vectors"> => {
  const { line, values } = decodeHead<TileJson, typeof VECTORS_HEAD>(
    file,
    VECTORS_HEAD,
    "a tile file",
  )
  return { hash: line.hash, i: line.i, j: line.j, vectors: values.coordinates }
}

/** The bytes of each section `PLACED` lays out in a file with `line`, by section name. */
const placedByName = (line: Pick<TileJson, "farms" | "lamps">): Record<string, number> =>
  Object.fromEntries(
    Object.entries(PLACED).map(([name, section]) => [
      name,
      section.bytes * section.count(line as TileJson),
    ]),
  )

/** Each of the farms' and lamps' sections' bytes in a tile file before gzip, by section name. */
export const placedSizes = (tile: Pick<TileData, "farms" | "lamps">): Record<string, number> =>
  placedByName({ farms: tile.farms.length, lamps: tile.lamps.items.length })

/** The bytes of the sections `PLACED` lays out in a file with `line`. */
const placedBytes = (line: TileJson): number =>
  Object.values(placedByName(line)).reduce((sum, n) => sum + n, 0)

/**
 * A tile file with its build hash, its vectors, or its farms and lamps (together) set, its dense
 * layers' sections unchanged: what `encodeTile` gives with them. New vectors write its line and
 * its coordinates again, new farms and lamps its line and its last sections; a hash alone, its line.
 */
export const relineTile = (
  file: Uint8Array,
  {
    vectors,
    farms,
    lamps,
    ...patch
  }: Partial<Pick<TileData, "hash" | "vectors" | "farms" | "lamps">>,
): Uint8Array => {
  if ((farms === undefined) !== (lamps === undefined))
    throw new Error("tile: the farms and the lamps are set together")
  if (vectors === undefined && farms === undefined) return relined(file, patch)
  const old = lineOf(file, "a tile file") as TileJson,
    prefix = `tile ${old.i}_${old.j} `,
    line: TileJson = {
      ...old,
      ...patch,
      ...(farms === undefined ? {} : { farms: farms.length, lamps: lamps!.items.length }),
      ...(vectors === undefined ? {} : vectorsLine(vectors, `${prefix}coordinates`)),
    },
    oldHead = file.indexOf(10) + 1 + COORDINATES.bytes * old.coordinates,
    middle = file.subarray(oldHead, file.length - placedBytes(old)),
    sectionsOf = (written: Uint8Array) => written.subarray(written.indexOf(10) + 1),
    head =
      vectors === undefined
        ? concat([
            utf8.encode(`${JSON.stringify(line)}\n`),
            file.subarray(file.indexOf(10) + 1, oldHead),
          ])
        : encodeFile(VECTORS_HEAD, line, { vectors }, prefix).file,
    tail =
      farms === undefined
        ? file.subarray(file.length - placedBytes(old))
        : sectionsOf(encodeFile(PLACED, line, { farms, lamps: lamps! }, prefix).file)
  return concat([head, middle, tail])
}

const utf8 = new TextEncoder()

/** Each layer of `vectors`' bytes in a tile file before gzip: its JSON on the line (UTF-8, a vertex count in place of each xy array) and its coordinates, 4 bytes each. */
export const vectorSizes = (vectors: TileVectors): Record<VectorLayer, number> => {
  const bytes = { roads: 0, buildings: 0, water: 0, areas: 0, barriers: 0 },
    counted = mapXy(vectors, (xy, layer) => {
      bytes[layer] += COORDINATES.bytes * xy.length
      return xy.length / 2
    })
  for (const name of VECTOR_LAYERS) bytes[name] += utf8.encode(JSON.stringify(counted[name])).length
  return bytes
}
