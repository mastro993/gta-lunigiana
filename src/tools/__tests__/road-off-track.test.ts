import assert from "node:assert/strict"
import { test } from "node:test"

import { laneOffset } from "../../sim/map/kinds.ts"
import type { V } from "../geometry.ts"
import { moveOffTrack } from "../road-off-track.ts"

/** A straight running track along y = 0 whose vertices are "t0", "t1" and "t2". */
const track = [
  {
    pts: [
      { x: -100, y: 0, id: "t0" },
      { x: 0, y: 0, id: "t1" },
      { x: 100, y: 0, id: "t2" },
    ],
  },
]
let roadIds = 0
/** A road along `pts`, its vertices numbered "<road>.0", "<road>.1", ... */
const road = (
  pts: ReadonlyArray<readonly [number, number]>,
  extra: { cls?: string; w?: number; bridge?: true; tunnel?: true } = {},
) => {
  const id = ++roadIds
  return {
    id,
    cls: "tertiary",
    w: 6.5,
    ...extra,
    pts: pts.map(([x, y], i): V => ({ x, y, id: `${id}.${i}` })),
  }
}
/** How far the road's nearer lane runs from the track along y = 0, m (the road lies north of it). */
const laneGap = (r: ReturnType<typeof road>) => Math.min(...r.pts.map((v) => v.y)) - laneOffset(r)

test("moveOffTrack moves a road beside the track out until its lane clears 2.8 m, square to the track", () => {
  // Tertiary, 6.5 m wide: lanes 1.825 m out. At y = 4 the lane runs 2.175 m from the rail.
  const roads = [
    road([
      [-40, 4],
      [0, 4],
      [40, 4],
    ]),
  ]
  const moved = moveOffTrack(roads, track, [], [], () => 0)
  assert.equal(moved.length, 1)
  assert.equal(moved[0]!.road, roads[0]!.id)
  assert.ok(laneGap(roads[0]!) >= 2.8, "its lane clears the rule")
  assert.ok(laneGap(roads[0]!) < 2.8 + 0.3, "and no more than a margin past it")
  assert.ok(Math.abs(moved[0]!.moved - (roads[0]!.pts[0]!.y - 4)) < 1e-9, "reports the move")
  assert.deepEqual(
    roads[0]!.pts.map((v) => [v.x, v.id]),
    [
      [-40, `${roads[0]!.id}.0`],
      [0, `${roads[0]!.id}.1`],
      [40, `${roads[0]!.id}.2`],
    ],
    "along the normal: x and ids kept",
  )
})

test("moveOffTrack leaves a road clear of the track as it is", () => {
  const near = road([
      [-40, 4],
      [40, 4],
    ]),
    clear = road([
      [-40, 9],
      [40, 9],
    ])
  const clearBefore = clear.pts
  const moved = moveOffTrack([near, clear], track, [], [], () => 0)
  assert.equal(moved.length, 1)
  assert.equal(clear.pts, clearBefore, "the road clear of the track is the same object")
})

test("moveOffTrack leaves a road on a platform and a level crossing alone", () => {
  const onPlatform = road([
    [-40, 4],
    [40, 4],
  ])
  // A road crossing the line at its vertex "t1" is a level crossing: its lanes run beside the
  // track within 15 m of it.
  const crossing = road([
    [0, -40],
    [0, 0],
    [0, 40],
  ])
  crossing.pts[1] = { x: 0, y: 0, id: "t1" }
  const all = [crossing, onPlatform]
  const before = all.map((r) => r.pts)
  const moved = moveOffTrack(all, track, [], [[[-50, 1, 50, 1, 50, 7, -50, 7]]], () => 0)
  assert.deepEqual(moved, [])
  assert.deepEqual(
    all.map((r) => r.pts),
    before,
  )
})

test("moveOffTrack leaves a bridge's or tunnel's deck alone, but moves its end at grade beside the track", () => {
  const along = [
    [-40, 4],
    [0, 4],
    [40, 4],
  ] as const
  const bridge = road(along, { bridge: true }),
    tunnel = road(along, { tunnel: true })
  const roads = [bridge, tunnel]
  const moved = moveOffTrack(roads, track, [], [], () => 0)
  assert.equal(moved.length, 2)
  for (const r of roads) {
    assert.equal(r.pts[1]!.y, 4, "the deck's middle stays")
    assert.ok(r.pts[0]!.y > 4 && r.pts[2]!.y > 4, "its two ends move off the track")
  }
})

test("moveOffTrack leaves a road crossing the line between its vertices alone: it passes over or under", () => {
  const over = road([
    [0, -40],
    [0, 40],
  ])
  const before = over.pts
  assert.deepEqual(
    moveOffTrack([over], track, [], [], () => 0),
    [],
  )
  assert.equal(over.pts, before)
})

test("moveOffTrack keeps roads sharing a vertex joined, whatever their class", () => {
  const main = road([
      [-40, 4],
      [0, 4],
      [40, 4],
    ]),
    side = road([
      [0, 4],
      [0, 30],
    ]),
    footway = road(
      [
        [0, 4],
        [-20, 30],
      ],
      { cls: "footway" },
    ),
    gate = road([
      [0, 4],
      [20, 30],
    ])
  for (const r of [side, footway, gate]) r.pts[0] = main.pts[1]!
  const roads = [main, side, { ...gate, private: true }, footway]
  moveOffTrack(roads, track, [], [], () => 0)
  assert.ok(roads[0]!.pts[1]!.y > 4)
  roads
    .slice(1)
    .forEach((r, i) =>
      assert.deepEqual(
        r.pts[0],
        roads[0]!.pts[1],
        `road ${i + 1} (${r.cls}${"private" in r ? ", private" : ""}) starts where the main road's vertex went`,
      ),
    )
})

test("moveOffTrack leaves what the graph drops or never drives: a dead end's tip on the track, a path, a road over a tunnel", () => {
  const tip = road([
      [-40, 12],
      [-20, 12],
      [-20, 1],
    ]),
    path = road(
      [
        [-40, 2],
        [40, 2],
      ],
      { cls: "path" },
    ),
    over = road([
      [70, 3],
      [90, 3],
    ])
  const all = [tip, path, over]
  const before = all.map((r) => r.pts)
  // A tunnel under the road at x = 80: the road crosses over it.
  const tunnel = {
    pts: [
      { x: 80, y: -20 },
      { x: 80, y: 20 },
    ],
  }
  assert.deepEqual(
    moveOffTrack(all, track, [tunnel], [], () => 0),
    [],
  )
  assert.deepEqual(
    all.map((r) => r.pts),
    before,
  )
})

test("moveOffTrack leaves a road standing 2 m or more over the track's ground: two levels", () => {
  const raised = road([
    [-40, 4],
    [40, 4],
  ])
  const before = raised.pts
  assert.deepEqual(
    moveOffTrack([raised], track, [], [], (_x, y) => (y > 2 ? 3 : 0)),
    [],
  )
  assert.equal(raised.pts, before)
})
