import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { inRects, PARTS } from "../../../tools/region.ts"
import { platformLamps } from "../../stations.ts"
import { placeLamps, streetLampOf } from "../lamps.ts"
import { assertLanternsWhole, assertOnLitStreets, assertOnWalls, litOf } from "./lamp-checks.ts"

// Map checks (pnpm test:map): every lamp of the map; lamps.test.ts checks those by Monzone.
const lamps = wholeMap().lamps.map(streetLampOf)
/** The lanterns on house walls (the rest stand on platform poles). */
const walls = lamps.filter((lamp) => lamp.kind === "wall")

test("street lamps: the same every time, hundreds over the valley", () => {
  // The map file keeps each lantern's height in m a.s.l. (`bakeLamps`): back in render y it is the placed one within rounding.
  const placed = placeLamps(wholeMap().roads)
  assert.equal(placed.length, walls.length)
  assert.equal(
    lamps.length - walls.length,
    platformLamps().length,
    "then the platforms' pole lamps",
  )
  for (const [k, lamp] of placed.entries()) {
    const kept = walls[k]!
    // The file's JSON keeps −0 as 0, which `===` holds equal.
    for (const field of ["x", "y", "nx", "ny", "kind"] as const)
      assert.ok(lamp[field] === kept[field], `lamp ${k}: ${field}`)
    assert.ok(Math.abs(lamp.h - kept.h) < 1e-9, `lamp ${k}: ${lamp.h} placed, ${kept.h} kept`)
  }
  // Counted in lucido's rectangle, the bounds lucido's map was checked on: a part added beside it
  // brings its own villages' lamps.
  const lucido = walls.filter((lamp) => inRects([PARTS[0]!.rects[0]!], lamp.x, lamp.y))
  assert.ok(lucido.length > 300 && lucido.length < 1500, `${lucido.length} lamps on lucido`)
})

test("street lamps: each hangs 0.6 m out from a house wall between its windows, 4.2 m or less over the street, under the eaves, outside every house, all over the map", () => {
  assertOnWalls(walls)
})

test("street lamps: on lit streets in villages, never two within 18 m, all over the map", () => {
  assertOnLitStreets(walls, litOf(wholeMap().roads))
})

// Regression: the lantern's body was only its glass, which is not drawn by day: a cap, a 0.36 m gap and a floating foot.
test("street lamps: a lantern is whole by day, solid from its foot to its cap on its axis, all of it inside the glass lit at night, all over the map", () => {
  assertLanternsWhole(lamps)
})
