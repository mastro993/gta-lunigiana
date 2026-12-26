// The check rivers-shared.test.ts (two tiles) and rivers-shared.map-test.ts (all) run on the water of
// the tile at a point: the river polygons it takes from the other tiles in memory (`poolsAt`) are,
// to the bit, those it works out from what it holds alone.
import assert from "node:assert/strict"
import { isDeepStrictEqual } from "node:util"

import { placeAt } from "../../map/tiles.ts"
import { poolsAt, waterIndex } from "../rivers.ts"

/** Fails unless the pools of the tile holding (x, y) are those of its own water and areas; gives how many are river polygons. */
export const assertPoolsAlone = (x: number, y: number): number => {
  const { water, areas } = placeAt(x, y).vectors,
    // What a pool's functions read: its data.
    [here, alone] = [poolsAt(x, y), waterIndex(water, areas).pools].map((pools) =>
      pools.map(({ id, kind, rings, box, level, banks, reaches }) => ({
        id,
        kind,
        rings,
        box,
        level,
        banks,
        reaches,
      })),
    )
  assert.equal(here!.length, alone!.length, `the pools at (${x}, ${y})`)
  here!.forEach((pool, k) => {
    if (!isDeepStrictEqual(pool, alone![k])) assert.fail(`pool ${pool.id} at (${x}, ${y})`)
  })
  return here!.filter((pool) => pool.kind === "river").length
}
