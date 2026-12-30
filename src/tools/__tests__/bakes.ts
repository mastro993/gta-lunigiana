// The checks bake.test.ts, bake.map-test.ts and the Cesena pair share: the baked tables of the map the sim has loaded are
// what the game's own code makes of it now (lanes, parking, the Carabinieri's cars, water beds, farms, lamps, the sky's place, the
// bells, and the copies of what the railway points at). Change that code or
// its tuning and the shipped maps are stale until `pnpm map` and `pnpm map --region cesena` bake them again.
import assert from "node:assert/strict"
import { fileURLToPath } from "node:url"

import type { Layer, TileData, TileVectors } from "../../sim/map/format/tile-file.ts"
import type { MonzoneMap } from "../../sim/map/index.ts"
import { MAP_URL } from "../../sim/map/source.ts"
import type { eachTile } from "../../sim/map/tiles.ts"
import type { bakeParked } from "../../sim/parking.ts"
import type { bakeFarms } from "../../sim/population/farms.ts"
import { placeFrom } from "../../sim/sky/place.ts"
import type { bedOf } from "../../sim/water/channel.ts"
import { BAKES, type Bakes, landings } from "../bake-landings.ts"
import { runBakes } from "../bake-pool.ts"
import { listedNodes } from "../grid-tiles.ts"
import { wholeMap } from "../map-file.ts"

/** As the map file holds it: JSON keeps no −0 and no undefined. */
const saved = (value: unknown): unknown => JSON.parse(JSON.stringify(value))

/**
 * The workers the bakes run on and node's flags for them, those build-map.ts gives them (its `FLAGS`): four without the flags
 * took bake.map-test.ts's processes to 9 to 14 GB, which with a slice of the ground's 5.8 GB beside them took down CI's
 * 16 GB runner; so they stand at 6 to 8 GB.
 */
const WORKERS = 3,
  FLAGS = ["--heap-growing-percent=20", "--max-semi-space-size=16"]

/** What to run to bake `map` again. */
const hintFor = (map: MonzoneMap) =>
  `run pnpm map${map.name === "monzone" ? "" : " --region cesena"}`

/**
 * Asserts `map`'s baked tables, the shipped map of region `region`, equal a fresh bake of it
 * (`runBakes`), each read at its landing in the registry (bake-landings.ts), and its place a fresh
 * fit over its listed tiles' nodes.
 */
export const assertBakesCurrent = async (map: MonzoneMap, region: string): Promise<void> => {
  const fresh = saved(
    await runBakes(
      fileURLToPath(new URL(`${map.name}.bin`, MAP_URL)),
      region,
      undefined,
      WORKERS,
      FLAGS,
    ),
  ) as Bakes
  // Read once the workers have ended, so it does not stand in memory beside them.
  const whole = wholeMap(map.name)
  const hint = hintFor(map)
  for (const { name, path, value } of landings((name) => fresh[name])) {
    let held: unknown = map
    for (const key of path) held = (held as Readonly<Record<string, unknown>>)[key]
    assert.deepEqual(
      value,
      saved(held),
      `MAP.${path.join(".")} (bake "${name}", src/tools/bake.ts): ${hint}`,
    )
  }
  assert.deepEqual(
    fresh.floors,
    saved(whole.water.map((w) => w.floor)),
    `${BAKES.floors.tiles} (bake "floors", src/tools/bake.ts): ${hint}`,
  )
  assert.deepEqual(
    fresh.farms,
    saved(whole.farms),
    `${BAKES.farms.tiles} (bake "farms", src/tools/bake.ts): ${hint}`,
  )
  assert.deepEqual(
    fresh.lamps,
    saved(whole.lamps),
    `${BAKES.lamps.tiles} (bake "lamps", src/tools/bake.ts): ${hint}`,
  )
  const { floor, downslope } = placeFrom(
    map.origin,
    whole.heightmap,
    listedNodes(whole.heightmap, map.tiles),
  )
  assert.deepEqual({ floor, downslope }, map.place, `MAP.place (src/sim/sky/place.ts): ${hint}`)
  // the copies of what the railway points at
  const { crossings, platforms, stations } = map.railway
  assert.deepEqual(
    map.derived.crossings,
    crossings.map((c) => ({ pts: whole.roads[c.road]!.pts, z: whole.roads[c.road]!.z })),
  )
  assert.deepEqual(
    map.derived.platforms,
    platforms.map((p) => whole.areas[p.area]!.rings),
  )
  assert.deepEqual(
    map.derived.stations,
    stations.map(
      (st) => whole.buildings.find((b) => b.type === "station" && b.name === st.name) ?? null,
    ),
  )
}

/**
 * The bakes that run item by item, and the walk over the tiles that finds the items near a spot, from the modules of the
 * map the sim has loaded (Cesena's process imports them late).
 */
export interface ItemBakes {
  readonly bakeParked: typeof bakeParked
  readonly bedOf: typeof bedOf
  readonly bakeFarms: typeof bakeFarms
  readonly eachTile: typeof eachTile
}

/** The features of a layer in the tiles over the box `reach` m round `at` (`eachTile`): each once, in the whole map's order. */
const layerRound = <T>(
  each: typeof eachTile,
  at: { readonly x: number; readonly y: number },
  reach: number,
  of: (vectors: TileVectors) => Layer<T>,
): Layer<T> => {
  const byId = new Map<number, T>()
  each(at.x - reach, at.y - reach, at.x + reach, at.y + reach, ({ vectors }) => {
    const { ids, items } = of(vectors)
    ids.forEach((id, k) => byId.set(id, items[k]!))
  })
  const ids = [...byId.keys()].sort((a, b) => a - b)
  return { ids, items: ids.map((id) => byId.get(id)!) }
}

/**
 * Asserts `map`'s parked spots, water floors and farms within `reach` m of `at` equal a fresh bake of just those: the
 * cheap stand-in for `assertBakesCurrent`, whose cost grows with the map. It reads the waters and buildings of the tiles
 * round `at` only (any with a vertex within `reach` lies in one of them). The lanes, the lamps and the place are worked
 * out map-wide, so only it checks them.
 */
export const assertBakesCurrentNear = (
  map: MonzoneMap,
  at: { readonly x: number; readonly y: number },
  reach: number,
  { bakeParked, bedOf, bakeFarms, eachTile }: ItemBakes,
): void => {
  const hint = hintFor(map),
    near = (x: number, y: number) => Math.hypot(x - at.x, y - at.y) <= reach
  const spots = map.spawns.parked.filter((p) => near(p.x, p.y))
  assert.ok(spots.length > 10, `${spots.length} parked spots`)
  assert.deepEqual(
    saved(bakeParked(spots)),
    saved(spots),
    `MAP.spawns.parked (src/sim/parking.ts): ${hint}`,
  )
  const waters = layerRound(eachTile, at, reach, (v) => v.water).items.filter((w) =>
    w.pts.some((v, k) => k % 2 === 0 && near(v, w.pts[k + 1]!)),
  )
  assert.ok(waters.length > 0, "water")
  assert.deepEqual(
    saved(waters.map(bedOf)),
    saved(waters.map((w) => w.floor)),
    `Water.floor (src/sim/water/channel.ts): ${hint}`,
  )
  const farmsRound = new Map<number, TileData["farms"][number]>()
  // a farm lies in the tile that holds its building's centre, which a building starting within `reach` may leave: read the tiles a building's size farther
  const size = 500
  eachTile(
    at.x - reach - size,
    at.y - reach - size,
    at.x + reach + size,
    at.y + reach + size,
    ({ data }) => {
      for (const farm of data.farms) farmsRound.set(farm.building, farm)
    },
  )
  const round = layerRound(eachTile, at, reach, (v) => v.buildings),
    kept = round.items.flatMap(({ outer }, k) => (near(outer[0]!, outer[1]!) ? [k] : []))
  const buildings = {
      ids: kept.map((k) => round.ids[k]!),
      items: kept.map((k) => round.items[k]!),
    },
    inside = new Set(buildings.ids)
  assert.deepEqual(
    saved(bakeFarms(buildings)),
    saved(
      [...farmsRound.values()]
        .filter((f) => inside.has(f.building))
        .sort((a, b) => a.building - b.building),
    ),
    `TileData.farms (src/sim/population/farms.ts): ${hint}`,
  )
}
