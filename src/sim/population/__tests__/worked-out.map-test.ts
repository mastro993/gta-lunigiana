import assert from "node:assert/strict"
import { test } from "node:test"

import { midpointOf } from "../../edges.ts"
import { byTile, graph, MAP } from "../../map/index.ts"
import { assertResidentsWorkedOut, assertRestsWorkedOut } from "./worked-out.ts"

// Map checks (pnpm test:map): every parked rest and every walk edge's residents in the map file equal what the game works out
// where it reads them (`restOn`, `residentsAlong`), visited tile by tile so only a few tiles are decoded at a time. Deleted with
// the sections it compares in issue #188; worked-out.test.ts is the same round Monzone station.
test("every parked rest the file holds is what restOn works out on its spot", () => {
  const spots = MAP.spawns.parked
  const rests = assertRestsWorkedOut(byTile(spots.length, (k) => spots[k]!))
  assert.ok(rests > spots.length, `${rests} rests on ${spots.length} spots`)
})

test("every walk edge's residents the file holds are what residentsAlong works out on first use", () => {
  const n = graph.walkEdges.length
  const compared = assertResidentsWorkedOut(byTile(n, (k) => midpointOf(graph.walkEdges[k]!)))
  assert.equal(compared, n)
  assert.equal(MAP.derived.residents.length, n)
})
