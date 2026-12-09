import assert from "node:assert/strict"
import { test } from "node:test"

import type { RailF, RoadF } from "../features.ts"
import type { V } from "../geometry.ts"
import { checkCrossings, slideCrossing, underRail } from "../rail-crossings.ts"

const v = (x: number, y: number, id?: string): V => (id === undefined ? { x, y } : { x, y, id })
const road = (id: number, pts: ReadonlyArray<V>, more: Partial<RoadF> = {}): RoadF => ({
  id,
  cls: "track",
  w: 3,
  surface: "unpaved",
  private: false,
  pts,
  ...more,
})

/** `slideCrossing` on node "lc" of `roads`, the moved rail running along y −1.5 m: its result, the rail and the moves. */
const slid = (roads: ReadonlyArray<RoadF>) => {
  const holders = roads.flatMap((r, at) =>
    r.pts.flatMap((p, i) => (p.id === "lc" ? [{ road: at, i }] : [])),
  )
  const line = [v(400, -1.5), v(600, -1.5)],
    moves = new Map<string, V>()
  return { slid: slideCrossing(line, "lc", new Map([["lc", holders]]), roads, moves), line, moves }
}

// OSM's rail crosses the roads below at node "lc" (500, 1); the CTR moves it 2.5 m south.
test("slideCrossing takes a road that only ends on the rail to where the moved rail is nearest", () => {
  // As driveway 1455968336 at Santo Stefano di Magra, which ends on the Pontremolese short of the CTR's track.
  const r = slid([road(10, [v(500, 20, "r0"), v(500, 1, "lc")])])
  assert.deepEqual(r.slid, { id: "lc", road: 10, shift: 2.5, x: 500, y: -1.5 })
  assert.deepEqual(r.moves.get("lc"), { x: 500, y: -1.5, id: "lc" })
  assert.deepEqual(r.line[1], { x: 500, y: -1.5, id: "lc" })
})

// Regression: a road through the rail that OSM splits into two ways at the crossing node ends on it
// twice, and was taken for one that ends there: bent onto the moved rail where one it does not split
// throws.
test("slideCrossing throws when the moved rail no longer crosses a road through it, split at the node or not", () => {
  // Crossing at 3°: the CTR's track passes south of the road's next vertex.
  const [west, east] = [v(460, 3, "r0"), v(540, -1, "r1")]
  const through = /level crossing lc: the rail no longer crosses its road$/
  assert.throws(() => slid([road(10, [west, v(500, 1, "lc"), east])]), through)
  assert.throws(
    () => slid([road(10, [west, v(500, 1, "lc")]), road(11, [v(500, 1, "lc"), east])]),
    through,
  )
})

// Regression: OSM maps the farm track 205932314 under the Genova–Pisa's bank by Sarzana at layer −1 with no tunnel tag, and the
// build drew it across both tracks at grade, between their vertices, with no level crossing.
test("underRail puts a road OSM lays under at-grade track it crosses with no node in common into a tunnel, and no other", () => {
  const rail: Array<RailF> = [
    { id: 1, pts: [v(0, 0), v(50, 0, "lc"), v(100, 0)] },
    { id: 2, bridge: true, pts: [v(100, 0), v(200, 0)] },
  ]
  const roads = [
    road(10, [v(20, -10), v(20, 10)], { layer: -1 }), // under the track at grade: a tunnel
    road(11, [v(50, -10), v(50, 0, "lc"), v(50, 10)], { layer: -1 }), // a level crossing on a node both share
    road(12, [v(30, -10), v(30, 10)]), // at grade, crossing with no node in common: left to the checks
    road(13, [v(150, -10), v(150, 10)], { layer: -1 }), // under a bridge: at grade already
    road(14, [v(20, 20), v(80, 20)], { layer: -1 }), // crossing no track
  ]
  assert.deepEqual(
    underRail(roads, rail).map((r) => [r.id, r.tunnel === true]),
    [
      [10, true],
      [11, false],
      [12, false],
      [13, false],
      [14, false],
    ],
  )
  // Under or level with the track's own layer: a track on an embankment OSM lays at layer 1 has a road at layer 0 under it,
  // one in a cutting at layer −1 none at −1.
  const raised = [{ ...rail[0]!, layer: 1 }],
    cut = [{ ...rail[0]!, layer: -1 }]
  assert.deepEqual(
    [
      underRail([road(15, [v(20, -10), v(20, 10)])], raised)[0]!.tunnel,
      underRail([roads[0]!], cut)[0]!.tunnel,
    ],
    [true, undefined],
  )
})

// Regression: OSM's bridge 695968769 at Villafranca-Bagnone shares its middle vertex with the service road 1164836137, which runs on
// the ground under it: the road took the rail's level there (a bump of 8 m in its profile, 0.0 m under the deck) and the build made a
// level crossing of it. A vertex shared with a rail bridge is the road's own: the roads at grade holding it keep it between them.
test("underRail unshares a vertex a road at grade holds with a rail bridge, for every road at grade holding it, and no other", () => {
  const rail: Array<RailF> = [
    { id: 1, pts: [v(0, 0), v(50, 0, "lc"), v(100, 0)] },
    { id: 2, bridge: true, pts: [v(100, 0), v(150, 0, "b"), v(200, 0, "e")] },
  ]
  const roads = [
    road(10, [v(150, -20), v(150, 0, "b"), v(150, 20)]), // under the bridge, with a vertex on it
    road(11, [v(150, 0, "b"), v(170, 40)]), // another road at grade meeting it there: a junction they keep
    road(12, [v(50, -10), v(50, 0, "lc"), v(50, 10)]), // a level crossing on at-grade rail
    road(13, [v(200, 0, "e"), v(220, 10)], { bridge: true }), // a road bridge joining the deck's end
  ]
  const out = underRail(roads, rail)
  assert.deepEqual(
    out.map((r) => r.pts.map((p) => p.id)),
    [
      [undefined, "under:b", undefined],
      ["under:b", undefined],
      [undefined, "lc", undefined],
      ["e", undefined],
    ],
  )
  // Only the id changes.
  assert.deepEqual(
    out[0]!.pts.map((p) => [p.x, p.y]),
    roads[0]!.pts.map((p) => [p.x, p.y]),
  )
})

// Regression: the CTR of 2019 maps a level crossing (AGE 0122, sheet 25C34) at Filattiera's station,
// where OSM lays the road under the Pontremolese (way 86019862, tunnel=yes): no node to hold.
test("checkCrossings takes a CTR crossing a road passes under or over as no level crossing, and throws on an empty one", () => {
  const rail: Array<RailF> = [{ id: 1, pts: [v(0, 0), v(100, 0)] }]
  const box = { src: "X", rings: [[45, -5, 55, -5, 55, 5, 45, 5]] }
  const across = (more: Partial<RoadF>) => [road(10, [v(50, -20), v(50, 20)], more)]
  assert.doesNotThrow(() => checkCrossings(rail, across({ tunnel: true }), [box]))
  assert.doesNotThrow(() => checkCrossings(rail, across({ bridge: true }), [box]))
  assert.doesNotThrow(() => checkCrossings([{ ...rail[0]!, bridge: true }], across({}), [box]))
  // A road at grade crossing the track with no node in common, or no road at all: a lost crossing.
  assert.throws(
    () => checkCrossings(rail, across({}), [box]),
    /CTR level crossing X holds no level-crossing node/,
  )
  assert.throws(
    () => checkCrossings(rail, [], [box]),
    /CTR level crossing X holds no level-crossing node/,
  )
  // A tunnel crossing the track outside the polygon excuses nothing.
  assert.throws(
    () => checkCrossings(rail, [road(10, [v(80, -20), v(80, 20)], { tunnel: true })], [box]),
    /CTR level crossing X holds no level-crossing node/,
  )
})
