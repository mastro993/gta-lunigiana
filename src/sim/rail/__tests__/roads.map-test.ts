import assert from "node:assert/strict"
import { test } from "node:test"

import { graph } from "../../map/index.ts"
import { laneOf, lanePoint } from "../../route.ts"
import { LINES, linesNear, pointAt } from "../lines.ts"
import { nearTrack } from "../roads.ts"
import { checkStepsClear, railwayAround } from "./railway-checks.ts"

// Map check (pnpm test:map): every level crossing of the map; roads.test.ts checks those by
// Monzone station.
test("roads: no traffic step into any box of the map has its middle, where traffic is brought out, outside the box's clearance unless it is long", () => {
  checkStepsClear(railwayAround().boxes)
})

test("roads: nearTrack names the traffic edges a line at grade passes within 12 m of, as samples every 4 m along each would, all over the map", () => {
  let beside = 0
  for (const edge of graph.trafficEdges) {
    const lane = laneOf(edge, true)
    let near = false
    for (let u = 0; u < lane.length + 4 && !near; u += 4) {
      const { x, y } = lanePoint(lane, Math.min(u, lane.length), 0)
      near = linesNear(x, y, 12).some(
        ({ line, s }) => !pointAt(LINES[line]!, s).bridge && !pointAt(LINES[line]!, s).tunnel,
      )
    }
    assert.equal(nearTrack(edge), near, `edge ${edge}`)
    if (near) beside++
  }
  assert.ok(beside > 0)
})
