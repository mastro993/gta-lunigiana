import assert from "node:assert/strict"
import { test } from "node:test"

import { segmentDistance } from "../../sim/collide.ts"
import { BORE_KERB, ONE_LEVEL, ROAD_LIFT } from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { gridGround } from "../build-ground.ts"
import { endSteps } from "../end-steps.ts"
import type { RoadF } from "../features.ts"

/** A service road's or a path's line at its profile, as the build carries it and as the map ships it. */
const road = (
  id: number,
  cls: "service" | "path",
  w: number,
  pts: ReadonlyArray<number>,
  z: ReadonlyArray<number>,
  lifted?: "bridge" | "tunnel",
): readonly [RoadF, { readonly pts: ReadonlyArray<number>; readonly z: ReadonlyArray<number> }] => [
  {
    id,
    cls,
    w,
    surface: "asphalt",
    private: false,
    ...(lifted === undefined ? {} : { [lifted]: true as const }),
    pts: Array.from({ length: pts.length / 2 }, (_, k) => ({ x: pts[2 * k]!, y: pts[2 * k + 1]! })),
  },
  { pts, z },
]

/** The service deck 5 m wide along y 0 from x 0 east, and the road carrying on west from its end, both at 10 m. */
const BRIDGE = [
  road(1, "service", 5, [0, 0, 30, 0], [10, 10], "bridge"),
  road(2, "service", 5, [-40, 0, 0, 0], [10, 10]),
]
const TOP = 10 + ROAD_LIFT.service

/** The step walls round the ends of `ways`' bridges over ground at `terrain(x)` m, and that ground. */
const scene = (ways: ReadonlyArray<ReturnType<typeof road>>, terrain: (x: number) => number) => {
  const cols = 31,
    rows = 21,
    roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l),
    ground = gridGround(
      {
        cell: 4,
        cols,
        rows,
        x0: -60,
        y0: -40,
        ax: -60,
        ay: -40,
        z: Float64Array.from({ length: cols * rows }, (_, n) => terrain(-60 + (n % cols) * 4)),
      },
      roads,
      lines,
    ),
    { walls, levels } = endSteps(ground, roads, lines)
  return {
    ground,
    walls: levels.map((level, k) => ({
      ax: walls[4 * k]!,
      ay: walls[4 * k + 1]!,
      bx: walls[4 * k + 2]!,
      by: walls[4 * k + 3]!,
      level,
    })),
  }
}

/** Whether someone on ground at `z` touches one of `walls` on the straight way from a to b. */
const stopped = (
  walls: ReturnType<typeof scene>["walls"],
  z: number,
  [ax, ay]: readonly [number, number],
  [bx, by]: readonly [number, number],
) =>
  Array.from({ length: 101 }, (_, q) => [
    ax + ((bx - ax) * q) / 100,
    ay + ((by - ay) * q) / 100,
  ]).some(([x, y]) =>
    walls.some(
      (w) => Math.abs(w.level - z) < ONE_LEVEL && segmentDistance(w, x!, y!) < PERSON_RADIUS,
    ),
  )

// Regression (issue #300): the road's surface, 5 m over the ground, was the only ground past its edge, so
// someone walking out from under the deck, or in from beside it, was lifted onto it.
test("endSteps: someone on the ground 5 m under a deck's end meets a wall wherever the road there would lift them, and nobody on the road meets one", () => {
  const { ground, walls } = scene(BRIDGE, () => 5)
  assert.ok(
    ground.atGrade(-1, 0) - ground.atGrade(1, 0) > 5,
    "the road's end stands over the ground",
  )
  for (const [a, b] of [
    [
      [4, 0],
      [-1, 0],
    ],
    [
      [4, 2],
      [-1, 2],
    ],
    [
      [-3, -6],
      [-3, 0],
    ],
    [
      [3, 6],
      [-2, 1],
    ],
  ] as const)
    assert.ok(stopped(walls, 5, a, b), `no wall from (${a[0]}, ${a[1]}) to (${b[0]}, ${b[1]})`)
  assert.ok(!stopped(walls, TOP, [-20, 0], [20, 0]), "a wall on the road onto the deck")
  assert.ok(!stopped(walls, TOP, [-20, 3.3], [20, 3.3]), "a wall on its verge")
  assert.ok(!stopped(walls, 5, [15, -10], [15, 10]), "a wall under the deck past its last metres")
})

test("endSteps: no wall where the road's edge stands under 0.8 m over the ground", () => {
  assert.deepEqual(scene(BRIDGE, () => 9.5).walls, [])
})

// Regression: the reach of an end was read by the 64 m square it lies in, so walls stood at a road's edge metres from any bridge.
test("endSteps: no wall along a raised road out of the deck's ends' reach, wherever the two lie", () => {
  const far = road(3, "service", 5, [-40, 25, 20, 25], [10, 10]),
    { ground, walls } = scene([...BRIDGE, far], () => 5)
  assert.ok(ground.atGrade(0, 25) - ground.atGrade(0, 20) > 4, "it stands over the ground")
  assert.ok(walls.length > 0, "the deck's end is walled")
  assert.deepEqual(
    walls.filter((w) => w.ay > 15 || w.by > 15),
    [],
  )
})

// Regression: the hill over a tunnel read as another road's edge covering its outer metre, and two walls of Cesena's stood in it;
// and past its carriageway, in the kerb out to the bore's walls, none was looked for.
test("endSteps: no wall in a tunnel's bore under the edge of the road beside its deck's end", () => {
  for (const middle of [5.2, 5.6]) {
    const tunnel = road(3, "service", 5, [-40, middle, 20, middle], [8, 8], "tunnel"),
      { ground, walls } = scene([...BRIDGE, tunnel], () => 9),
      floor = 8 + ROAD_LIFT.service
    assert.ok(ground.atGrade(-3, 0) - ground.atGrade(-3, 4) > 0.8, "a step at the road's edge")
    // Anywhere their body lies inside the bore's walls.
    const room = 2.5 + BORE_KERB - PERSON_RADIUS
    for (let y = middle - room; y <= middle + room; y += 0.1)
      assert.ok(
        !stopped(walls, floor, [-20, y], [10, y]),
        `a wall in the tunnel at y ${middle}, ${(y - middle).toFixed(1)} m off its middle`,
      )
  }
})

test("endSteps: a path meeting the deck's end over the edge of its road stays open to its walkers, the edge walled either side of it", () => {
  // Its last metres climb from 0.95 m under the road, which the road's edge crosses in one step.
  const path = road(3, "path", 1.5, [-9, -9, 0, 0], [9.05, 9.05]),
    { ground, walls } = scene([...BRIDGE, path], () => 5)
  const low = ground.atGrade(-5, -5)
  assert.ok(TOP - low > 0.8 && TOP - low < 1, `${(TOP - low).toFixed(2)} m under the road`)
  assert.ok(!stopped(walls, low, [-6, -6], [-1, -1]), "a wall across the path")
  assert.ok(stopped(walls, 5, [-6, -5], [-6, 0]), "no wall beside it")
})

// The verge of a road that turns 78° onto a short deck, 1.6 m under it where its walkers come nearest
// (issue #246: 262912001 by Sarzana): it leads onto the deck, whatever step it takes there.
test("endSteps: the verge of a road turning onto a deck stays open right round its corner", () => {
  const turning = [
      road(1, "service", 5, [0, 0, 10.7, 0], [10, 10], "bridge"),
      road(2, "service", 5, [-9, -39, 0, 0], [10, 10]),
    ],
    { ground, walls } = scene(turning, (x) => 10 - 0.8 * Math.max(0, Math.min(x, 6)))
  const way: ReadonlyArray<readonly [number, number]> = [
    [2, -6],
    [2, -3.3],
    [6, -3.3],
  ]
  let z = ground.footZ(2, -6, 10)
  const low = z
  for (const [k, b] of way.slice(1).entries()) {
    const a = way[k]!
    for (let q = 1; q <= 100; q++) {
      const x = a[0] + ((b[0] - a[0]) * q) / 100,
        y = a[1] + ((b[1] - a[1]) * q) / 100
      z = ground.footZ(x, y, z)
      assert.ok(!stopped(walls, z, [x, y], [x, y]), `a wall at (${x}, ${y}), ${z.toFixed(2)} m`)
    }
  }
  assert.ok(
    TOP - low > 1 && Math.abs(z - TOP) < 0.05,
    `from ${low.toFixed(2)} m to ${z.toFixed(2)} m`,
  )
})
