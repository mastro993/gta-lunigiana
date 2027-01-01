import assert from "node:assert/strict"
import { test } from "node:test"

import { fromLocal } from "../geometry.ts"
import type { Osm, Tags } from "../osm.ts"
import { measuredSize, upstreamKm } from "../water-sizes.ts"

/** An extract of streams, each named by its id's first letter, through nodes at (x, y) in km. */
const extract = (
  nodes: Readonly<Record<string, readonly [number, number]>>,
  ways: Readonly<Record<string, string>>,
) => {
  const osm: Osm = { nodes: new Map(), ways: new Map(), relations: new Map() }
  for (const [id, [x, y]] of Object.entries(nodes)) {
    const [lat, lon] = fromLocal(1000 * x, 1000 * y)
    osm.nodes.set(id, { id, lat, lon, tags: {} })
  }
  for (const [id, nds] of Object.entries(ways)) {
    const tags: Tags = { waterway: "stream", name: id[0]! }
    osm.ways.set(id, { id, nds: nds.split(" "), tags })
  }
  return osm
}
const km = (osm: Osm, inflows?: Parameters<typeof upstreamKm>[2]) => {
  const at = upstreamKm(osm, [...osm.ways.values()], inflows)
  return (way: string, node: string) => at(osm.ways.get(way)!, node)?.toFixed(1)
}

test("upstreamKm: a way takes in each stream from the node it joins at, and all that stream drains", () => {
  const at = km(
    extract(
      { a: [0, 0], b: [1, 0], c: [2, 0], d: [1, 3], e: [1, 5] },
      { M: "a b c", T: "d b", H: "e d" },
    ),
  )
  assert.deepEqual([at("M", "a"), at("M", "b"), at("M", "c")], ["0.0", "6.0", "7.0"])
  assert.equal(at("M", "e"), undefined)
})

test("upstreamKm: the water above a braid's two arms counts once, and an arm starts with its river's", () => {
  // The river runs on a b c d; its arm A leaves it at b and comes back at c.
  const at = km(
    extract(
      { z: [-4, 0], a: [0, 0], b: [1, 0], c: [2, 0], d: [3, 0], m: [1.5, 1] },
      { R1: "z a", R2: "a b c d", R3: "b m c", X: "b m" },
    ),
  )
  assert.equal(at("R3", "b"), "5.0")
  assert.equal(at("R2", "d"), "10.4")
  // Another name's way out of the river, a mill's, brings none of it.
  assert.equal(at("X", "b"), "0.0")
})

test("upstreamKm: an arm drawn as two ways keeps its river's water on the second", () => {
  const at = km(
    extract(
      { a: [0, 0], b: [5, 0], c: [9, 0], d: [10, 0], m: [6, 0], n: [7, 0] },
      { R1: "a b c d", R2: "b m", R3: "m n c" },
    ),
  )
  assert.deepEqual([at("R2", "m"), at("R3", "m"), at("R3", "n")], ["6.0", "6.0", "7.0"])
  // Below the arm's end the river counts the water above it once: 10 km of its own, 4 of the arm's.
  assert.equal(at("R1", "d"), "14.0")
})

test("upstreamKm: a way out of a river that goes on under its name brings none of it, and no more below", () => {
  const nodes = { a: [0, 0], b: [5, 0], c: [9, 0], m: [5, 1], n: [5, 3] } as const
  const at = km(extract(nodes, { R1: "a b", R2: "b c", X: "b m", Y: "m n" }))
  assert.deepEqual([at("X", "b"), at("X", "m"), at("Y", "n")], ["0.0", "1.0", "3.0"])
  assert.equal(at("R2", "c"), "9.0")
  // A river that changes its name there brings it all.
  assert.equal(km(extract(nodes, { R1: "a b", X: "b m" }))("X", "b"), "5.0")
})

test("upstreamKm: what comes in from beyond the extract runs down the way of its name", () => {
  const osm = extract({ a: [0, 0], b: [1, 0], c: [2, 0] }, { V: "a b", W: "b c" })
  const at = km(osm, [
    { name: "V", at: [100, 0], km: 50 },
    { name: "V", at: [9000, 0], km: 1000 },
  ])
  assert.deepEqual([at("V", "b"), at("W", "c")], ["51.0", "52.0"])
})

test("measuredSize: the Lucido is measured by hand in its river, its headwaters take the rule", () => {
  assert.equal(measuredSize("Torrente Lucido", "river")?.bed, 11)
  assert.equal(measuredSize("Torrente Lucido", "stream"), undefined)
})
