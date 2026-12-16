import assert from "node:assert/strict"
import { test } from "node:test"

import { Ops, Random } from "@typeonce/ritmo-math"

import { buildingCentre } from "../../map/building-centre.ts"
import { MAP } from "../../map/index.ts"
import { tileKey } from "../../map/kinds.ts"
import { setTileSource, tileFromDisk } from "../../map/source.ts"
import { dropTile, eachTile, provideTile, residentTiles } from "../../map/tiles.ts"
import {
  buildingsNear,
  type Farm,
  farmBuilding,
  farmsNear,
  grazing,
  indoors,
  offWall,
  openGround,
  pasture,
} from "../farms.ts"
import { assertFarmOrder } from "./farm-order.ts"

// The checks against one broad phase over the whole map are in farms.map-test.ts (pnpm test:map);
// these read only the tiles round Monzone station.

/** Every tile out of memory, then the source back. */
const emptied = () => {
  for (const { i, j } of MAP.tiles) dropTile(tileKey(i, j))
  setTileSource(tileFromDisk)
}

/** Round Monzone station every 25 m, out to 600 m: over the x = 0 and y = 0 seams east and south of it. */
const POINTS = Array.from({ length: 49 * 49 }, (_, k) => [
  -493.8 + 25 * ((k % 49) - 24),
  436.9 + 25 * (Math.floor(k / 49) - 24),
])

/** What the animal and people spawns read of the buildings at each point: the ground checks, the houses and farms by it, a spot off a wall of each. */
const answers = () =>
  POINTS.map(([x, y]) => {
    const houses = buildingsNear(x!, y!, 25),
      farms = farmsNear(x!, y!, 140).map(farmBuilding)
    return {
      ground: [indoors(x!, y!), openGround(x!, y!), grazing(x!, y!), pasture(x!, y!)],
      houses,
      farms,
      walls: [...houses, ...farms].map((b) => offWall(b, 1.5, Random.make(7))),
    }
  })

test("the ground checks, the buildings near a point, the farms' buildings and the spots off their walls are the same whatever tiles are in memory and in whichever order they came", () => {
  emptied()
  const lazy = answers()
  const touched = residentTiles()
  // Just the tiles the answers read, handed over in key order and the other way round, with no source to read more.
  for (const order of [touched, [...touched].reverse()]) {
    emptied()
    for (const key of order) provideTile(tileFromDisk(key))
    setTileSource(undefined)
    assert.deepEqual(answers(), lazy)
  }
  setTileSource(tileFromDisk)
  assert.ok(touched.length >= 4, touched.join(" "))
  const some = (pick: (a: (typeof lazy)[number]) => boolean) => lazy.filter(pick).length
  assert.ok(some((a) => a.ground[0]!) > 10, "indoors")
  assert.ok(some((a) => a.ground[3]!) > 10, "pasture")
  assert.ok(some((a) => a.houses.length > 1) > 100, "houses")
  assert.ok(some((a) => a.farms.length > 1) > 100, "farms")
})

test("farmsNear round the farms by Monzone station answers as one grid over the list of those farms does, centres and order", () => {
  emptied()
  const { x, y } = { x: -493.8, y: 436.9 },
    reach = 1500
  // every farm of the tiles over the box round the station, which holds those within 250 m of any point of it
  const all = new Map<number, Farm>()
  eachTile(x - reach - 300, y - reach - 300, x + reach + 300, y + reach + 300, (tile) => {
    const { ids, items } = tile.vectors.buildings
    for (const farm of tile.data.farms)
      all.set(farm.building, {
        ...farm,
        ...buildingCentre(items[ids.indexOf(farm.building)]!),
      })
  })
  const list = [...all.values()].sort((a, b) => a.building - b.building)
  const here = list.filter((f) => Ops.hypot(f.x - x, f.y - y) < reach)
  assert.ok(here.length > 100, `${here.length} farms`)
  assert.ok(assertFarmOrder(list, here, 250) > here.length)
})
