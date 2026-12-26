import assert from "node:assert/strict"
import { test } from "node:test"
import { setFlagsFromString } from "node:v8"
import { runInThisContext } from "node:vm"

import { decodeTile, VECTOR_LAYERS } from "../sim/map/format/tile-file.ts"
import { tileKey } from "../sim/map/kinds.ts"
import { tileFromDisk } from "../sim/map/source.ts"
import { assembled, split } from "../tile-parts.ts"
import { checkSame, throughParts } from "./tile-same.ts"

/** The tile north-east of Monzone station: features of every layer, buildings with holes, farms and lamps, as the first test asserts. */
const STATION = tileFromDisk(tileKey(0, 0))

test("a tile put together from the worker's parts is the one decodeTile gives, to the bit and key for key (Monzone's; every tile: tile-parts.map-test.ts)", () => {
  checkSame(STATION, "Monzone's tile")
  const { vectors, farms, lamps } = decodeTile(STATION)
  for (const layer of VECTOR_LAYERS) assert.ok(vectors[layer].items.length > 0, layer)
  assert.ok(vectors.buildings.items.some(({ holes }) => holes !== undefined))
  assert.ok(farms.length > 0 && lamps.items.length > 0)
})

test("the page puts a tile together in steps, none of them much of it", () => {
  const { parts } = split(STATION)
  const steps = [...assembled(parts)].length
  assert.equal(steps, parts.chunks.length)
  const longest = Math.max(...parts.chunks.map(({ json }) => json.length)),
    all = parts.chunks.reduce((sum, { json }) => sum + json.length, 0)
  assert.ok(steps >= 5 && longest < all / 3, `${steps} steps, the longest ${longest} of ${all}`)
})

test("the engine sees a tile put together from its parts as decodeTile's: its arrays and objects of the same hidden class, its features of no more classes, so the sim's lookups stay as fast", () => {
  setFlagsFromString("--allow-natives-syntax")
  const sameClass = runInThisContext("(a, b) => %HaveSameMap(a, b)") as (
    a: object,
    b: object,
  ) => boolean
  // The engine settles a class on the first objects of it, whichever way they came.
  decodeTile(STATION)
  throughParts(STATION)
  const today = decodeTile(STATION),
    parts = throughParts(STATION)
  const unlike = new Set<string>()
  const compare = (a: unknown, b: unknown, at: string) => {
    // An array's class tells what it holds and whether it may have holes; an empty one's says nothing.
    if (a === null || typeof a !== "object" || (Array.isArray(a) && a.length === 0)) return
    // A feature gets one of its layer's classes by its neighbours in the JSON: they are counted below.
    if (!at.endsWith("items[]") && !sameClass(a, b as object)) unlike.add(at)
    if (ArrayBuffer.isView(a)) return
    for (const [key, value] of Object.entries(a))
      compare(
        value,
        (b as Record<string, unknown>)[key],
        `${at}${Array.isArray(a) ? "[]" : `.${key}`}`,
      )
  }
  compare(today, parts, "tile")
  assert.deepEqual([...unlike], [])
  const classes = (features: ReadonlyArray<object>) => {
    const seen: Array<object> = []
    for (const f of features) if (!seen.some((s) => sameClass(s, f))) seen.push(f)
    return seen.length
  }
  for (const layer of VECTOR_LAYERS)
    assert.ok(classes(parts.vectors[layer].items) <= classes(today.vectors[layer].items), layer)
})
