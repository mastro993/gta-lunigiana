/**
 * Where the animals live, from the map: the farms (the buildings that stand on open, unpaved land), which of them are
 * rural, and the ground checks the animal spawns run (indoors, pasture, open ground, a spot off a wall). The farms are
 * baked into the tiles that hold them (`bakeFarms`, `TileData.farms`: the build keeps each one's building and flags, the
 * centre is worked out from the building where the tile's farms are first read) and gridded by tile on first use; the checks
 * read the buildings of the tiles round them (`buildingsIn`, `buildingAt`), in the whole map's order: static data shared
 * by every runtime, never written after.
 *
 * @module population/farms
 */
import { Ops, type Random } from "@typeonce/ritmo-math"

import { pointInRing, segDist2 } from "../collide.ts"
import { distanceToEdge, edgeIndex } from "../edges.ts"
import { buildingCentre } from "../map/building-centre.ts"
import { type Cover, coverAt } from "../map/cover.ts"
import type { Layer } from "../map/format/tile-file.ts"
import { ANCHOR, type Building, type FarmEntry, graph, heightAt, MAP } from "../map/index.ts"
import { type CellGrid, cellBox, cellGrid, queryCells } from "../map/lattice.ts"
import { derived, eachTile, type Tile } from "../map/tiles.ts"
import { buildingAt, buildingsIn } from "../map/vectors.ts"
import { residentsNear } from "./density.ts"

/** The buildings a farm can be: a farmhouse, its barn, shed, farm building or silo. */
const FARM_KINDS: ReadonlySet<string> = new Set(["house", "barn", "shed", "farm_auxiliary", "silo"])
/** The farm buildings pigs are kept by: a barn, a shed, a farm building (or any farm building on a farmyard). */
const PEN_KINDS: ReadonlySet<string> = new Set(["barn", "shed", "farm_auxiliary"])
/** Open, unpaved land, its fields and groves: a farm stands on it, free dogs and pigs are put on it. Paved and residential cover are the villages. */
const OPEN: ReadonlySet<Cover> = new Set([
  "meadow",
  "grassland",
  "piste",
  "farmland",
  "farmyard",
  "vineyard",
  "olive",
])
/** Where cows graze: open land but the farmyard, the vineyards and the olive groves. */
const PASTURE: ReadonlySet<Cover> = new Set(["meadow", "grassland", "piste", "farmland"])
/** A place with fewer residents than this within `RURAL_REACH` m is rural: cows and pigs are kept only there (TUNED). */
export const RURAL = 60
/** The reach of the residents count that tells rural from village, m. */
export const RURAL_REACH = 140
/** A herd grazes at least this far from any building and from any road's edge, and at most this far from a rural farm, m. */
const PASTURE_ROOM = { building: 15, road: 5, farm: 250 } as const
/** Steepest ground (rise over run) a herd or pen is put on: 0.47 is 25°, steep for a pasture (TUNED). */
const STEEPEST = 0.47

/** A farm: the building (index into the whole map's buildings: `farmBuilding` reads it), its centre, whether it is rural, and whether pigs are kept by it. */
export interface Farm {
  readonly building: number
  readonly x: number
  readonly y: number
  readonly rural: boolean
  readonly pen: boolean
}

/** Grid cell of the farm lookup, m. */
const FARM_CELL = 64

/**
 * The farms among `buildings` (each with its index in the whole map's list, ascending: the whole map's at the build) for
 * the tiles (`TileData.farms`): the farm kinds of building standing on open land (the land cover at its centre), rural
 * where fewer than `RURAL` people live within `RURAL_REACH` m. It reads the land cover under every building, so the build
 * bakes it; `bake.map-test.ts` checks it is current (`bake.test.ts` the farms by Monzone).
 */
export const bakeFarms = ({ ids, items }: Layer<Building>): Array<FarmEntry> =>
  items.flatMap((b, k) => {
    if (!FARM_KINDS.has(b.kind) || b.ruins === true) return []
    const { x, y } = buildingCentre(b)
    const cover = coverAt(x, y)
    if (!OPEN.has(cover)) return []
    return [
      {
        building: ids[k]!,
        rural: residentsNear(x, y, RURAL_REACH) < RURAL,
        pen: PEN_KINDS.has(b.kind) || cover === "farmyard",
      },
    ]
  })

/** One tile's farms: each with its centre, and their grid on the lattice of `FARM_CELL` m cells from `ANCHOR`. */
interface TileFarms {
  readonly list: ReadonlyArray<Farm>
  readonly grid: CellGrid
}

/**
 * A tile's farms, worked out on first use: each centre is `buildingCentre` of its building, which
 * the tile holds (a farm lies in the tile that holds its centre, and a tile holds every building
 * that reaches it), and each farm's id on the grid is its building's index, which ascends with the
 * farm's in the whole map's list.
 */
const farmsOf = derived((tile: Tile): TileFarms => {
  const { ids, items } = tile.vectors.buildings
  let at = 0
  const list = tile.data.farms.map((farm): Farm => {
    while (ids[at] !== undefined && ids[at]! < farm.building) at++
    if (ids[at] !== farm.building)
      throw new Error(`map: farm building ${farm.building} is not in the tile that holds the farm`)
    return { ...farm, ...buildingCentre(items[at]!) }
  })
  return {
    list,
    grid: cellGrid(
      list.length,
      (k) => [list[k]!.x, list[k]!.y, list[k]!.x, list[k]!.y],
      list.map((f) => f.building),
      ANCHOR,
      FARM_CELL,
    ),
  }
})

/** The edges farms keep no herd off: roads in tunnels run under the fields, so they are left out. Built on first use. */
let roadsBuilt: ReturnType<typeof edgeIndex> | undefined
const roads = () =>
  (roadsBuilt ??= edgeIndex(
    Array.from({ length: graph.edgeCount }, (_, k) => k).filter(
      (k) => MAP.roads[graph.edgeRoad(k)]!.tunnel !== true,
    ),
  ))

/** Builds the road index `pasture` reads now, so that no step of play pays for it: the browser host calls it while the start's tiles download (`src/boot.ts`). */
export const readyPastures = (): void => {
  roads()
}

/**
 * The farms whose centre is within `r` m of (x, y), in a fixed order: the cells of the lattice
 * south to north and west to east, each cell's farms in the whole map's order. It reads the tiles
 * its cells reach.
 */
export const farmsNear = (x: number, y: number, r: number): Array<Farm> => {
  const found: Array<Farm> = [],
    held: Array<TileFarms> = []
  const [x0, y0, x1, y1] = cellBox(ANCHOR, FARM_CELL, x - r, y - r, x + r, y + r)
  eachTile(x0, y0, x1, y1, (tile) => held.push(farmsOf(tile)))
  queryCells(
    held.map((h) => h.grid),
    ANCHOR,
    FARM_CELL,
    x - r,
    y - r,
    x + r,
    y + r,
    (g, k) => {
      const f = held[g]!.list[k]!
      if ((f.x - x) ** 2 + (f.y - y) ** 2 <= r * r) found.push(f)
    },
  )
  return found
}

/** The building farm `farm` is, read at its centre. */
export const farmBuilding = (farm: Farm): Building => buildingAt(farm.building, farm.x, farm.y)

/** Whether (x, y) is inside a building (not in a courtyard). */
export const indoors = (x: number, y: number): boolean => {
  let inside = false
  buildingsIn(x, y, x, y, (_, { outer, holes }) => {
    inside ||= pointInRing(x, y, outer) && !(holes ?? []).some((h) => pointInRing(x, y, h))
  })
  return inside
}

/** The buildings (ruins left out) whose bounding box comes within `r` m of (x, y), in the whole map's order (`buildingsIn`). */
export const buildingsNear = (x: number, y: number, r: number): Array<Building> => {
  const found: Array<Building> = []
  buildingsIn(x - r, y - r, x + r, y + r, (_, building, [x0, y0, x1, y1]) => {
    if (
      building.ruins !== true &&
      Math.max(x0 - x, 0, x - x1) ** 2 + Math.max(y0 - y, 0, y - y1) ** 2 <= r * r
    )
      found.push(building)
  })
  return found
}

/** Whether a building's walls come within `d` m of (x, y), or it stands on it. */
const nearBuilding = (x: number, y: number, d: number): boolean => {
  let near = false
  buildingsIn(x - d, y - d, x + d, y + d, (_, { outer }, [x0, y0, x1, y1]) => {
    if (near) return
    if (Math.max(x0 - x, 0, x - x1) ** 2 + Math.max(y0 - y, 0, y - y1) ** 2 > d * d) return
    for (let k = 0, n = outer.length; k < n && !near; k += 2) {
      near =
        segDist2(x, y, outer[k]!, outer[k + 1]!, outer[(k + 2) % n]!, outer[(k + 3) % n]!).d2 <=
        d * d
    }
    near ||= pointInRing(x, y, outer)
  })
  return near
}

/** The steepness (rise over run) of the terrain at (x, y), from its height 2 m either way. */
const slopeAt = (x: number, y: number): number =>
  Ops.hypot(heightAt(x + 2, y) - heightAt(x - 2, y), heightAt(x, y + 2) - heightAt(x, y - 2)) / 4

/** Whether (x, y) is open, unpaved land outdoors, not too steep: where a free dog or a pig may stand. */
export const openGround = (x: number, y: number): boolean =>
  OPEN.has(coverAt(x, y)) && slopeAt(x, y) <= STEEPEST && !indoors(x, y)

/**
 * Whether (x, y) is a pasture for a herd: meadow, grassland, a ski piste or farmland, not too steep, `PASTURE_ROOM` clear of buildings
 * and roads, near a rural farm.
 */
export const pasture = (x: number, y: number): boolean => {
  if (
    !PASTURE.has(coverAt(x, y)) ||
    slopeAt(x, y) > STEEPEST ||
    nearBuilding(x, y, PASTURE_ROOM.building)
  )
    return false
  const road = roads().nearest(x, y)
  if (distanceToEdge(road, x, y) - MAP.roads[graph.edgeRoad(road)]!.w / 2 < PASTURE_ROOM.road)
    return false
  return farmsNear(x, y, PASTURE_ROOM.farm).some((f) => f.rural)
}

/** Whether (x, y) is grass a cow of the herd can stand on: pasture cover, not too steep, outdoors. */
export const grazing = (x: number, y: number): boolean =>
  PASTURE.has(coverAt(x, y)) && slopeAt(x, y) <= STEEPEST && !indoors(x, y)

/** A point `distance` m out from a random spot on the outside of `building`'s walls (a wall picked by its length). */
export const offWall = (
  { outer }: Building,
  distance: number,
  random: Random.Random,
): { readonly x: number; readonly y: number } => {
  const n = outer.length
  // The ring's turning sense: counter-clockwise rings have the outside on the right of each wall.
  let twice = 0
  for (let k = 0; k < n; k += 2)
    twice += outer[k]! * outer[(k + 3) % n]! - outer[(k + 2) % n]! * outer[k + 1]!
  const out = twice > 0 ? 1 : -1
  const walls = Array.from({ length: n / 2 }, (_, w) => 2 * w)
  const k =
    random.weighted(walls, (w) =>
      Ops.hypot(outer[(w + 2) % n]! - outer[w]!, outer[(w + 3) % n]! - outer[w + 1]!),
    ) ?? 0
  const ax = outer[k]!,
    ay = outer[k + 1]!,
    ex = outer[(k + 2) % n]! - ax,
    ey = outer[(k + 3) % n]! - ay
  const length = Math.max(Ops.hypot(ex, ey), 1e-9),
    t = random.next()
  return {
    x: ax + ex * t + (out * ey * distance) / length,
    y: ay + ey * t - (out * ex * distance) / length,
  }
}
