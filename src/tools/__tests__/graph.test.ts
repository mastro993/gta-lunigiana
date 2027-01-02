import assert from "node:assert/strict"
import { test } from "node:test"

import type { RoadF } from "../features.ts"
import { segDist2, type V } from "../geometry.ts"
import { buildGraph } from "../graph.ts"

const road = (id: number, pts: ReadonlyArray<readonly [number, number, string]>): RoadF => ({
  id,
  cls: "service",
  w: 3.5,
  surface: "asphalt",
  private: false,
  pts: pts.map(([x, y, id]) => ({ x, y, id })),
})

// Regression: a driveway OSM ends 2.39 m from the Lucca–Aulla line by Aulla station put a lane and
// a verge on the track, and the build threw. A dead end on the track is no place to stop or walk to.
test("buildGraph drops a dead end's tip on the running track from traffic and walkers", () => {
  // A square loop of four 20 m roads, and a 20 m spur off it whose tip (x 40) stands on the track.
  const roads = [
    road(1, [
      [0, 0, "a"],
      [20, 0, "b"],
    ]),
    road(2, [
      [20, 0, "b"],
      [20, 20, "c"],
    ]),
    road(3, [
      [20, 20, "c"],
      [0, 20, "d"],
    ]),
    road(4, [
      [0, 20, "d"],
      [0, 0, "a"],
    ]),
    road(5, [
      [20, 0, "b"],
      [40, 0, "e"],
    ]),
  ]
  const roadsOf = (g: ReturnType<typeof buildGraph>, ids: ReadonlyArray<number>) =>
    new Set(ids.map((e) => roads[g.edges[3 * e + 2]!]!.id))
  const open = buildGraph(roads, () => true)
  assert.deepEqual(roadsOf(open, open.traffic), new Set([1, 2, 3, 4, 5]))
  const railed = buildGraph(
    roads,
    () => true,
    (x) => x > 39,
  )
  assert.deepEqual(roadsOf(railed, railed.traffic), new Set([1, 2, 3, 4]))
  assert.deepEqual(roadsOf(railed, railed.walk), new Set([1, 2, 3, 4]))
})

// Regression: Bagnone's path 542096989 ends on the play area's edge 8.06 m past its last vertex, and
// the 8 m that a dead end on the edge stops short put the new end a few cm from that vertex: two
// nodes at one point (to 0.1 m) with an edge of no length between them, which the map's check of
// the graph (every edge has a length) caught.
test("buildGraph's dead end on the edge stops at the vertex it would stop within a cell of, not at a node beside it", () => {
  const roads = [
    {
      ...road(1, []),
      cls: "path" as const,
      // the last segment is 8.03 m: the trim's end lands 3 cm past vertex b
      pts: [
        { x: 0, y: 0, id: "a" },
        { x: 0, y: 20, id: "b" },
        { x: 0, y: 28.03 },
      ],
    },
  ]
  const g = buildGraph(roads, () => true)
  assert.deepEqual(g.xy, [0, 0, 0, 20])
  assert.deepEqual(g.edges, [0, 1, 0])
  // 0.2 m farther in the trim keeps its own node
  const apart = buildGraph(
    [{ ...roads[0]!, pts: [roads[0]!.pts[0]!, roads[0]!.pts[1]!, { x: 0, y: 28.2 }] }],
    () => true,
  )
  assert.deepEqual(apart.xy, [0, 0, 0, 20, 0, 20.2])
})

// Regression (#21): a junction of two tertiary roads 0.17 m inside the play area's outline, where
// its walls stand, which the 0.2 m stub of the road leaving it did not cap: a car on either road
// touched the wall within its first metre.
test("buildGraph leaves an edge a wall stands within a metre of to no traffic, and walkers keep it", () => {
  // A loop of four 20 m roads, one of which runs along a wall (y < 1, x 5–15), and a 20 m road off it.
  const roads = [
    road(1, [
      [0, 0, "a"],
      [20, 0, "b"],
    ]),
    road(2, [
      [20, 0, "b"],
      [20, 20, "c"],
    ]),
    road(3, [
      [20, 20, "c"],
      [0, 20, "d"],
    ]),
    road(4, [
      [0, 20, "d"],
      [0, 0, "a"],
    ]),
    road(5, [
      [20, 20, "c"],
      [20, 40, "e"],
    ]),
  ]
  const roadsOf = (g: ReturnType<typeof buildGraph>, ids: ReadonlyArray<number>) =>
    new Set(ids.map((e) => roads[g.edges[3 * e + 2]!]!.id))
  const open = buildGraph(roads, () => true)
  assert.deepEqual(roadsOf(open, open.traffic), new Set([1, 2, 3, 4, 5]))
  const walled = buildGraph(
    roads,
    () => true,
    () => false,
    (x, y) => !(y < 1 && x > 5 && x < 15),
  )
  // The edge along y 0 is no traffic's; the road off the loop at its far corner is.
  assert.deepEqual(roadsOf(walled, walled.traffic), new Set([2, 3, 4, 5]))
  assert.deepEqual(roadsOf(walled, walled.walk), new Set([1, 2, 3, 4, 5]))
})

test("buildGraph drops a spur edge by edge back to the first node with room for a car to turn", () => {
  // A square loop of four 20 m roads, and a spur of five 20 m roads off it, each ending at x 40…120:
  // a car turns at x 60 or nearer, so the three roads past it go, tip first, and the walkers keep all.
  const loop: Array<RoadF> = [
    road(1, [
      [0, 0, "a"],
      [20, 0, "b"],
    ]),
    road(2, [
      [20, 0, "b"],
      [20, 20, "c"],
    ]),
    road(3, [
      [20, 20, "c"],
      [0, 20, "d"],
    ]),
    road(4, [
      [0, 20, "d"],
      [0, 0, "a"],
    ]),
  ]
  const spur = [40, 60, 80, 100, 120].map((x, k) =>
    road(5 + k, [
      [x - 20, 0, x === 40 ? "b" : `s${x - 20}`],
      [x, 0, `s${x}`],
    ]),
  )
  const roads = [...loop, ...spur]
  const g = buildGraph(roads, (x) => x <= 60)
  const roadsOf = (ids: ReadonlyArray<number>) =>
    new Set(ids.map((e) => roads[g.edges[3 * e + 2]!]!.id))
  assert.deepEqual(roadsOf(g.traffic), new Set([1, 2, 3, 4, 5, 6]))
  assert.deepEqual(roadsOf(g.walk), new Set([1, 2, 3, 4, 5, 6, 7, 8, 9]))
})

// A bend's curve has a vertex every metre or two: an edge for each would leave a driver, who sees two edges ahead, a few metres.
test("buildGraph takes a curve between OSM's vertices in chords within 0.5 m of it, with a node at each of OSM's", () => {
  const arc = Array.from({ length: 31 }, (_, k): V => {
    const a = (k * Math.PI) / 60
    return {
      x: 30 * Math.sin(a),
      y: 30 - 30 * Math.cos(a),
      ...(k % 30 === 0 || k === 2 ? { id: `n${k}` } : { curve: true }),
    }
  })
  const g = buildGraph([{ ...road(1, []), pts: arc }], () => true)
  assert.deepEqual(
    [...g.ids.keys()].filter((id) => id.startsWith("n")),
    ["n0", "n2", "n30"],
  )
  const edges = g.edges.length / 3
  assert.ok(edges >= 4 && edges < 10, `${edges} edges`)
  for (const v of arc) {
    const d2 = Array.from({ length: edges }, (_, e) => {
      const [a, b] = [g.edges[3 * e]!, g.edges[3 * e + 1]!]
      return segDist2(v.x, v.y, g.xy[2 * a]!, g.xy[2 * a + 1]!, g.xy[2 * b]!, g.xy[2 * b + 1]!).d2
    })
    // And half a cell of the map's 0.1 m grid, which the nodes stand on.
    assert.ok(Math.sqrt(Math.min(...d2)) <= 0.5 + 0.08)
  }
})
