import assert from "node:assert/strict"
import { test } from "node:test"

import { Vec2 } from "@typeonce/ritmo-math"

import { walkIndex } from "../../edges.ts"
import { graph, MAP } from "../../map/index.ts"
import { residentsAlong } from "../density.ts"
import { assertResidentsWorkedOut, assertRestsWorkedOut } from "./worked-out.ts"

// The same checks as worked-out.map-test.ts (pnpm test:map) round Monzone station only.
const STATION = MAP.spawns.player

test("the parked rests within 300 m of the start are what restOn works out on their spots", () => {
  const near = MAP.spawns.parked.flatMap((s, k) => (Vec2.distance(s, STATION) <= 300 ? [k] : []))
  assert.ok(near.length > 10, `${near.length} spots`)
  assert.ok(assertRestsWorkedOut(near) > near.length, "rests compared")
})

test("the residents of the walk edges within 150 m of the start are what residentsAlong works out on first use", () => {
  const slot = new Map(graph.walkEdges.map((e, k) => [e, k]))
  const near = [...walkIndex.around(STATION.x, STATION.y, [0, 150])].map((e) => slot.get(e)!)
  assert.ok(near.length > 50, `${near.length} walk edges`)
  assert.equal(assertResidentsWorkedOut(near), near.length)
  assert.ok(
    near.some((k) => MAP.derived.residents[k]! > 0),
    "people live there",
  )
})

test("an edge people do not walk has no residents, and an edge asked twice gives the same bits", () => {
  const walk = new Set(graph.walkEdges)
  const other = Array.from({ length: graph.edgeCount }, (_, e) => e).find((e) => !walk.has(e))
  assert.equal(residentsAlong(other!), 0)
  const e = walkIndex.nearest(STATION.x, STATION.y)
  assert.ok(Object.is(residentsAlong(e), residentsAlong(e)))
  assert.ok(residentsAlong(e) >= 0)
})
