// The map build's last phase: the built map put together and its land cover rasterised, then cut
// into its tiles once; the tables baked from it by the game's own code (bake.ts) reading the tiles
// through a store that keeps only a few decoded; then the files stamped with the build hash, and
// gzipped and written a few at a time on libuv's threads.
import { mkdirSync, rmSync } from "node:fs"
import { writeFile } from "node:fs/promises"
import { join } from "node:path"
import { promisify } from "node:util"
import { gzip } from "node:zlib"

import { encodeMap } from "../sim/map/format/global-file.ts"
import { MAP_VERSION } from "../sim/map/format/sections.ts"
import { coverBlocks } from "../sim/map/raster.ts"
import { provideMap, setTileSource } from "../sim/map/source.ts"
import type { Sources } from "./build-sources.ts"
import type { Terrain } from "./build-terrain.ts"
import type { buildWorld } from "./build-world.ts"
import { placesOf } from "./building-place.ts"
import { classify, type Piece } from "./building-types.ts"
import type { RoadF } from "./features.ts"
import { BOUNDS, M_PER_DEG, ORIGIN, r1 } from "./geometry.ts"
import { OUTLINE } from "./play-area.ts"
import { REGION } from "./region.ts"
import { stampMap } from "./stamp-map.ts"
import { type BuiltMap, type MapCut } from "./tile-map.ts"
import { treeCorner } from "./trees.ts"

/** Surveyed eave over a building's lowest ground, m, outside which the eave is a survey slip. */
const EAVE = { min: 1.5, max: 45 }

/** The map as built: every layer whole, but the land cover, which the cut rasterises tile by tile. */
export const assembleMap = (
  src: Sources,
  terrain: Terrain,
  world: ReturnType<typeof buildWorld>,
): BuiltMap => {
  const { roads, buildings, areas, barriers, pois, busStops, lifts, districts } = src
  const { grid, roadLines, railLines } = terrain
  const { verges, kinds, floors } = world
  const roadOut = (r: RoadF, i: number) => ({
    id: r.id,
    cls: r.cls,
    ...(r.name === undefined ? {} : { name: r.name }),
    ...(r.ref === undefined ? {} : { ref: r.ref }),
    w: r.w,
    surface: r.surface,
    ...(r.oneway ? { oneway: true } : {}),
    ...(r.ramp ? { ramp: true } : {}),
    ...(r.bridge ? { bridge: true } : {}),
    ...(r.tunnel ? { tunnel: true } : {}),
    ...(r.passage ? { passage: true } : {}),
    ...(r.layer === undefined ? {} : { layer: r.layer }),
    ...(r.maxheight === undefined ? {} : { maxheight: r.maxheight }),
    ...(verges.has(i) ? { verge: verges.get(i)! } : {}),
    ...roadLines[i]!,
  })
  /** The buildings with their walls' surveyed height over their floors, where the eave gives a plausible one, else the one their source gives. */
  const standing = buildings.map((b, i): Piece => {
    const rise = b.eave === undefined ? Number.NaN : b.eave - floors[i]!
    return rise >= EAVE.min && rise <= EAVE.max ? { ...b, height: rise } : b
  })
  const map: Omit<BuiltMap, "cover"> = {
    version: MAP_VERSION,
    origin: ORIGIN,
    mPerDeg: M_PER_DEG,
    bounds: BOUNDS,
    outline: OUTLINE,
    tiles: REGION.tiles,
    heightmap: {
      cell: grid.cell,
      cols: grid.cols,
      rows: grid.rows,
      x0: grid.x0,
      y0: grid.y0,
      // The lookups' anchor, named only where it is not the first node (`anchorOf`).
      ...(grid.ax === grid.x0 && grid.ay === grid.y0 ? {} : { ax: grid.ax, ay: grid.ay }),
      data: grid.dm,
    },
    roads: roads.map(roadOut),
    buildings: classify(standing, roads, placesOf(src)).map(({ h, ...typed }, i) => {
      const { id, name, outer, holes } = buildings[i]!
      return {
        id,
        ...(name === undefined ? {} : { name }),
        ...typed,
        h: r1(h),
        z0: r1(floors[i]!),
        outer,
        ...(holes ? { holes } : {}),
      }
    }),
    water: terrain.water,
    rail: railLines.map(({ r, pts, z }, i) => ({
      id: r.id,
      ...(kinds[i] === undefined ? {} : { kind: kinds[i] }),
      ...(r.bridge ? { bridge: true } : {}),
      ...(r.tunnel ? { tunnel: true } : {}),
      pts,
      z,
    })),
    railway: world.railway,
    areas,
    barriers,
    pois,
    busStops,
    lifts,
    districts: districts.map((district) => {
      const { place: _, ...d } = district
      return d
    }),
    graph: world.graph,
    walls: world.walls,
    trees: world.trees,
    treeCorner: treeCorner(REGION),
    spawns: world.spawns,
  }
  // Rasterised a tile at a time, as the cut asks for it.
  return { ...map, cover: coverBlocks(map) }
}

/** Decoded tiles the bake keeps at once: past them the first read goes, and is read again if needed. */
const RESIDENT = 16

/**
 * Files gzipped at once: twice libuv's 4 threads, so each has the next file ready, and few enough
 * that the stamped copies in flight stay a handful of tiles.
 */
const IN_FLIGHT = 8

const gzipAsync = promisify(gzip)

/**
 * Gzips each of `files` at level 9 on libuv's threads, `IN_FLIGHT` at a time, pulling the next
 * from the iterable only when one is done, and writes it to its path; resolves to each one's
 * gzipped size, in order. The bytes are those gzipSync writes: only the wall clock changes.
 */
export const writeGzipped = async (
  files: Iterable<readonly [string, Uint8Array]>,
): Promise<Array<number>> => {
  const sizes: Array<number> = [],
    next = files[Symbol.iterator]()
  let count = 0
  const lane = async () => {
    for (let r = next.next(); r.done !== true; r = next.next()) {
      const k = count++,
        [file, data] = r.value
      const gz = await gzipAsync(data, { level: 9 })
      await writeFile(file, gz)
      sizes[k] = gz.length
    }
  }
  await Promise.all(Array.from({ length: IN_FLIGHT }, lane))
  return sizes
}

/**
 * Bakes the tables of `cut` (the game's own code on the map cut without them), then writes the
 * global file `out` and the tiles into `dir`, stamped and gzipped a few at a time. Returns the
 * stamped global map, the bytes written and the largest tile, and the bytes of each part before
 * gzip.
 */
export const writeMap = async (
  cut: MapCut,
  out: string,
  dir: string,
  lap: (label: string) => void,
) => {
  provideMap(encodeMap({ ...cut.global(), hash: "" }).file)
  const { dropTile } = await import("../sim/map/tiles.ts")
  const resident: Array<string> = []
  // Each tile made as the bake asks for it, with no floors yet (the bake makes them)
  setTileSource((key) => {
    resident.push(key)
    if (resident.length > RESIDENT) dropTile(resident.shift()!)
    return cut.tile(key)
  })
  const { bake } = await import("./bake.ts")
  const bakes = bake(cut.whole)
  setTileSource(undefined)
  for (const key of resident) dropTile(key)
  lap("bake")
  const { files, sizes: vectorSizes, placed } = cut.tiles(bakes)
  const stamped = stampMap(cut.global(bakes), files.values())
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(dir, { recursive: true })
  let json = 0,
    all = 0
  const [global, ...tiles] = await writeGzipped(
    (function* () {
      yield [out, stamped.file] as const
      for (const [key, file] of files) {
        const tile = stamped.tile(file)
        json += tile.indexOf(10) + 1
        all += tile.length
        yield [join(dir, `${key}.bin`), tile] as const
      }
    })(),
  )
  lap("write")
  // the cut packed the dense layers with no vectors and no farms or lamps: the coordinates are what the files hold past them and the lines
  const placedBytes = Object.values(placed).reduce((sum, n) => sum + n, 0)
  const dense = Object.entries(cut.sizes).reduce(
    (sum, [part, n]) => sum + (part === "json" ? 0 : n),
    0,
  )
  const sizes: Record<string, number> = {}
  for (const [part, n] of Object.entries(stamped.sizes)) sizes[`global ${part}`] = n
  for (const [part, n] of Object.entries(cut.sizes))
    sizes[`tile ${part}`] =
      part === "json" ? json : part === "coordinates" ? all - json - dense - placedBytes : n
  for (const [layer, n] of Object.entries(vectorSizes)) sizes[`tile ${layer}`] = n
  for (const [section, n] of Object.entries(placed)) sizes[`tile ${section}`] = n
  return {
    global: stamped.global,
    tiles: files.size,
    bytes: tiles.reduce((sum, n) => sum + n, global!),
    largest: Math.max(...tiles),
    sizes,
  }
}
