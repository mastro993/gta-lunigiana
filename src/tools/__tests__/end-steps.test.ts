import assert from "node:assert/strict"
import { test } from "node:test"

import { moveCircles, segmentDistance } from "../../sim/collide.ts"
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

/** The step walls round the ends of `ways`' bridges over ground at `terrain(x, y)` m, and that ground. */
const scene = (
  ways: ReadonlyArray<ReturnType<typeof road>>,
  terrain: (x: number, y: number) => number,
) => {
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
        z: Float64Array.from({ length: cols * rows }, (_, n) =>
          terrain(-60 + (n % cols) * 4, -40 + Math.floor(n / cols) * 4),
        ),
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

/** Whether someone on ground at `z` touches one of `walls` at (x, y). */
const touches = (walls: ReturnType<typeof scene>["walls"], z: number, x: number, y: number) =>
  walls.some((w) => Math.abs(w.level - z) < ONE_LEVEL && segmentDistance(w, x, y) < PERSON_RADIUS)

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
  ]).some(([x, y]) => touches(walls, z, x!, y!))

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

/** The verge of a road turning 78° onto a short deck, `fall` m down for each metre along the deck, and the walk along it. */
const turning = (fall: number) => {
  const { ground, walls } = scene(
    [
      road(1, "service", 5, [0, 0, 10.7, 0], [10, 10], "bridge"),
      road(2, "service", 5, [-9, -39, 0, 0], [10, 10]),
    ],
    (x) => 10 - fall * Math.max(0, Math.min(x, 6)),
  )
  const way: ReadonlyArray<readonly [number, number]> = [
    [2, -6],
    [2, -3.3],
    [6, -3.3],
  ]
  let z = ground.footZ(2, -6, 10),
    lift = 0,
    walled = false
  for (const [k, b] of way.slice(1).entries()) {
    const a = way[k]!
    for (let q = 1; q <= 100; q++) {
      const x = a[0] + ((b[0] - a[0]) * q) / 100,
        y = a[1] + ((b[1] - a[1]) * q) / 100,
        was = z
      z = ground.footZ(x, y, z)
      lift = Math.max(lift, z - was)
      walled ||= touches(walls, was, x, y)
    }
  }
  return { lift, walled, onto: Math.abs(z - TOP) < 0.05 }
}

test("endSteps: the verge of a road turning onto a deck stays open right round its corner, but where it is a metre or more under the road", () => {
  const shallow = turning(0.4)
  assert.ok(shallow.onto && shallow.lift > 0.8 && shallow.lift < 1, `${shallow.lift} m in one step`)
  assert.ok(!shallow.walled, "a wall across it")
  // Someone from under the deck comes up the same way (issue #300: 262912001 by Sarzana, 1.5 m).
  const deep = turning(0.8)
  assert.ok(deep.onto && deep.lift > 1, `${deep.lift} m in one step`)
  assert.ok(deep.walled, "no wall where it lifts its walkers")
})

/**
 * The first walk that lifts its walker a metre or more in a step, out from the ground under the deck of a scene, `w` m wide
 * from its end at (0, 0) along the unit (ux, uy), toward a point 1 m past the end; one a wall stops goes no farther.
 */
const lifted = (
  { ground, walls }: ReturnType<typeof scene>,
  w: number,
  [ux, uy]: readonly [number, number],
) => {
  const at = (along: number, left: number) =>
    [ux * along - uy * left, uy * along + ux * left] as const
  for (let along = 1.5; along <= 8; along += 0.25)
    for (let from = -4; from <= 4; from++)
      for (let to = -8; to <= 8; to++) {
        const [ax, ay] = at(along, (from * w) / 8),
          [bx, by] = at(-1, (to * w) / 8),
          paces = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.1)
        let z = ground.atGrade(ax, ay)
        for (let q = 0; q <= paces; q++) {
          const x = ax + ((bx - ax) * q) / paces,
            y = ay + ((by - ay) * q) / paces,
            next = ground.footZ(x, y, z)
          if (touches(walls, z, x, y)) break
          if (next - z >= 1)
            return `${(next - z).toFixed(2)} m at (${x.toFixed(2)}, ${y.toFixed(2)}) from (${ax.toFixed(2)}, ${ay.toFixed(2)})`
          z = next
        }
      }
  return undefined
}

// Regression (issue #300): the motorway 520616095, 24 m wide, reaches 5 m in under the end of the service bridge 100468174
// from where it widens, and no wall stood more than a metre in from its edge.
test("endSteps: nobody on the ground is lifted at a deck's end that a wide road reaches far in under", () => {
  const ways = [
    road(1, "service", 3.5, [0, 0, 16.4, 24.2], [10, 10], "bridge"),
    road(2, "service", 5, [-11.5, -18.4, 0, 0], [10, 10]),
    road(3, "service", 10, [-11.5, 21.8, 7.8, 4], [5, 5]),
    road(4, "service", 24, [7.8, 4, 19.3, -7], [5, 5]),
  ]
  assert.equal(
    lifted(
      scene(ways, () => 5),
      3.5,
      [0.561, 0.828],
    ),
    undefined,
  )
})

// Regression (issue #300): at the SS1's fork by Sarzana (86257908) the edges of two roads on two levels cross, where their
// surfaces blend into a ramp a few tenths of a metre wide with a flat foot along either edge, which read as no step.
test("endSteps: nobody on the ground is lifted where the edge of a road crosses under that of the road at a deck's end", () => {
  const ways = [
    road(1, "service", 12, [0, 0, 29.1, -7.4], [19, 19], "bridge"),
    road(
      2,
      "service",
      11.6,
      [0, 0, -4.2, 1.4, -8.3, 2.7, -12.5, 4.1, -29, 9.5],
      [19, 19, 19, 19, 19],
    ),
    road(3, "service", 8.4, [15, -30, -1.6, 30], [14, 14]),
  ]
  assert.equal(
    lifted(
      scene(ways, () => 12),
      12,
      [0.969, -0.246],
    ),
    undefined,
  )
})

/** The first place in the box (x0, y0, x1, y1), every 0.05 m, where a pace one of 16 ways lifts someone on the ground a metre or more, clear of every wall. */
const hop = (
  { ground, walls }: ReturnType<typeof scene>,
  [x0, y0, x1, y1]: readonly [number, number, number, number],
) => {
  for (let x = x0; x <= x1; x += 0.05)
    for (let y = y0; y <= y1; y += 0.05) {
      const z = ground.atGrade(x, y)
      if (touches(walls, z, x, y)) continue
      for (let way = 0; way < 16; way++) {
        const next = ground.footZ(
          x + 0.1 * Math.cos((way * Math.PI) / 8),
          y + 0.1 * Math.sin((way * Math.PI) / 8),
          z,
        )
        if (next - z >= 1)
          return `${(next - z).toFixed(2)} m from (${x.toFixed(2)}, ${y.toFixed(2)}), heading ${way}/16`
      }
    }
  return undefined
}

// Regression (issue #300): the round end of the path past the deck of 1311443757 shows as a tip less than half a metre wide, whose
// edge was read at one point alone, which gave no wall.
test("endSteps: the tip of a path's end showing past its deck is walled, though its edge steps at one point alone", () => {
  const ways = [
    road(1, "path", 1.5, [0, 0, 26.6, -21.4], [10, 10], "bridge"),
    road(2, "path", 1.5, [5.5, 29.4, 0, 0], [10, 10]),
  ]
  assert.equal(
    hop(
      scene(ways, (_, y) => Math.max(3, Math.min(10, 10 + 1.1 * y))),
      [-1, -1.2, 0, -0.4],
    ),
    undefined,
  )
})

// Regression (issue #300): the verge at the end of 1121048854 takes a step of 0.98 m square to the road's edge, on ground falling
// away from it, and lifted whoever crossed it at a slant 1.01 m.
test("endSteps: a verge that lifts whoever crosses its road's edge at a slant a metre is walled", () => {
  const ways = [
    road(1, "service", 3.5, [0, 0, 0.8, 15.5], [10, 10], "bridge"),
    road(2, "service", 3.5, [30, 3.3, 0, 0], [10, 10]),
  ]
  assert.equal(
    hop(
      scene(ways, (_, y) => Math.max(4, Math.min(9.9, 12.6 - y))),
      [2.8, 2.2, 3.8, 2.8],
    ),
    undefined,
  )
})

// Regression (issue #300): a wall rounded to a few centimetres outside the edge pushed whoever stepped off the path past the end of
// the path bridge 314323375 back up onto it.
test("endSteps: nobody who steps down off a path past its deck's end is pushed back up onto it", () => {
  const ways = [
      road(1, "path", 1.5, [0, 0, -4.8, 7.7], [10, 10], "bridge"),
      road(2, "path", 1.5, [0, 0, 3.3, -5.2], [10, 10]),
    ],
    { ground, walls } = scene(ways, () => 8.4)
  for (let from = 0.5; from <= 5; from += 0.25)
    for (let way = 0; way < 32; way++) {
      let at = { x: 0.535 * from, y: -0.843 * from },
        z = ground.footZ(at.x, at.y, 10)
      const step = {
        x: 0.05 * Math.cos((way * Math.PI) / 16),
        y: 0.05 * Math.sin((way * Math.PI) / 16),
      }
      for (let q = 0; q < 80; q++) {
        const met = walls.filter((w) => Math.abs(w.level - z) < ONE_LEVEL)
        at = moveCircles(at, [{ x: 0, y: 0 }], step, PERSON_RADIUS, met).position
        const next = ground.footZ(at.x, at.y, z)
        assert.ok(
          next - z < 1,
          `lifted ${(next - z).toFixed(2)} m at (${at.x.toFixed(2)}, ${at.y.toFixed(2)})`,
        )
        z = next
      }
    }
})
