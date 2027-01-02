import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { inRects, PARTS } from "../../../tools/region.ts"
import { platformLamps } from "../../station-places.ts"
import { lampsReaching, lightOf } from "../lamp-field.ts"
import { CELL, CELLS, MOST_LAMPS, PER_CELL, STREET } from "../lamp-light.ts"
import { eachStep, placeLamps, squaresOf } from "../lamp-places.ts"
import { streetLampOf } from "../lamps.ts"
import {
  assertLanternsWhole,
  assertOnLitStreets,
  assertOnWalls,
  litOf,
  toRing,
} from "./lamp-checks.ts"

// Map checks (pnpm test:map): every lamp of the map; lamps.test.ts checks those by Monzone.
const lamps = wholeMap().lamps.map(streetLampOf)
/** The lanterns on house walls (the rest stand on platform poles). */
const walls = lamps.filter((lamp) => lamp.kind === "wall")

test("street lamps: the same every time, hundreds over the valley", () => {
  // The map file keeps each lantern's height in m a.s.l. (`bakeLamps`): back in render y it is the placed one within rounding.
  const placed = placeLamps(wholeMap().roads, wholeMap().areas)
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

test("street lamps: on lit streets and squares in villages, never two within 18 m, all over the map", () => {
  assertOnLitStreets(walls, litOf(wholeMap().roads), wholeMap().areas)
})

// Regression: the fronts of Sarzana's Piazza Matteotti stand over 6 m from the footways round it, and a quarter of its edge lay out of every lamp's light.
test("street lamps: all round Sarzana's Piazza Matteotti, its edge lies in a lamp's light", () => {
  const { x, y } = wholeMap().districts.find((d) => d.name === "Sarzana")!,
    [square] = squaresOf(wholeMap().areas)
      .filter((a) => a.name === "Piazza Giacomo Matteotti")
      .sort((a, b) => toRing(x, y, a.rings[0]!) - toRing(x, y, b.rings[0]!)),
    dark: Array<string> = []
  let tried = 0
  eachStep([...square!.rings[0]!, ...square!.rings[0]!.slice(0, 2)], (px, py) => {
    tried++
    if (!lamps.some((l) => Math.hypot(l.x - px, l.y - py) < STREET.range))
      dark.push(`${px.toFixed(0)}, ${py.toFixed(0)}`)
  })
  assert.ok(tried > 50, `${tried} points round the square`)
  assert.deepEqual(dark, [])
})

// Regression: the lantern's body was only its glass, which is not drawn by day: a cap, a 0.36 m gap and a floating foot.
test("street lamps: a lantern is whole by day, solid from its foot to its cap on its axis, all of it inside the glass lit at night, all over the map", () => {
  assertLanternsWhole(lamps)
})

test("street lamps: no cell of the light's window has more lamps in reach than it lists, and no window more than the list holds, all over the map", () => {
  const blocks = new Map<string, Array<(typeof lamps)[number]>>(),
    side = (CELLS * CELL) / 2,
    keyOf = (i: number, j: number) => `${i},${j}`
  for (const lamp of lamps) {
    const key = keyOf(Math.floor(lamp.x / side), Math.floor(lamp.y / side)),
      block = blocks.get(key)
    if (block === undefined) blocks.set(key, [lamp])
    else block.push(lamp)
  }
  let window = 0,
    cell = 0
  for (const key of blocks.keys()) {
    const [i, j] = key.split(",").map(Number) as [number, number]
    // A window anywhere, with the lamps' range round it, lies in the 4 × 4 blocks from one of them.
    const held = Array.from({ length: 16 }, (_, k) => blocks.get(keyOf(i + (k % 4), j + (k >> 2))))
    window = Math.max(window, held.flatMap((b) => b ?? []).length)
  }
  for (const lamp of lamps) {
    const [x, y] = lightOf(lamp),
      near = lamps.filter((l) => Math.abs(l.x - x) < 60 && Math.abs(l.y - y) < 60)
    const i = Math.floor(x / CELL),
      j = Math.floor(y / CELL)
    for (let dj = -2; dj <= 2; dj++)
      for (let di = -2; di <= 2; di++)
        cell = Math.max(cell, lampsReaching(near, (i + di) * CELL, (j + dj) * CELL).length)
  }
  assert.ok(window <= MOST_LAMPS, `${window} lamps round a window`)
  assert.ok(cell <= PER_CELL, `${cell} lamps reach a cell`)
})
