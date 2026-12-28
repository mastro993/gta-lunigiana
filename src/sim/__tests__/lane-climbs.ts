/**
 * The checks the lane-climbs map tests run on a built map's lanes, with the map loaded (issue #270): each lane class's lanes climb no
 * steeper than it starts on from rest, and its network stays in one piece. No fixture of Lunigiana's here: Cesena's process loads it too.
 *
 * @module sim/__tests__/lane-climbs
 */
import assert from "node:assert/strict"

import { peel, steepestClimb, trackSide } from "../lanes.ts"
import { graph, MAP } from "../map/index.ts"
import { offsetAt } from "../map/lane-table.ts"
import { LANE_CLASS_SPECS, LANE_CLASSES, type LaneClass } from "../vehicles.ts"

/** Each traffic edge's place in the lane tables. */
const slotOf = new Map(graph.trafficEdges.map((edge, k) => [edge, k]))
/** Lane class `cls`'s lane offset on `edge` travelled a → b when `forward`, else b → a, m, negative where it has no lane. */
export const sideOf = (cls: LaneClass, edge: number, forward: boolean): number => {
  const k = slotOf.get(edge)
  return k === undefined ? -1 : offsetAt(MAP.lanes, cls, 2 * k + (forward ? 1 : 0))
}
/** The steepest climb of `cls`'s lane on `edge` travelled `forward`, as the bake reads it (`trackSide`), and where. */
export const climbOf = (cls: LaneClass, edge: number, forward: boolean) =>
  steepestClimb(
    cls,
    edge,
    forward,
    trackSide(edge, forward, [sideOf(cls, edge, false), sideOf(cls, edge, true)]),
  )
/** Whether lane class `cls` has a lane on `edge` travelled a → b when `forward`, else b → a. */
export const hasLane = (cls: LaneClass, edge: number, forward: boolean): boolean =>
  sideOf(cls, edge, forward) >= 0
/** Whether `cls` drives `edge` both ways, as its network takes it (`largestPart` in lanes.ts). */
export const driven = (cls: LaneClass) => (edge: number) =>
  hasLane(cls, edge, true) && hasLane(cls, edge, false)

/** The lanes of every class that climb steeper than it starts on, one line each. */
export const tooSteep = (): Array<string> =>
  LANE_CLASSES.flatMap((cls) =>
    graph.trafficEdges.flatMap((edge) =>
      [false, true].flatMap((forward) => {
        if (!driven(cls)(edge)) return []
        const { climb } = climbOf(cls, edge, forward)
        return climb <= LANE_CLASS_SPECS[cls].climb
          ? []
          : [`${cls} on edge ${edge} of road ${MAP.roads[graph.edgeRoad(edge)]!.id}: ${climb}`]
      }),
    ),
  )

/** Asserts that every class's network is one connected piece of some size, and, for a class that never turns round, that no spur hangs off its loops. */
export const assertOnePiece = (): void => {
  for (const cls of LANE_CLASSES) {
    const uses = driven(cls),
      edges = graph.trafficEdges.filter(uses)
    assert.ok(edges.length > 100, `${cls}: ${edges.length} edges`)
    const seen = new Set([graph.edgeA(edges[0]!)]),
      open = [...seen]
    for (let node = open.pop(); node !== undefined; node = open.pop())
      for (const edge of graph.edgesAt(node)) {
        if (!uses(edge)) continue
        const other = graph.edgeA(edge) === node ? graph.edgeB(edge) : graph.edgeA(edge)
        if (seen.has(other)) continue
        seen.add(other)
        open.push(other)
      }
    const cut = edges.filter((edge) => !seen.has(graph.edgeA(edge)))
    assert.deepEqual(cut, [], `${cls}: ${cut.length} edges cut off from the rest of its network`)
    if (LANE_CLASS_SPECS[cls].loopsOnly)
      assert.ok(
        peel((edge) => hasLane(cls, edge, false)).every((bits) => bits === 0),
        `${cls}: a spur off its loops`,
      )
  }
}
