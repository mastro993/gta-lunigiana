import assert from "node:assert/strict"
import { test } from "node:test"

import { hasBit } from "../bits.ts"
import { midpointOf } from "../edges.ts"
import { laneFitter, peel } from "../lanes.ts"
import { graph, MAP } from "../map/index.ts"
import {
  allowsModel,
  laneSide,
  leadsToDeadEnd,
  readyDeadEnds,
  stepKey,
  trafficIndex,
  walkIndex,
} from "../route.ts"
import { LANE_CLASSES, VEHICLE_MODELS } from "../vehicles.ts"
import {
  assertDeadEnds,
  assertLanesClear,
  assertNearest,
  assertViewsAsAlone,
} from "./route-checks.ts"

// Map checks (pnpm test:map): every node, lane and edge of the map; route.test.ts checks those by Monzone.
test("dead ends: driving into a dead-end node is flagged, driving out of it is not, all over the map", () => {
  assert.ok(assertDeadEnds(Array.from({ length: graph.nodeCount }, (_, node) => node)) > 0)
})

// Regression: lanes a quarter of the road right of centre ran through houses that crowd the road (traffic wedged for minutes).
test("lanes: every lane AI traffic may drive keeps its body out of the walls, all over the map", () => {
  const lanes = assertLanesClear(graph.trafficEdges)
  for (const [model, count] of Object.entries(lanes))
    assert.ok(count > 100, `${model}: ${count} lanes`)
})

// Regression: a tractor's side was the baked one less its inset, a side the fit never checked, where a few steps met a wall.
test("lanes: every step a tractor may drive has its body clear of the walls at the side laneSide gives it, by the test the lanes were fitted with", () => {
  let steps = 0
  for (const edge of graph.trafficEdges) {
    if (!allowsModel(edge, "tractor")) continue
    const fits = laneFitter("tractor", edge)
    for (const forward of [false, true]) {
      steps++
      const side = laneSide({ edge, forward }, "tractor")
      assert.ok(fits(forward, side), `edge ${edge} ${forward ? "a -> b" : "b -> a"} at ${side} m`)
    }
  }
  assert.ok(steps > 1000, `${steps} tractor steps`)
})

test("edgeIndex.nearest: the nearest edge by brute force (first on a tie), all over the map and far outside it", () => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  for (const [index, edges] of [
    [trafficIndex, graph.trafficEdges],
    [walkIndex, graph.walkEdges],
  ] as const) {
    // A 20 x 15 lattice from 300 m outside the bounds, plus a point on every 97th edge's midpoint.
    const points = Array.from({ length: 300 }, (_, k) => ({
      x: minX - 300 + ((maxX - minX + 600) * (k % 20)) / 19,
      y: minY - 300 + ((maxY - minY + 600) * Math.floor(k / 20)) / 14,
    }))
    for (let k = 0; k < edges.length; k += 97) points.push(midpointOf(edges[k]!))
    assertNearest(index, edges, points)
  }
})

test("dead ends: worked out ahead of time a lane class a step, a step to a dead end is flagged for each model as a peel of the edges it drives finds", () => {
  let steps = 0
  for (const _ of readyDeadEnds()) steps++
  assert.equal(steps, LANE_CLASSES.length)
  for (const model of VEHICLE_MODELS) {
    const toward = peel((e) => allowsModel(e, model))
    for (let edge = 0; edge < graph.edgeCount; edge++)
      for (const forward of [false, true])
        assert.equal(
          leadsToDeadEnd({ edge, forward }, model),
          hasBit(toward, stepKey({ edge, forward })),
        )
  }
})

test("the traffic, walk and pasture views of the one grid of every edge answer nearest and around as an index of their edges alone does, in its order, all over the map and far outside it", () => {
  const { minX, minY, maxX, maxY } = MAP.bounds
  // A 20 x 15 lattice from 300 m outside the bounds, and a point on every 997th edge's midpoint.
  const points = Array.from({ length: 300 }, (_, k) => ({
    x: minX - 300 + ((maxX - minX + 600) * (k % 20)) / 19,
    y: minY - 300 + ((maxY - minY + 600) * Math.floor(k / 20)) / 14,
  }))
  for (let e = 0; e < graph.edgeCount; e += 997) points.push(midpointOf(e))
  assert.ok(assertViewsAsAlone(points) > 500, "bands that hold edges")
})
