import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../sim/map/index.ts"
import { roadSurface } from "../../sim/map/surface.ts"
import { roadHex } from "../lines.ts"
import { PALETTE } from "../palette.ts"

// Map check (pnpm test:map) of issue #327: what a player sees of a road is what its tyres and steps
// feel. On the build of 2026-12-31 (Lunigiana 22a4ded88494c588) 1,145 of the 25,540 roads read as
// stone or asphalt were drawn as dirt, among them 351 paving_stones, 414 concrete and 115 sett.
test("no road the sim reads as stone or asphalt is drawn as dirt", () => {
  const dirt = MAP.roads.filter(
    (road) =>
      ["stone", "asphalt"].includes(roadSurface(road)) && roadHex(road) === PALETTE.dirtTrack,
  )
  assert.ok(MAP.roads.length > 0, "the map has roads")
  assert.deepEqual(
    dirt.map(({ id, surface }) => `${id} ${surface}`),
    [],
    `${dirt.length} of ${MAP.roads.length}`,
  )
})
