import assert from "node:assert/strict"
import { test } from "node:test"

import { segmentDistance } from "../../sim/collide.ts"
import { footReach, ON_DECK, ONE_LEVEL, ROAD_LIFT, vergeOf } from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { gridGround } from "../build-ground.ts"
import { deckWalls } from "../deck-walls.ts"
import type { RoadF } from "../features.ts"
import { traceContours } from "../loops.ts"
import type { Grid } from "../terrain.ts"

/** A 4 m grid of 51 × 21 nodes from (−100, −40), its node at (x, y) at `z(x, y)`. */
const grid = (z: (x: number, y: number) => number): Grid => {
  const cols = 51,
    rows = 21
  return {
    cell: 4,
    cols,
    rows,
    x0: -100,
    y0: -40,
    ax: -100,
    ay: -40,
    z: Float64Array.from({ length: cols * rows }, (_, n) =>
      z(-100 + (n % cols) * 4, -40 + Math.floor(n / cols) * 4),
    ),
  }
}

/** A road of `cls` along the flat line `pts` at its profile `z`, and its line. */
const road = (
  id: number,
  cls: RoadF["cls"],
  w: number,
  pts: ReadonlyArray<number>,
  z: ReadonlyArray<number>,
  bridge = false,
): readonly [RoadF, { readonly pts: ReadonlyArray<number>; readonly z: ReadonlyArray<number> }] => [
  {
    id,
    cls,
    w,
    surface: "asphalt",
    private: false,
    ...(bridge ? { bridge: true as const } : {}),
    pts: Array.from({ length: pts.length / 2 }, (_, k) => ({ x: pts[2 * k]!, y: pts[2 * k + 1]! })),
  },
  { pts, z },
]

/** The valley under the deck: the ground at 10 m beyond |x| 25, falling evenly to 2 m at x 0. */
const VALLEY = (x: number) => 10 - 8 * Math.max(0, 1 - Math.abs(x) / 25)
/** The deck's top, m. */
const TOP = 10 + ROAD_LIFT.tertiary
/** A platform under the deck from x 0 to x 10, 12 m deep across it, its top 9 m a.s.l. */
const PLATFORM = { rings: [[0, -6, 10, -6, 10, 6, 0, 6]], axis: [0, 0, 10, 0], top: [9, 9] }

/**
 * A tertiary road's deck 6.5 m wide along y 0 from x −30 to x 30, its top at TOP, over the VALLEY,
 * its road carrying on at grade both ways; with `paths`, a footpath across under it at x 17.5,
 * 2.5 m under its top, and another at x 21.5, 1.2 m under it; with `platform`, the PLATFORM.
 */
const scene = (paths = false, platform = false) => {
  const g = grid((x) => VALLEY(x))
  const ways = [
    road(1, "tertiary", 6.5, [-30, 0, 0, 0, 30, 0], [10, 10, 10], true),
    road(2, "tertiary", 6.5, [-60, 0, -30, 0], [10, 10]),
    road(3, "tertiary", 6.5, [30, 0, 60, 0], [10, 10]),
    ...(paths
      ? [
          road(4, "path", 1.5, [17.5, -20, 17.5, 20], [VALLEY(17.5), VALLEY(17.5)]),
          road(5, "path", 1.5, [21.5, -20, 21.5, 20], [VALLEY(21.5), VALLEY(21.5)]),
        ]
      : []),
  ]
  const roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l)
  return {
    ways,
    walls: deckWalls(gridGround(g, roads, lines, platform ? [PLATFORM] : []), roads, lines),
  }
}

/** Each of the flat (ax, ay, bx, by) `walls` with its level. */
const each = (w: {
  readonly walls: ReadonlyArray<number>
  readonly levels: ReadonlyArray<number>
}) =>
  w.levels.map((level, k) => ({
    ax: w.walls[4 * k]!,
    ay: w.walls[4 * k + 1]!,
    bx: w.walls[4 * k + 2]!,
    by: w.walls[4 * k + 3]!,
    level,
  }))

/** Where the walls cross the line y = `y` between x `x0` and `x1`, ascending. */
const across = (
  walls: ReturnType<typeof each>,
  y: number,
  x0 = -Infinity,
  x1 = Infinity,
): Array<number> =>
  walls
    .flatMap(({ ax, ay, bx, by }) => {
      if ((ay - y) * (by - y) > 0 || ay === by) return []
      const x = ax + ((bx - ax) * (y - ay)) / (by - ay)
      return x >= x0 && x <= x1 ? [x] : []
    })
    .sort((a, b) => a - b)

test("traceContours rings the region under 0 anticlockwise, its points where the field crosses 0", () => {
  // A disc 2 m round the origin, on a 0.25 m lattice.
  const f = (i: number, j: number) => Math.hypot(i * 0.25, j * 0.25) - 2
  const under: Array<readonly [number, number]> = []
  for (let j = -12; j <= 12; j++)
    for (let i = -12; i <= 12; i++) if (f(i, j) < 0) under.push([i, j])
  const loops = [...traceContours(f, under, 0.25)]
  assert.equal(loops.length, 1)
  const loop = loops[0]!
  assert.deepEqual(loop[0], loop.at(-1), "closed")
  let area = 0
  for (let k = 0; k + 1 < loop.length; k++)
    area += loop[k]![0] * loop[k + 1]![1] - loop[k + 1]![0] * loop[k]![1]
  assert.ok(area > 0, "the disc on the left")
  assert.ok(
    loop.every(([x, y]) => Math.abs(Math.hypot(x, y) - 2) < 0.02),
    "on the circle, between the lattice's nodes",
  )
})

test("deckWalls: the walk walls cross a deck's line where the ground stands PERSON_HEIGHT under its underside and ON_DECK under its top, and run along it past its walkers' reach", () => {
  const walk = each(scene().walls.walk)
  // Under the deck: 2.7 m of room at |x| 17.06, the deck's level at |x| 23.94 (the valley's slope).
  const lines = across(walk, 0, -30, 30)
  assert.equal(lines.length, 4, `the walls cross the deck's line at ${lines.join(", ")}`)
  for (const [x, want] of lines.map((x, k) => [x, [-23.94, -17.06, 17.06, 23.94][k]!] as const))
    assert.ok(Math.abs(x - want) < 0.15, `a wall across the deck at x ${x}, not ${want}`)
  // Beside it, where the ground stands within 2.7 m of its top: at its walkers' reach.
  const reach = footReach("tertiary", 6.5)
  for (const x of [-20, 20]) {
    const sides = walk
      .filter(({ ax, bx }) => Math.min(ax, bx) <= x && Math.max(ax, bx) >= x)
      .map(({ ay, by }) => (ay + by) / 2)
    assert.ok(
      sides.some((y) => Math.abs(y - reach) < 0.15) &&
        sides.some((y) => Math.abs(y + reach) < 0.15),
      `walls beside the deck at x ${x}: ${sides.join(", ")}`,
    )
  }
})

test("deckWalls: the walk walls ring a platform under a deck within a person's height of its underside, as the game stands people on it", () => {
  // The platform's top 1.16 m under the deck's: the walls cross the deck's line at its two ends too.
  const lines = across(each(scene(false, true).walls.walk), 0, -30, 30)
  assert.equal(lines.length, 6, `the walls cross the deck's line at ${lines.join(", ")}`)
  for (const [x, want] of lines.map(
    (x, k) => [x, [-23.94, -17.06, 0, 10, 17.06, 23.94][k]!] as const,
  ))
    assert.ok(Math.abs(x - want) < 0.3, `a wall across the deck at x ${x}, not ${want}`)
})

test("deckWalls: no wall stops anyone on the deck or on its road at grade, and every one stops the ground under the deck by it", () => {
  const { walls, ways } = scene(true)
  for (const [kind, list] of [
    ["walk", each(walls.walk)],
    ["drive", each(walls.drive)],
  ] as const) {
    assert.ok(list.length > 0, `${kind} walls`)
    for (const wall of list) {
      // At least ONE_LEVEL + ON_DECK under the deck's top: its road comes onto it at its level.
      assert.ok(
        wall.level <= TOP - ONE_LEVEL - ON_DECK + 1e-9,
        `a ${kind} wall at ${wall.level} m, the top at ${TOP} m`,
      )
      // The ground just outside it, under the deck's level, within ONE_LEVEL of its level.
      const mx = (wall.ax + wall.bx) / 2,
        my = (wall.ay + wall.by) / 2
      const ground = VALLEY(mx)
      if (Math.abs(mx) < 30 && ground < TOP - ON_DECK && Math.abs(my) < 3)
        assert.ok(
          Math.abs(ground - wall.level) < ONE_LEVEL + 0.25,
          `a ${kind} wall at ${wall.level} m over ground at ${ground.toFixed(2)} m, at (${mx}, ${my})`,
        )
    }
  }
  // The approaches at grade: no wall within their carriageway that a body on them meets.
  for (const [r, line] of ways.slice(1, 3))
    for (let x = line.pts[0]!; x <= line.pts[2]!; x += 0.5)
      for (const wall of [...each(walls.walk), ...each(walls.drive)])
        assert.ok(
          segmentDistance(wall, x, 0) >= r.w / 2 || Math.abs(wall.level - TOP) >= ONE_LEVEL,
          `a wall at ${wall.level} m on road ${r.id} at x ${x}`,
        )
})

test("deckWalls: a footpath passing a level under a deck keeps a corridor through the low space, walled; one nearer its top opens the walls across it", () => {
  const { walls, ways } = scene(true)
  const walk = each(walls.walk)
  for (const [r, line] of ways.slice(3)) {
    const x = line.pts[0]!,
      surface = line.z[0]! + ROAD_LIFT.path
    for (let y = -20; y <= 20; y += 0.25)
      for (const wall of walk)
        assert.ok(
          segmentDistance(wall, x, y) >= r.w / 2 || Math.abs(wall.level - surface) >= ONE_LEVEL,
          `a wall at ${wall.level} m on path ${r.id} at (${x}, ${y}), its surface ${surface.toFixed(2)} m`,
        )
  }
  // The corridor's wall on the low space's side, past its walkers' reach and the corridor's 0.25 m.
  const edge = 17.5 + footReach("path", 1.5) + 0.25
  assert.ok(
    walk.some(
      ({ ax, ay, bx, by }) =>
        Math.abs(ax - edge) < 0.2 && Math.abs(bx - edge) < 0.2 && Math.abs(ay - by) > 1,
    ),
    `no wall along the path's corridor at x ${edge}`,
  )
})

test("deckWalls: a road passing under a deck keeps its carriageway whatever the ground beside it climbs to, a bank in it walled past it", () => {
  // A track 3 m wide across under the deck at x 12, 4.3 m under its top, and a road at grade along
  // x 16.5, 0.8 m under it, whose carriageway reaches 0.55 m into the track's: the ground there
  // climbs to that road's level, within ONE_LEVEL of the deck's top (the A15's approaches beside the
  // tracks under its decks' ends at Aulla).
  const g = grid((x) => VALLEY(x))
  const ways = [
    road(1, "tertiary", 6.5, [-30, 0, 0, 0, 30, 0], [10, 10, 10], true),
    road(2, "tertiary", 6.5, [-60, 0, -30, 0], [10, 10]),
    road(3, "tertiary", 6.5, [30, 0, 60, 0], [10, 10]),
    road(4, "track", 3, [12, -20, 12, 20], [VALLEY(12), VALLEY(12)]),
    road(5, "unclassified", 6.5, [16.5, -20, 16.5, 20], [9.3, 9.3]),
  ]
  const roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l)
  const walls = deckWalls(gridGround(g, roads, lines), roads, lines)
  const surface = VALLEY(12) + ROAD_LIFT.track
  for (const kind of ["walk", "drive"] as const) {
    const list = each(walls[kind])
    assert.ok(list.length > 0, `${kind} walls`)
    for (let y = -6; y <= 6; y += 0.25)
      for (const wall of list)
        assert.ok(
          segmentDistance(wall, 12, y) >= 1.5 - 0.05 || Math.abs(wall.level - surface) >= ONE_LEVEL,
          `a ${kind} wall at ${wall.level} m on the track at (12, ${y}), its surface ${surface.toFixed(2)} m`,
        )
  }
})

/**
 * A walker's way along `path` (flat x, y) over `ways` on the ground `z`, set out at `from` m a.s.l. and
 * keeping to its level: where it first meets a walk wall on its level, and its footing at the last
 * with nothing in its way.
 */
const walkOnto = (
  z: (x: number, y: number) => number,
  ways: ReadonlyArray<ReturnType<typeof road>>,
  path: ReadonlyArray<number>,
  from: number,
) => {
  const roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l)
  const ground = gridGround(grid(z), roads, lines),
    walls = each(deckWalls(ground, roads, lines).walk)
  let at = ground.footZ(path[0]!, path[1]!, from),
    met: { readonly x: number; readonly y: number } | undefined
  for (let k = 0; k + 3 < path.length; k += 2) {
    const dx = path[k + 2]! - path[k]!,
      dy = path[k + 3]! - path[k + 1]!,
      n = Math.ceil(Math.hypot(dx, dy) / 0.05)
    for (let q = 0; q <= n; q++) {
      const x = path[k]! + (dx * q) / n,
        y = path[k + 1]! + (dy * q) / n
      at = ground.footZ(x, y, at)
      if (
        met === undefined &&
        walls.some(
          (w) => segmentDistance(w, x, y) < PERSON_RADIUS && Math.abs(w.level - at) < ONE_LEVEL,
        )
      )
        met = { x, y }
    }
  }
  return { met, at }
}

/**
 * A residential road 4.5 m wide coming from the south, 13° off square, to the start at (0, 0) of a
 * deck 10.7 m long along x, over ground falling `slope` m a metre from the deck's end on; and its
 * walker along `path`, set out at `from` m a.s.l.: by default on the verge on the deck's side, 1.95 m
 * past the end, then on along the deck's verge.
 */
const cornerWalk = (
  slope: number,
  path: ReadonlyArray<number> = [1.95, -6, 1.95, -2.4, 6, -vergeOf("residential", 4.5)],
  from = 10,
) =>
  walkOnto(
    (x) => 10 - slope * Math.max(0, Math.min(x, 6)),
    [
      road(1, "residential", 4.5, [0, 0, 10.7, 0], [10, 10], true),
      road(2, "residential", 4.5, [-9, -39, 0, 0], [10, 10]),
    ],
    path,
    from,
  )
/** The residential deck's top, m. */
const CORNER_TOP = 10 + ROAD_LIFT.residential

test("deckWalls: a road turning onto a short deck leads its verge's walker onto it where the verge dips less than a level under the end", () => {
  // 1.5 m under the top where the walker comes nearest the deck (issue #246: 262912001 by Sarzana).
  const { met, at } = cornerWalk(0.8)
  assert.ok(Math.abs(at - CORNER_TOP) < 0.02, `the walker ends at ${at} m, the top ${CORNER_TOP}`)
  assert.equal(met, undefined, `it meets a wall at (${met?.x}, ${met?.y})`)
})

test("deckWalls: a verge dipping a level or more under a deck's end meets the walls under the deck", () => {
  // 2.24 m under the top on its way: it meets the wall round the end, 3.55 m off the deck's line.
  const { met } = cornerWalk(1.1)
  assert.ok(met !== undefined, "no wall over the ditch")
  assert.ok(Math.abs(met.y + 3.55 + PERSON_RADIUS) < 0.15, `it meets a wall at y ${met.y}`)
})

test("deckWalls: nobody under a deck comes up onto the road at its end where its verge's walkers go by", () => {
  // Straight back to the end from under the deck: from 1.7 m under its top on ground too gentle to drop
  // a level within a body of the wall, so that only its lying under the deck keeps the wall (Cesena's
  // 1414908716); from 2.3 m under, inside the low space; and from 5.3 m under, with headroom, on
  // steeper ground.
  for (const [slope, x, y, from] of [
    [0.4, 4, -0.8, 8.4],
    [0.8, 2.7, -1.2, 7.8],
    [1.3, 4, -2, 4.8],
  ] as const) {
    const { met } = cornerWalk(slope, [x, y, 0, y], from)
    assert.ok(met !== undefined, `no wall between the ground at (${x}, ${y}) and the deck's end`)
  }
})

test("deckWalls: a road reaching a deck's end over a short last segment leads its verge's walker past the walls of the deck beside it", () => {
  // Two service decks 8 m apart leave the two ends of one road, whose last segment is 0.5 m long; the
  // ground at the wall of the farther one is 0.8 m under their tops (issue #246: 1149354824 by Sarzana).
  const verge = vergeOf("service", 3.5)
  const { met, at } = walkOnto(
    (x) => 10 - 0.35 * Math.max(0, Math.min(x + 1, 8)),
    [
      road(1, "service", 3.5, [0, 0, 20, 0], [10, 10], true),
      road(2, "service", 3.5, [-2.2, 8, 20, 10.5], [10, 10], true),
      road(3, "service", 3.5, [-2.2, 8, -1.7, 5.9, -0.5, -0.1, 0, 0], [10, 10, 10, 10]),
    ],
    [0.95, 5.4, 1.9, 0.7, 0, verge, 6, verge],
    10,
  )
  const top = 10 + ROAD_LIFT.service
  assert.ok(Math.abs(at - top) < 0.02, `the walker ends at ${at} m, the top ${top}`)
  assert.equal(met, undefined, `it meets a wall at (${met?.x}, ${met?.y})`)
})

test("deckWalls: nobody beside a deck comes up the sheer side of the road at its end", () => {
  // A path's deck falling away from a service road 7 m wide, whose carriageway ends flat round the
  // deck's end over ground 2 m lower and more: the walker leaves the deck's shade 2 m past the end
  // (issue #246: 427139263 by Sarzana, where the road's side is 3.7 m high).
  const { met } = walkOnto(
    (x) => 8 - 0.2 * Math.max(0, Math.min(x, 8)),
    [
      road(1, "path", 1.5, [0, 0, 7.4, 0], [10, 8.5], true),
      road(2, "service", 7, [-30, 0, 0, 0], [10, 10]),
    ],
    [4, 0, 2, -0.6, 2, -1.6],
    7.2,
  )
  assert.ok(met !== undefined, "no wall between the ground under the deck and the road's edge")
})

// Regression (issue #245): the walls round the cut of the steps 374756566, beside the A15's
// carriageway at grade between two decks at Santo Stefano di Magra, were opened for the walkers on
// that carriageway's verge 4 m over them, and a walker in the cut came up onto the deck.
test("deckWalls: a road meeting a deck's end opens no wall round it that lies a level under its own ground", () => {
  // The deck's far road, at its level, over ground 5 m lower from the deck's end on.
  const ways = [
    road(1, "tertiary", 6.5, [-30, 0, 0, 0, 30, 0], [10, 10, 10], true),
    road(2, "tertiary", 6.5, [-60, 0, -30, 0], [10, 10]),
    road(3, "tertiary", 6.5, [30, 0, 60, 0], [10, 10]),
  ]
  const roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l)
  const ground = gridGround(
    grid((x) => (x < 0 ? VALLEY(x) : 5)),
    roads,
    lines,
  )
  const walk = each(deckWalls(ground, roads, lines).walk)
  for (const side of [-1, 1])
    for (let x = 30.5; x <= 32; x += 0.5) {
      const near = walk.filter((w) => segmentDistance(w, x, side * 3.6) < 0.5)
      assert.ok(
        near.some((w) => Math.abs(w.level - 5) < ONE_LEVEL),
        `no wall stops a walker on the ground at (${x}, ${side * 3.6}) from the road over it`,
      )
      assert.ok(
        near.every((w) => TOP - w.level >= ONE_LEVEL),
        `a wall stops a walker on the road's verge at (${x}, ${side * 3.6})`,
      )
    }
})

// Regression (issue #245): with every wall a level or more under the ground kept, whoever walked a verge
// that slopes down off its road met the next piece of it: 60 of Cesena's deck ends were shut.
test("deckWalls: a road meeting a deck's end opens the walls round it all down a verge that slopes away", () => {
  const ways = [
    road(1, "tertiary", 6.5, [-30, 0, 0, 0, 30, 0], [10, 10, 10], true),
    road(2, "tertiary", 6.5, [-60, 0, -30, 0], [10, 10]),
    road(3, "tertiary", 6.5, [30, 0, 60, 0], [10, 10]),
  ]
  const roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l)
  const ground = gridGround(
    grid((x, y) => VALLEY(x) - 0.2 * Math.abs(y)),
    roads,
    lines,
  )
  const walk = each(deckWalls(ground, roads, lines).walk),
    verge = footReach("tertiary", 6.5)
  for (const side of [-1, 1])
    for (let x = 29; x <= 34; x += 0.25)
      for (let y = 3.5; y <= verge; y += 0.1) {
        const z = ground.atGrade(x, side * y)
        if (TOP - z >= ONE_LEVEL) continue
        assert.ok(
          walk.every(
            (w) =>
              Math.abs(w.level - z) >= ONE_LEVEL ||
              segmentDistance(w, x, side * y) >= PERSON_RADIUS,
          ),
          `a wall stops a walker on the verge at (${x}, ${side * y})`,
        )
      }
})

// Regression (issue #245): at Lunigiana's bridges 798008334 and 849844664 a node 6 m lower lies under
// the deck's end, and a wall kept for the drop beside it reached the verge halfway down the bank.
test("deckWalls: a road meeting a deck's end opens the walls round it on the bank over a hole under its deck", () => {
  const ways = [
    road(1, "tertiary", 6.5, [-30, 0, 0, 0, 31, 0], [10, 10, 10], true),
    road(2, "tertiary", 6.5, [-60, 0, -30, 0], [10, 10]),
    road(3, "tertiary", 6.5, [31, 0, 60, 0], [10, 10]),
  ]
  const roads = ways.map(([r]) => r),
    lines = ways.map(([, l]) => l)
  const ground = gridGround(
    grid((x, y) => (x > 20 && x <= 32 && Math.abs(y) <= 4 ? 7 : 10)),
    roads,
    lines,
  )
  const walk = each(deckWalls(ground, roads, lines).walk)
  const met = []
  for (const side of [-1, 1])
    for (let x = 30; x <= 35; x += 0.25)
      for (let y = 3.5; y <= footReach("tertiary", 6.5); y += 0.1) {
        const z = ground.atGrade(x, side * y)
        // Farther down, over 2 m past the end, its walkers are in the hole.
        if (z < 8.4) continue
        if (
          walk.some(
            (w) =>
              Math.abs(w.level - z) < ONE_LEVEL && segmentDistance(w, x, side * y) < PERSON_RADIUS,
          )
        )
          met.push([x, (side * y).toFixed(1), z.toFixed(2)].join("/"))
      }
  assert.deepEqual(met, [])
})
