/**
 * A decoded tile in the parts the tile worker (`src/tile-worker.ts`) posts and the page puts together
 * a slice at a time: `split` in the worker, `assembled` on the page, which gives what `decodeTile`
 * (`src/sim/map/format/tile-file.ts`) gives, value for value and key for key. A structured clone of the
 * vectors costs the page most of what decoding them does, as every feature is an object with arrays
 * of its own; so the dense layers and the vectors' coordinates cross as transferred arrays, and the
 * rest of each feature as JSON text, cut in chunks the page can parse one at a time.
 *
 * @module tile-parts
 */
import {
  decodeTile,
  type TileData,
  VECTOR_LAYERS,
  type VectorLayer,
} from "./sim/map/format/tile-file.ts"

/** A tile's parts, as `split` makes them. */
export interface TileParts {
  /** All of the tile but its vectors. */
  readonly rest: Omit<TileData, "vectors">
  /** Per layer of `VECTOR_LAYERS`, its features' indices in the whole map's list. */
  readonly ids: ReadonlyArray<Int32Array>
  /** The features' xy arrays, one after another. */
  readonly xy: Float64Array
  /** The features in order, as JSON arrays of one layer each, a value count in place of each xy array. */
  readonly chunks: ReadonlyArray<{ readonly layer: VectorLayer; readonly json: string }>
}

/** A feature of any layer whose xy arrays are `P`s: a road's, a river's and a barrier's `pts`, a building's `outer` and `holes`, an area's `rings`. */
interface Feature<P> {
  readonly pts?: P
  readonly outer?: P
  readonly holes?: ReadonlyArray<P>
  readonly rings?: ReadonlyArray<P>
}

/**
 * `items` through `make`, as an array with no holes to the engine: one `map` makes counts as having
 * some, and code that reads both kinds is slower.
 */
const packed = <A, B>(items: ReadonlyArray<A>, make: (a: A) => B): Array<B> => {
  const out: Array<B> = []
  for (const item of items) out.push(make(item))
  return out.slice()
}

/**
 * `feature` with each of its xy arrays what `xy` makes of it, a building's outer ring before its holes:
 * its keys in their order, and an object made as `decodeTile` makes its own, so that the engine gives
 * the two the same shape and code that reads both stays as fast.
 */
const eachXy = <A, B>(feature: Feature<A>, xy: (a: A) => B): Feature<B> => {
  if (feature.pts !== undefined) return { ...feature, pts: xy(feature.pts) } as Feature<B>
  if (feature.rings !== undefined)
    return { ...feature, rings: packed(feature.rings, xy) } as Feature<B>
  const { holes, ...f } = feature
  return {
    ...f,
    outer: xy(f.outer!),
    ...(holes === undefined ? {} : { holes: packed(holes, xy) }),
  } as Feature<B>
}

/** How much a chunk holds, in coordinates: about 0.1 ms of the page's work each on a laptop. A feature counts as `FEATURE` of them besides its own. */
const CHUNK = 6000
const FEATURE = 12

/** The tile of gunzipped `file` in parts, and the buffers in them to transfer; throws as `decodeTile` does. */
export const split = (
  file: Uint8Array,
): { readonly parts: TileParts; readonly transfer: ReadonlyArray<ArrayBufferLike> } => {
  const { vectors, ...rest } = decodeTile(file)
  const all: Array<number> = []
  const chunks: Array<{ layer: VectorLayer; json: string }> = []
  const count = (xy: ReadonlyArray<number>): number => {
    for (const v of xy) all.push(v)
    return xy.length
  }
  for (const layer of VECTOR_LAYERS) {
    let features: Array<Feature<number>> = [],
      from = all.length
    const cut = () => {
      if (features.length > 0) chunks.push({ layer, json: JSON.stringify(features) })
      features = []
      from = all.length
    }
    for (const feature of vectors[layer].items as ReadonlyArray<Feature<ReadonlyArray<number>>>) {
      features.push(eachXy(feature, count))
      if (all.length - from + FEATURE * features.length > CHUNK) cut()
    }
    cut()
  }
  const ids = VECTOR_LAYERS.map((layer) => Int32Array.from(vectors[layer].ids)),
    xy = Float64Array.from(all)
  const arrays = [
    rest.heights,
    ...Object.values(rest.walls),
    ...Object.values(rest.wallIds),
    ...Object.values(rest.wallLevels),
    rest.trees,
    rest.ids,
    rest.cover,
    rest.forest,
    ...ids,
    xy,
  ]
  return { parts: { rest, ids, xy, chunks }, transfer: arrays.map((array) => array.buffer) }
}

/** The tile of `parts`: a step for each of its chunks. */
export function* assembled({ rest, ids, xy, chunks }: TileParts): Generator<void, TileData> {
  let at = 0
  const take = (n: number): ReadonlyArray<number> => {
    const out: Array<number> = []
    for (const stop = at + n; at < stop; at++) out.push(xy[at]!)
    // of its length, as `decodeTile` gives it: a pushed array keeps up to half its length again spare
    return out.slice()
  }
  const layerAt = (k: number) => ({ ids: Array.from(ids[k]!), items: [] as unknown[] })
  const vectors: Record<VectorLayer, ReturnType<typeof layerAt>> = {
    roads: layerAt(0),
    buildings: layerAt(1),
    water: layerAt(2),
    areas: layerAt(3),
    barriers: layerAt(4),
  }
  for (const { layer, json } of chunks) {
    for (const feature of JSON.parse(json) as Array<Feature<number>>)
      vectors[layer].items.push(eachXy(feature, take))
    yield
  }
  // Literals with `decodeTile`'s keys in its order, not the clone's own objects: one shape for the tiles of both.
  const { hash, i, j, heights, walls, wallIds, wallLevels, trees, cover, forest } = rest
  return {
    hash,
    i,
    j,
    heights,
    walls: { walk: walls.walk, shore: walls.shore, drive: walls.drive },
    wallIds: { walk: wallIds.walk, shore: wallIds.shore, drive: wallIds.drive },
    wallLevels: { walk: wallLevels.walk, drive: wallLevels.drive },
    trees,
    ids: rest.ids,
    cover,
    forest,
    vectors: vectors as unknown as TileData["vectors"],
    farms: rest.farms.map(({ building, rural, pen }) => ({ building, rural, pen })),
    lamps: {
      ids: Array.from(Int32Array.from(rest.lamps.ids)),
      items: rest.lamps.items.map(({ x, y, nx, ny, kind, z }) => ({ x, y, nx, ny, kind, z })),
    },
  }
}
