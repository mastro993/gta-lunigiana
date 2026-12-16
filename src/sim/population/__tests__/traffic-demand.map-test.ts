import assert from "node:assert/strict"
import { test } from "node:test"

import { graph } from "../../map/index.ts"
import { HALF_EDGE } from "../traffic-demand.ts"

// Map check (pnpm test:map): the road floor finds the main roads within its reach by their edges'
// middles, `HALF_EDGE` m farther out, so no traffic edge may be longer than twice that.
test("no traffic edge is longer than twice HALF_EDGE, so the road floor reads every main road within its reach", () => {
  const longest = graph.trafficEdges.reduce((most, e) => Math.max(most, graph.edgeLength(e)), 0)
  assert.ok(longest <= 2 * HALF_EDGE, `the longest traffic edge is ${longest.toFixed(2)} m`)
})
