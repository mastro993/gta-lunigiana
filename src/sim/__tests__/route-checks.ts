// The checks route.test.ts (the roads by Monzone) and route.map-test.ts (every road of the map)
// share, each over the graph's nodes, edges or points it is handed.
import assert from "node:assert/strict"

import { Ops } from "@typeonce/ritmo-math"

import { carClear } from "../body.ts"
import { edgeIndex, type EdgeQueries, everyEdge } from "../edges.ts"
import { atGrade, roadLevel } from "../map/ground.ts"
import { graph, MAP } from "../map/index.ts"
import {
  allowsModel,
  distanceToEdge,
  isTrafficEdge,
  isWalkEdge,
  laneOf,
  lanePoint,
  laneSide,
  leadsToDeadEnd,
} from "../route.ts"

/** Asserts that driving into each of `nodes` that is a Panda's dead end is flagged and driving out is not; returns how many. */
export const assertDeadEnds = (nodes: Iterable<number>): number => {
  let checked = 0
  for (const node of nodes) {
    const own = graph.edgesAt(node).filter((e) => allowsModel(e, "panda"))
    if (own.length !== 1) continue
    const into = { edge: own[0]!, forward: graph.edgeB(own[0]!) === node }
    assert.ok(leadsToDeadEnd(into, "panda"))
    assert.ok(!leadsToDeadEnd({ edge: into.edge, forward: !into.forward }, "panda"))
    checked++
  }
  return checked
}

/** Asserts that every lane of `edges` the Panda, the Ape and the truck may drive keeps the body out of the walls; returns each model's lanes. */
export const assertLanesClear = (edges: ReadonlyArray<number>): Record<string, number> => {
  const lanes: Record<string, number> = {}
  for (const model of ["panda", "ape", "truck"] as const) {
    lanes[model] = 0
    for (const edge of edges)
      for (const forward of [true, false]) {
        if (!allowsModel(edge, model)) continue
        const lane = laneOf(edge, forward)
        const angle = Ops.atan2(lane.dy, lane.dx)
        for (let f = 0.15; f < 0.9; f += 0.1) {
          const at = lanePoint(lane, lane.length * f, laneSide({ edge, forward }, model))
          // On its road's level, as traffic stands there (a deck, or at grade).
          const level = roadLevel(graph.edgeRoad(edge), at.x, at.y) ?? atGrade(at.x, at.y)
          assert.ok(
            carClear(model, { ...at, angle }, level, 0.05),
            `${model} on edge ${edge} (${forward ? "a -> b" : "b -> a"}) at ${f.toFixed(2)}`,
          )
        }
        lanes[model]++
      }
  }
  return lanes
}

/** Asserts that `index` answers at each of `points` the nearest of `edges` by brute force (the first on a tie). */
export const assertNearest = (
  index: EdgeQueries,
  edges: ReadonlyArray<number>,
  points: ReadonlyArray<{ readonly x: number; readonly y: number }>,
): void => {
  for (const p of points) {
    let best = edges[0]!,
      distance = Infinity
    for (const e of edges) {
      const d = distanceToEdge(e, p.x, p.y)
      if (d < distance) [best, distance] = [e, d]
    }
    assert.equal(index.nearest(p.x, p.y), best, `at ${p.x.toFixed(1)},${p.y.toFixed(1)}`)
  }
}

const even = (edge: number): boolean => edge % 2 === 0

/**
 * Asserts that each view of the grid of every edge answers at each of `points` as an index of the edges it
 * holds alone does, in the same order: `nearest`, and `around` over bands near, far and out to 300 m. The
 * views: the traffic and walk networks, the edges out of a tunnel (pasture's), a view narrowed by `where`
 * (as `peopledIndex` is) and a view of a view. Returns how many answers of `around` held an edge.
 */
export const assertViewsAsAlone = (
  points: ReadonlyArray<{ readonly x: number; readonly y: number }>,
): number => {
  const open = new Set(
    Array.from({ length: graph.edgeCount }, (_, e) => e).filter(
      (e) => MAP.roads[graph.edgeRoad(e)]!.tunnel !== true,
    ),
  )
  const views: ReadonlyArray<readonly [string, EdgeQueries, ReadonlyArray<number>]> = [
    ["traffic", everyEdge.view(isTrafficEdge), graph.trafficEdges],
    ["walk", everyEdge.view(isWalkEdge), graph.walkEdges],
    ["open", everyEdge.view((e) => open.has(e)), [...open]],
    ["walk where even", everyEdge.view(isWalkEdge).where(even), graph.walkEdges.filter(even)],
    [
      "traffic view open",
      everyEdge.view(isTrafficEdge).view((e) => open.has(e)),
      graph.trafficEdges.filter((e) => open.has(e)),
    ],
  ]
  let found = 0
  for (const [name, view, edges] of views) {
    const alone = edgeIndex(edges)
    for (const p of points) {
      assert.equal(
        view.nearest(p.x, p.y),
        alone.nearest(p.x, p.y),
        `${name} nearest at ${p.x},${p.y}`,
      )
      for (const band of [
        [0, 40],
        [20, 140],
        [110, 300],
      ] as const) {
        const own = [...alone.around(p.x, p.y, band)]
        assert.deepEqual(
          [...view.around(p.x, p.y, band)],
          own,
          `${name} around ${band} at ${p.x},${p.y}`,
        )
        found += own.length > 0 ? 1 : 0
      }
    }
  }
  return found
}
