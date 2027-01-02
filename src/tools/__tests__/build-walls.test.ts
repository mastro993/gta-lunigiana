import assert from "node:assert/strict"
import { test } from "node:test"

import { wallsOf } from "../../sim/map/__tests__/wall-kinds.ts"
import type { Area } from "../../sim/map/index.ts"
import type { BuildingF, RoadF } from "../features.ts"
import { inRings, ringBox, segDist2 } from "../geometry.ts"
import { type DmGrid, GRID_CELL as CELL, gridLattice } from "../terrain.ts"
import { buildWalls as build } from "../walls.ts"
import { segments } from "./wall-segments.ts"

/** `buildWalls`, its one list seen a kind at a time. */
const buildWalls = (...args: Parameters<typeof build>) => {
  const { list, driveShore } = build(...args),
    walk = wallsOf(list, "walk"),
    drive = wallsOf(list, "drive")
  return {
    walk: walk.walls,
    shore: wallsOf(list, "shore").walls,
    drive: drive.walls,
    driveShore,
    levels: { walk: walk.levels, drive: drive.levels },
  }
}

/** No bridge, so no parapet and no wall under a deck; no tunnel, so no bore wall and no tunnel's level; no building's floor. */
const NO_PARAPETS = { walls: [], levels: [], onFoot: [] },
  NO_BORES = NO_PARAPETS,
  NOTHING_UNDER = { walk: NO_PARAPETS, drive: NO_PARAPETS },
  NO_HEIGHTS = { floors: [], level: () => Number.NaN, terrain: () => 0 }

/**
 * Flat ground at `z` m from (x0, y0) to (x1, y1), whole cells of the region's grid. Each scene stands on its own piece: the
 * region's whole grid, 130 million nodes, took 271 s on a CI runner for walls none of these tests read.
 */
const flat = (
  [x0, y0, x1, y1]: readonly [number, number, number, number],
  z = 0,
): DmGrid & { readonly dm: Int16Array } => {
  const cols = (x1 - x0) / CELL + 1,
    rows = (y1 - y0) / CELL + 1
  return { ...gridLattice(), x0, y0, cols, rows, dm: new Int16Array(cols * rows).fill(10 * z) }
}

/** Points every metre or less along each of the walls' segments. */
const samples = (flat: ArrayLike<number>) =>
  segments(flat).flatMap(([ax, ay, bx, by]) => {
    const n = Math.max(1, Math.ceil(Math.hypot(bx! - ax!, by! - ay!)))
    return Array.from(
      { length: n + 1 },
      (_, k) => [ax! + ((bx! - ax!) * k) / n, ay! + ((by! - ay!) * k) / n] as const,
    )
  })

/** Distance from (x, y) to the nearest edge of an area's outer ring, m. */
const toOutline = (area: Area, x: number, y: number) => {
  const ring = area.rings[0]!
  let best = Infinity
  for (let k = 0, n = ring.length; k < n; k += 2)
    best = Math.min(
      best,
      segDist2(x, y, ring[k]!, ring[k + 1]!, ring[(k + 2) % n]!, ring[(k + 3) % n]!).d2,
    )
  return Math.sqrt(best)
}

/** How far simplifying moves a traced wall (walls.ts's SLACK), m. */
const SLACK = 1.5
/** How deep the river polygon below is carved under the flat ground round it, m: a step needs about 8.4 m to read steeper than 35° over the slope's 12 m baseline. */
const CARVE = 10

// On flat ground at 0 m: a pond, and a river bend carved CARVE under it, node by node inside its
// outline, 3 km apart and far from the play area's outline.
const LAKE: Area = {
  kind: "lake",
  level: 0,
  rings: [[1000, -2000, 1060, -1990, 1080, -1940, 1040, -1900, 990, -1930]],
}
const RIVER: Area = {
  kind: "river",
  waters: [0],
  rings: [
    [
      2000, 1000, 2100, 1010, 2190, 1060, 2230, 1140, 2195, 1155, 2160, 1090, 2090, 1048, 1995,
      1040,
    ],
  ],
}
/** A river polygon whose river the map does not hold: still water at its level, its bed only shelving. */
const STILL: Area = { kind: "river", level: -CARVE, rings: [] }
const walled = () => {
  const g = flat([800, -2200, 2400, 1400]),
    [x0, y0, x1, y1] = ringBox(RIVER.rings[0]!)
  for (let j = Math.floor((y0 - g.y0) / CELL); j <= Math.ceil((y1 - g.y0) / CELL); j++)
    for (let i = Math.floor((x0 - g.x0) / CELL); i <= Math.ceil((x1 - g.x0) / CELL); i++)
      if (inRings(RIVER.rings, g.x0 + i * CELL, g.y0 + j * CELL)) g.dm[j * g.cols + i] = -CARVE * 10
  const walls = (areas: ReadonlyArray<Area>) =>
    buildWalls(g, [], [], [], [], areas, NO_PARAPETS, NO_BORES, NOTHING_UNDER, NO_HEIGHTS)
  return {
    /** With both areas. */
    both: walls([LAKE, RIVER]),
    /** The same ground with no river polygon over its carve. */
    lakeOnly: walls([LAKE]),
    /** The same polygon holding still water, its river not in the map: carved as a lake is. */
    still: walls([LAKE, { ...STILL, rings: RIVER.rings }]),
  }
}
let built: ReturnType<typeof walled> | undefined
/** The walls of the pond and the river bend, built once. */
const pondAndBend = () => (built ??= walled())

test("buildWalls rings a lake with shore walls along its outline, and no walk or drive wall in it", () => {
  const { both } = pondAndBend()
  // What lies within 100 m of its outline: the whole lake, about 90 m across, and round it.
  const byLake = (flat: ArrayLike<number>) =>
    samples(flat).filter(([x, y]) => toOutline(LAKE, x, y) < 100)
  // Its shore: the walls traced round the cells whose centre it holds, simplified by SLACK.
  const near = CELL + SLACK
  const shore = byLake(both.shore)
  assert.ok(shore.length > 0, "the lake has a shore")
  for (const [x, y] of shore)
    assert.ok(toOutline(LAKE, x, y) <= near, `shore at (${x}, ${y}) strays from the outline`)
  const ring = LAKE.rings[0]!
  for (let k = 0, n = ring.length; k < n; k += 2)
    for (let t = 0; t < 1; t += 0.05) {
      const x = ring[k]! + (ring[(k + 2) % n]! - ring[k]!) * t,
        y = ring[k + 1]! + (ring[(k + 3) % n]! - ring[k + 1]!) * t
      assert.ok(
        shore.some(([sx, sy]) => Math.hypot(sx - x, sy - y) <= near),
        `no shore wall by the outline at (${x}, ${y})`,
      )
    }
  // No road crosses it: what keeps the traffic and the spawns off the water is the same ring.
  assert.deepEqual(byLake(both.driveShore), shore)
  // People swim and cars float into it: the water stops no one.
  assert.deepEqual(byLake(both.walk), [])
  assert.deepEqual(byLake(both.drive), [])
})

test("buildWalls keeps a river polygon's carved banks open: no walk or drive wall within 2 cells of its outline, where the same carve unmarked is walled", () => {
  const { both, lakeOnly } = pondAndBend()
  const nearBend = (flat: ArrayLike<number>) =>
    samples(flat).filter(([x, y]) => toOutline(RIVER, x, y) < 2 * CELL)
  assert.ok(nearBend(lakeOnly.walk).length > 0, "a 10 m step unmarked is too steep to walk")
  assert.ok(nearBend(lakeOnly.drive).length > 0, "and to drive")
  assert.deepEqual(nearBend(both.walk), [])
  assert.deepEqual(nearBend(both.drive), [])
  assert.ok(nearBend(both.shore).length > 0, "its outline is the water's edge")
})

// Regression: the exemption went by kind, so a river polygon holding still water, whose bed only
// shelves as a lake's does, lost the walls of the steep slopes round it.
test("buildWalls walls the steep banks round a river polygon whose river the map does not hold, as round a lake", () => {
  const { still, lakeOnly } = pondAndBend()
  const nearBend = (flat: ArrayLike<number>) =>
    samples(flat).filter(([x, y]) => toOutline(RIVER, x, y) < 2 * CELL)
  assert.deepEqual(nearBend(still.walk), nearBend(lakeOnly.walk))
  assert.deepEqual(nearBend(still.drive), nearBend(lakeOnly.drive))
})

// The sea: a 200 m square of it at its level 0 m over flat ground at 0 m, and a breakwater raised
// to 1.5 m in its middle, walled for vehicles along its outline (shore.ts), far from the pond and
// the bend.
const SEA: Area = {
  kind: "sea",
  level: 0,
  rings: [[-1600, -3000, -1400, -3000, -1400, -2800, -1600, -2800]],
}
const ROCK: Area = {
  kind: "rock",
  rings: [[-1522, -2922, -1478, -2922, -1478, -2878, -1522, -2878]],
}

// A cell's slope is read over the 12 m round it: the ramp's first and last cells climb 7.2 m in them
// (31°), the level cells beside those 3.6 m (17°).
test("buildWalls walls a ramp for walkers where it is steeper than 35°, and for vehicles a cell further out, where it is steeper than 25°", () => {
  const x0 = 1000,
    y0 = -2000,
    g = flat([x0, y0, x0 + 30 * CELL, y0 + 10 * CELL])
  // Level for ten cells, 3.6 m up each of the next ten (42°), then level again.
  for (let k = 0; k < g.dm.length; k++) g.dm[k] = 36 * Math.min(10, Math.max(0, (k % g.cols) - 10))
  const { walk, drive } = buildWalls(
    g,
    [],
    [],
    [],
    [],
    [],
    NO_PARAPETS,
    NO_BORES,
    NOTHING_UNDER,
    NO_HEIGHTS,
  )
  /** Where the walls cross the piece's middle row, in cells from its west side. */
  const across = (walls: ArrayLike<number>) => {
    const y = y0 + 4.5 * CELL
    return segments(walls)
      .filter(([ax, ay, , by]) => ay! < y !== by! < y && ax! >= x0 && ax! <= x0 + 30 * CELL)
      .map(([ax]) => (ax! - x0) / CELL)
      .sort((a, b) => a - b)
  }
  assert.deepEqual(across(walk), [11, 19], "for walkers")
  assert.deepEqual(across(drive), [10, 20], "for vehicles")
})

test("buildWalls rings the sea with shore walls and its raised breakwater too, dry land with no shore wall on it, walled for vehicles alone along its outline", () => {
  const g = flat([-1800, -3200, -1200, -2600])
  for (let x = -1524; x <= -1476; x += CELL)
    for (let y = -2924; y <= -2876; y += CELL)
      g.dm[((y - g.y0) / CELL) * g.cols + (x - g.x0) / CELL] = 15
  const outline = ROCK.rings[0]!
  const walls = buildWalls(
    g,
    [],
    [],
    [],
    [{ kind: "breakwater", pts: [...outline, outline[0]!, outline[1]!] }],
    [SEA, ROCK],
    NO_PARAPETS,
    NO_BORES,
    NOTHING_UNDER,
    NO_HEIGHTS,
  )
  const near = CELL + SLACK
  const bySea = (flat: ArrayLike<number>) =>
    samples(flat).filter(([x, y]) => toOutline(SEA, x, y) < 150)
  const shore = bySea(walls.shore)
  // Along the sea's outline, and round the breakwater: round its raised nodes and the cells round
  // them whose centre stands over the level, two cells out at most. None on it.
  assert.ok(shore.some(([x, y]) => toOutline(SEA, x, y) <= near))
  const round = shore.filter(([x, y]) => toOutline(SEA, x, y) > near)
  assert.ok(round.length > 0, "the breakwater's shore")
  for (const [x, y] of round)
    assert.ok(
      toOutline(ROCK, x, y) <= 2 * CELL + SLACK,
      `shore at (${x}, ${y}) off the breakwater's edge`,
    )
  // Its outline stops vehicles alone: walkable, its rocks too steep to drive up.
  assert.deepEqual(bySea(walls.walk), [])
  const drive = bySea(walls.drive)
  assert.ok(drive.length > 0)
  for (const [x, y] of drive) assert.ok(toOutline(ROCK, x, y) < 1e-6, `drive wall at (${x}, ${y})`)
})

// Regression: the parapets and the walls under the decks were spread into `push`, one argument per
// number, which overflows the call stack past about 120,000 of them (30,000 walls): a map with a few
// times today's bridges (Lunigiana's walk walls under its decks already hold 33,452 numbers).
// Regression (issue #268): the bore walls stood among the drive walls alone, so people walked out of a
// tunnel through its sides and up onto the hill.
test("buildWalls appends 50,000 parapets and as many walls under the decks, each with its level, the parapets for vehicles alone and the bore walls for walkers too, at their own levels", () => {
  const many = {
    walls: Array.from({ length: 200_000 }, (_, k) => k % 97),
    levels: Array.from({ length: 50_000 }, (_, k) => k % 89),
  }
  const bores = { walls: [0, 9, 4, 9, 4, 9, 8, 9], levels: [100, 100.5], onFoot: [98.25, 100.5] }
  const walls = buildWalls(
    flat([0, 0, 40, 40]),
    [],
    [],
    [],
    [],
    [],
    many,
    bores,
    { walk: many, drive: many },
    NO_HEIGHTS,
  )
  assert.deepEqual(Array.from(walls.walk.slice(-many.walls.length)), many.walls)
  assert.deepEqual(Array.from(walls.drive.slice(-many.walls.length)), many.walls)
  assert.deepEqual(Array.from(walls.levels.walk.slice(-many.levels.length)), many.levels)
  assert.equal(walls.levels.drive.length * 4, walls.drive.length)
  const levelled = (levels: Float64Array) => Array.from(levels.filter((l) => !Number.isNaN(l)))
  assert.deepEqual(levelled(walls.levels.walk), [...bores.onFoot, ...many.levels])
  assert.deepEqual(levelled(walls.levels.drive), [...many.levels, ...bores.levels, ...many.levels])
})

// Regressions, each a survey house by an OSM footway (w 1.5, corridor 0.75 m). Giucano's
// (1326730180) cuts four 0.2 m cells into the house, and the trace, simplified by 0.15 m, took the
// notch back: its wall stood 0.54 m from the footway's centreline. Fivizzano's (1065669242) passes
// 0.56 m from the house's corner, and no cell centre falls inside the corridor, so the house was
// not carved at all and its corner stayed inside the footway.
const FOOTWAYS = [
  {
    pts: [
      [-10483.21, -1974.99],
      [-10487.15, -1971.73],
      [-10490.15, -1976.35],
      [-10494.86, -1973.73],
    ],
    outer: [
      -10493, -1972.6, -10491.1, -1973.7, -10490.6, -1974.1, -10487.1, -1971, -10483.2, -1967.5,
      -10490.7, -1963.5,
    ],
  },
  {
    pts: [
      [1334.13, 6831.05],
      [1337.98, 6853.54],
    ],
    outer: [
      1336.7, 6837.1, 1338.7, 6835.9, 1339.5, 6835.4, 1341.3, 6833.9, 1341, 6834.8, 1339.7, 6838.2,
      1335.8, 6837.5,
    ],
  },
] as const

test("buildWalls keeps a house's walls out of the middle w/2 of a path that reaches into it", () => {
  FOOTWAYS.forEach(({ pts, outer }, f) => {
    const [cx, cy] = pts[1],
      x = CELL * Math.round(cx / CELL),
      y = CELL * Math.round(cy / CELL)
    const { walk, drive } = buildWalls(
      flat([x - 40, y - 40, x + 40, y + 40]),
      [
        {
          id: 1,
          cls: "path",
          w: 1.5,
          surface: "unpaved",
          private: false,
          pts: pts.map(([px, py]) => ({ x: px, y: py })),
        },
      ],
      [],
      [{ id: 2, evidence: { claims: ["house"] }, height: 10, outer: [...outer] }],
      [],
      [],
      NO_PARAPETS,
      NO_BORES,
      NOTHING_UNDER,
      NO_HEIGHTS,
    )
    // The house's walls: nothing else stands within 30 m on the flat ground, far from the outline.
    const near = (flat: ArrayLike<number>) =>
      segments(flat).filter(([ax, ay]) => Math.hypot(ax! - cx, ay! - cy) < 30)
    assert.ok(near(walk).length > 0, `house ${f} is walled`)
    assert.deepEqual(near(drive), near(walk))
    for (const [ax, ay, bx, by] of near(walk)) {
      const n = Math.max(1, Math.ceil(Math.hypot(bx! - ax!, by! - ay!) / 0.05))
      for (let k = 0; k <= n; k++) {
        const x = ax! + ((bx! - ax!) * k) / n,
          y = ay! + ((by! - ay!) * k) / n
        const d = Math.min(
          ...pts.slice(1).map(([qx, qy], q) => segDist2(x, y, pts[q]![0], pts[q]![1], qx, qy).d2),
        )
        assert.ok(d >= 0.75 ** 2, `a wall at (${x.toFixed(2)}, ${y.toFixed(2)}) in footway ${f}`)
      }
    }
  })
})

// Regression (#20): a house at Fresonara stands on the hill over the A15's Galleria Fresonara, its
// floor far over the bore, and the motorway tunnel's corridor (its whole 5 m half-width) opened its
// walls, so anyone walked into it; walled at every level, it would stop the cars in the bore. And
// (review of #20): each of its walls levelled whole at the ground at its middle, one stood 2.59 m off
// its level at an end on the hill, and a walker passed it there.
test("buildWalls opens a house's walls for a tunnel only where the bore passes it at its level; over a bore deep under it, those over the bore's traffic stand on the ground's level along them", () => {
  // Two motorway bores 200 m apart, each under a house 30 m wide whose floor stands at 100 m: one
  // 60 m over the road, one 3 m over it. The hill climbs 40% eastward.
  const at = [
    { x: 3000, z: 40 },
    { x: 3200, z: 97 },
  ]
  const tunnels = at.map(({ x }, k): RoadF => ({
    id: k + 1,
    cls: "motorway",
    w: 10,
    surface: "asphalt",
    private: false,
    oneway: true,
    tunnel: true,
    pts: [
      { x, y: -3040, id: `${k}a` },
      { x, y: -2960, id: `${k}b` },
    ],
  }))
  const houses = at.map(({ x }, k): BuildingF => ({
    id: 100 + k,
    evidence: { claims: ["house"] },
    height: 8,
    outer: [x - 15, -3006, x + 15, -3006, x + 15, -2994, x - 15, -2994],
  }))
  const hill = (x: number) => 97 + 0.4 * (x - 3000)
  const { walk, levels } = buildWalls(
    flat([2800, -3200, 3400, -2800], 97),
    tunnels,
    [],
    houses,
    [],
    [],
    NO_PARAPETS,
    NO_BORES,
    NOTHING_UNDER,
    { floors: [100, 100], level: (road) => at[road]!.z, terrain: hill },
  )
  /** The walls along the house's outline round the bore at `x`, with their levels. */
  const walled = (x: number) =>
    segments(walk).flatMap(([ax, ay, bx, by], w) =>
      Math.abs(ax! - x) <= 15.05 &&
      Math.abs(bx! - x) <= 15.05 &&
      Math.abs(ay! + 3000) <= 6.05 &&
      Math.abs(by! + 3000) <= 6.05
        ? [{ ax: ax!, bx: bx!, level: levels.walk[w]! }]
        : [],
    )
  const deep = walled(3000)
  assert.ok(deep.length > 0, "a house 60 m over the bore keeps its walls")
  for (const { ax, bx, level } of deep)
    if (Math.min(Math.abs(ax - 3000), Math.abs(bx - 3000)) > 6 && Math.abs(ax - bx) < 0.01)
      assert.ok(Number.isNaN(level), `its wall at x ${ax}, off the bore, stands at every level`)
    else if (Math.min(ax, bx) <= 3006 && Math.max(ax, bx) >= 2994)
      for (const end of [ax, bx])
        assert.ok(
          Math.abs(hill(end) - level) <= 1.5,
          `its wall over the bore stands ${(hill(end) - level).toFixed(2)} m off its level at x ${end}`,
        )
  assert.ok(
    deep.some(({ ax, bx, level }) => Math.abs(ax - bx) < 0.01 && Number.isNaN(level)),
    "its ends off the bore stand at every level",
  )
  // A bore passing the house at its level opens it: its walls keep out of the bore's 5 m.
  for (const { ax, bx, level } of walled(3200)) {
    assert.ok(
      Math.min(Math.abs(ax - 3200), Math.abs(bx - 3200)) >= 5 && (ax - 3200) * (bx - 3200) > 0,
      `a wall at x ${ax}…${bx} in the bore`,
    )
    assert.ok(Number.isNaN(level))
  }
})
