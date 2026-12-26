import assert from "node:assert/strict"
import { test } from "node:test"

import type { RoadF } from "../features.ts"
import { indoorEnds, isIndoor } from "../indoor-ends.ts"
import type { Osm, Tags } from "../osm.ts"

const way = (id: number, ends: readonly [string, string], more: Partial<RoadF> = {}): RoadF => ({
  id,
  cls: "path",
  w: 1.5,
  surface: "asphalt",
  private: false,
  pts: ends.map((end, k) => ({ x: 10 * k, y: 0, id: end })),
  ...more,
})
const bore = { tunnel: true, layer: -1 } as const
const osmWith = (n: Tags): Osm => ({
  nodes: new Map([["n", { id: "n", lat: 0, lon: 0, tags: n }]]),
  ways: new Map(),
  relations: new Map(),
})
/** The id each of `roads` ends under at the node "n" tagged `tags`. */
const at = (tags: Tags, ...roads: ReadonlyArray<RoadF>) =>
  indoorEnds(osmWith(tags), roads).map((r) => r.pts[1]!.id!)

test("indoorEnds: a lift joins the ways of one level, never a bore or a bridge to a way on another", () => {
  const lift = { highway: "elevator" }
  const [stub, twin, street] = at(
    lift,
    way(1, ["a", "n"], bore),
    way(2, ["b", "n"], bore),
    way(3, ["c", "n"]),
  )
  assert.equal(street, "n", "the way at grade keeps the node")
  assert.ok(isIndoor(stub!) && stub === twin, "the two bores still meet")
  // Nothing leaves it on another level: two bores meeting at it keep the node, one alone ends there.
  assert.deepEqual(at(lift, way(1, ["a", "n"], bore), way(2, ["b", "n"], bore)), ["n", "n"])
  assert.ok(isIndoor(at(lift, way(1, ["a", "n"], bore))[0]!))
  // Ways at grade, a building's passage among them, and a road's tunnel are no path's bore.
  assert.deepEqual(
    at(
      lift,
      way(1, ["a", "n"], { tunnel: true, passage: true }),
      way(2, ["b", "n"]),
      way(3, ["c", "n"], { ...bore, cls: "service" }),
    ),
    ["n", "n", "n"],
  )
})

test("indoorEnds: a bore's dead end at a door is indoors; one a way goes on from, or at no door, is a mouth", () => {
  const dead = way(1, ["a", "n"], bore)
  assert.ok(isIndoor(at({ entrance: "service" }, dead)[0]!))
  assert.ok(isIndoor(at({ door: "hinged" }, dead)[0]!))
  assert.deepEqual(at({ entrance: "main" }, dead, way(2, ["b", "n"])), ["n", "n"])
  assert.deepEqual(at({ entrance: "no" }, dead), ["n"])
  assert.deepEqual(at({}, dead), ["n"])
})

// Regression (#291): the arm's end took an id of its own and the footbridge kept the lift's node, so
// nothing joined the two decks.
test("indoorEnds: a bridge that passes a lift on its way stays joined to the arm that ends there, and off the ground's way", () => {
  const deck = { bridge: true, layer: 1 } as const,
    through = {
      ...way(1, ["a", "b"], deck),
      pts: [
        { x: 0, y: 0, id: "a" },
        { x: 5, y: 0, id: "n" },
        { x: 10, y: 0, id: "b" },
      ],
    }
  const osm = osmWith({ highway: "elevator" })
  const [bridge, arm, street] = indoorEnds(osm, [
    through,
    way(2, ["c", "n"], deck),
    way(3, ["d", "n"]),
  ])
  assert.ok(isIndoor(arm!.pts[1]!.id!))
  assert.equal(bridge!.pts[1]!.id, arm!.pts[1]!.id)
  assert.equal(street!.pts[1]!.id, "n")
  // A door on its way, or a lift no other way meets, is passed.
  for (const tags of [{ highway: "elevator" }, { entrance: "yes" }] as ReadonlyArray<Tags>)
    assert.equal(indoorEnds(osmWith(tags), [through])[0]!.pts[1]!.id, "n")
})
