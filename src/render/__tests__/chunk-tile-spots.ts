// The spots chunk-tiles-slice-1.map-test.ts to chunk-tiles-slice-4.map-test.ts build worlds round
// (`buildsWithSomeTiles`), cut into slices: spot k is slice k % SPOT_SLICES's, so each is one
// slice's. chunk-tile-spots.test.ts checks that the files are exactly 1 to SPOT_SLICES.
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { sliceOf } from "../../tools/__tests__/slices.ts"
import { buildsWithSomeTiles } from "./chunk-tile-checks.ts"

/** How many slice files there are. */
export const SPOT_SLICES = 4

/** Map points round which a chunk's build reads past its square or across a tile seam. */
export const SPOTS: ReadonlyArray<readonly [number, number]> = [
  [0, 0],
  ...MAP.railway.crossings.map(({ x, y }) => [x, y] as const),
  ...MAP.railway.platforms.map(({ axis }) => [axis[0]!, axis[1]!] as const),
  ...MAP.rail.flatMap((rail) =>
    rail.tunnel === true ? [[rail.pts[0]!, rail.pts[1]!] as const] : [],
  ),
  ...MAP.derived.mouths.flatMap((mouth) => ("open" in mouth ? [] : [[mouth.x, mouth.y] as const])),
  [MAP.bounds.minX, MAP.bounds.minY],
  [MAP.bounds.maxX, MAP.bounds.maxY],
  [MAP.bounds.minX, 0],
  [0, MAP.bounds.maxY],
]

/** The spots of slice `index` (from 0) of `SPOT_SLICES`. */
export const spotsOf = (index: number): typeof SPOTS =>
  SPOTS.filter((_, k) => k % SPOT_SLICES === index)

/** Registers the test of the slice a file named `chunk-tiles-slice-K.map-test.ts` is (K from 1). */
export const spotSlice = (file: string): void => {
  const index = sliceOf(file, "chunk-tiles", SPOT_SLICES)
  test(`chunk tiles: with only some of the tiles in, every chunk that builds reads only those and builds as with every tile in, at every crossing, platform, tunnel mouth, road tunnel portal and head wall, and corner: slice ${index + 1} of ${SPOT_SLICES}`, () => {
    const built = buildsWithSomeTiles(spotsOf(index))
    assert.ok(built > 100, `${built} chunks built with some tiles out`)
  })
}
