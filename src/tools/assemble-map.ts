// The built map put together: every layer whole as the phases before it made them, its buildings
// classed and its land cover and forest types rasterised a tile at a time as the cut asks for them
// (tile-map.ts).
import { MAP_VERSION } from "../sim/map/format/sections.ts"
import { coverBlocks } from "../sim/map/raster.ts"
import type { Sources } from "./build-sources.ts"
import type { Terrain } from "./build-terrain.ts"
import type { buildWorld } from "./build-world.ts"
import { placesOf } from "./building-place.ts"
import { classify, type Piece } from "./building-types.ts"
import { collect } from "./collect.ts"
import type { RoadF } from "./features.ts"
import { forestBlocks } from "./forest-types.ts"
import { BOUNDS, M_PER_DEG, ORIGIN, r1 } from "./geometry.ts"
import { OUTLINE } from "./play-area.ts"
import { REGION } from "./region.ts"
import { type BuiltMap } from "./tile-map.ts"
import { treeCorner } from "./trees.ts"

/** Surveyed eave over a building's lowest ground, m, outside which the eave is a survey slip. */
const EAVE = { min: 1.5, max: 45 }

/** The map as built: every layer whole, but the land cover and the forest types, which the cut rasterises tile by tile. */
export const assembleMap = (
  src: Sources,
  terrain: Terrain,
  water: Awaited<Terrain["water"]>,
  world: Awaited<ReturnType<typeof buildWorld>>,
): BuiltMap => {
  const { roads, buildings, areas, barriers, pois, busStops, lifts, districts, forestTypes } = src
  const { grid, roadLines, railLines } = terrain
  const { verges, kinds, floors, supports } = world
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
    ...(supports.roads.has(i) ? { supports: supports.roads.get(i)! } : {}),
    ...roadLines[i]!,
  })
  /** The buildings with their walls' surveyed height over their floors, where the eave gives a plausible one, else the one their source gives. */
  const standing = buildings.map((b, i): Piece => {
    const rise = b.eave === undefined ? Number.NaN : b.eave - floors[i]!
    return rise >= EAVE.min && rise <= EAVE.max ? { ...b, height: rise } : b
  })
  const classed = classify(standing, roads, placesOf(src))
  // The classing's indexes, before the map's own copies are made.
  collect()
  const map: Omit<BuiltMap, "cover" | "forest"> = {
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
    buildings: classed.map(({ h, ...typed }, i) => {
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
    water,
    rail: railLines.map(({ r, pts, z }, i) => ({
      id: r.id,
      ...(kinds[i] === undefined ? {} : { kind: kinds[i] }),
      ...(r.bridge ? { bridge: true } : {}),
      ...(r.tunnel ? { tunnel: true } : {}),
      pts,
      z,
      ...(supports.rail.get(i) === undefined ? {} : { supports: supports.rail.get(i)! }),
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
  return {
    ...map,
    cover: coverBlocks(map),
    forest: forestBlocks(map.heightmap, forestTypes.ed2025, forestTypes.ed2010),
  }
}
