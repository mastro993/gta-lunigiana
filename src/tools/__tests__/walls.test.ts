import assert from "node:assert/strict"
import { test } from "node:test"

import type { BuildingF, RoadF } from "../features.ts"
import { segDist2, signedArea } from "../geometry.ts"
import { clipBuildings } from "../house-walls.ts"
import { outlineOf } from "../play-area.ts"
import { pushLevelled, pushOutline } from "../wall-pieces.ts"
import { barrierWalls, boresOf, openBarriers } from "../walls.ts"
import { segments } from "./wall-segments.ts"

// build-walls.test.ts builds the walls round a staged lake and river polygon (about a second).
test("the outline walls of an L close it: every piece ends where the next starts, 64 m at most", () => {
  const rings = outlineOf([
    { key: "foot", title: "Foot", rects: [[0, 0, 200, 100]] },
    { key: "leg", title: "Leg", rects: [[0, 100, 100, 300]] },
  ])
  const walk: Array<number> = [],
    drive: Array<number> = []
  pushOutline([walk, drive], rings)
  assert.deepEqual(walk, drive)
  const segs = segments(walk)
  segs.forEach(([ax, ay, bx, by], k) => {
    assert.ok(Math.hypot(bx! - ax!, by! - ay!) <= 64, `piece ${k}`)
    const [nx, ny] = segs[(k + 1) % segs.length]!
    assert.deepEqual([bx, by], [nx, ny], `piece ${k} runs on into piece ${k + 1}`)
  })
  assert.deepEqual(segs[0]!.slice(0, 2), [0, 0])
  // round the L's 1000 m outline, with no wall across its seam (y 100, x 0..100)
  assert.equal(
    segs.reduce((s, [ax, ay, bx, by]) => s + Math.hypot(bx! - ax!, by! - ay!), 0),
    1000,
  )
  assert.ok(
    segs.every(([ax, ay, bx, by]) => !(ay === 100 && by === 100 && Math.max(ax!, bx!) <= 100)),
  )
})

test("one rectangle's outline walls are the bounds walls: S, E, N, W in 64 m pieces", () => {
  const out: Array<number> = []
  pushOutline([out], outlineOf([{ key: "box", title: "Box", rects: [[-100, -50, 100, 50]] }]))
  const sides = segments(out).map(([ax, ay, bx, by]) =>
    ay === -50 && by === -50
      ? "S"
      : ax === 100 && bx === 100
        ? "E"
        : ay === 50 && by === 50
          ? "N"
          : "W",
  )
  // 200 m sides in 4 pieces of 50 m, 100 m sides in 2
  assert.equal(sides.join(""), "SSSSEENNNNWW")
  assert.deepEqual(segments(out)[0], [-100, -50, -50, -50])
})

test("a guard rail stays whole along its road, inside its w/2, and opens where a drivable road's middle 1.2 m reaches it", () => {
  const road = (
    cls: RoadF["cls"],
    w: number,
    pts: ReadonlyArray<readonly [number, number]>,
  ): RoadF => ({
    id: 1,
    cls,
    w,
    surface: "asphalt",
    private: false,
    pts: pts.map(([x, y]) => ({ x, y })),
  })
  // A rail 4 m off a 9 m road's centreline, inside its w/2, running on to 0.7 m short of the
  // centreline of a track that leaves the road there (OSM's by Tendola stops so); a wall drawn the
  // same goes, as it stands in the road.
  const roads = [
    road("primary", 9, [
      [0, 0],
      [100, 0],
    ]),
    road("track", 3, [
      [50, 0],
      [50, -30],
    ]),
  ]
  const out = openBarriers(
    [
      { kind: "guard_rail", pts: [0, -4, 49.3, -4] },
      { kind: "wall", pts: [0, -4, 49.3, -4] },
    ],
    roads,
  )
  assert.equal(out.length, 1)
  const [rail] = out
  assert.equal(rail!.kind, "guard_rail")
  assert.deepEqual(rail!.pts.slice(0, -2), [0, -4])
  assert.equal(rail!.pts.at(-1), -4)
  // It ends at the last free 0.25 m sample: 1.2 m from the track's centreline, or a sample more.
  const gap = 50 - rail!.pts.at(-2)!
  assert.ok(gap >= 1.2 && gap < 1.2 + 0.25, `the rail ends ${gap} m from the track`)
})

// Regression (#20): the jersey barrier 887066016 runs between the underpasses of Via Alcide De
// Gasperi and the container terminal's service road at (−17097, −1238), on the ground 5.3 m over the
// bore of the unclassified road 1352409570 (layer −2), and stood at every level across it: traffic
// edge 205834 in the bore ran into it; levelled along its whole 16 m piece, it took the railway
// embankment's level 10.6 m off the bore, over the underpass roads beside it. And the concrete wall
// 887046364, drawn from 2.4 m inside that bore's north mouth on its floor, stood 0.95 m off its
// centreline, and 1.37 m once the bore's middle 1.2 m alone opened it, in the northbound lane.
test("a barrier over a road tunnel's bore deep under it takes the ground's level over its carriageway and a kerb alone; on the bore's level the bore opens it as a road at grade does; off the bore it stands at every level", () => {
  const bore = (cls: RoadF["cls"], w: number): RoadF => ({
    id: 1,
    cls,
    w,
    surface: "asphalt",
    private: false,
    tunnel: true,
    pts: [
      { x: 0, y: -40 },
      { x: 0, y: 40 },
    ],
  })
  // The bore's floor at 10.7 m, the ground over it 16 m to the north (5.3 m over: deep) and 12 m to
  // the south (1.3 m, under the bore's 4 m clear height: at its level).
  const level = () => 10.7,
    terrain = (_: number, y: number) => (y > 0 ? 16 : 12)
  const wallsOf = (kind: string, y: number, road = bore("unclassified", 5)) => {
    const { walls, levels } = barrierWalls(
      { kind, pts: [-30, y, 30, y] },
      boresOf([road]),
      level,
      terrain,
    )
    return segments(walls).map(([ax, , bx], w) => ({
      x0: Math.min(ax!, bx!),
      x1: Math.max(ax!, bx!),
      level: levels[w]!,
    }))
  }
  // Deep under it: the wall over the 5 m carriageway and a 1 m kerb either side (3.5 m, to the next
  // 0.25 m sample) takes the ground's level; the rest stands at every level, round the whole line.
  const deep = wallsOf("wall", 20)
  for (const { x0, x1, level } of deep)
    if (Math.abs(x0 + x1) / 2 < 3.5) {
      assert.equal(level, 16, `the piece at x ${x0}…${x1} over the bore: the ground's level`)
      assert.ok(x0 >= -3.75 && x1 <= 3.75, `the piece at x ${x0}…${x1} reaches past the kerb`)
    } else assert.ok(Number.isNaN(level), `the piece at x ${x0}…${x1}, off the bore: every level`)
  assert.ok(
    deep.some(({ level }) => level === 16),
    "levelled over the bore",
  )
  assert.deepEqual(
    [deep[0]!.x0, deep.at(-1)!.x1, deep.reduce((s, { x0, x1 }) => s + x1 - x0, 0)],
    [-30, 30, 60],
    "whole",
  )
  // On its level, a wall opens over the bore's w/2, as at grade: to the last free sample past 2.5 m.
  const gap = (pieces: ReturnType<typeof wallsOf>) => {
    for (const { level } of pieces) assert.ok(Number.isNaN(level), "at every level")
    const west = pieces.filter(({ x1 }) => x1 <= 0),
      east = pieces.filter(({ x0 }) => x0 >= 0)
    assert.equal(west.length + east.length, pieces.length, "no piece across the bore")
    return [
      west.length === 0 ? Number.NaN : -Math.max(...west.map(({ x1 }) => x1)),
      east.length === 0 ? Number.NaN : Math.min(...east.map(({ x0 }) => x0)),
    ]
  }
  for (const side of gap(wallsOf("wall", -20)))
    assert.ok(side >= 2.5 && side < 2.75, `a wall opens ${side} m off the bore's centreline`)
  // A guard rail opens over a drivable bore's middle 1.2 m only, and on a path's bore not at all.
  for (const side of gap(wallsOf("guard_rail", -20)))
    assert.ok(side >= 1.2 && side < 1.45, `a guard rail opens ${side} m off the bore's centreline`)
  const rail = wallsOf("guard_rail", -20, bore("path", 2))
  assert.deepEqual(
    rail.map(({ x0, x1 }) => [x0, x1]),
    [
      [-30, -15],
      [-15, 0],
      [0, 15],
      [15, 30],
    ],
    "a guard rail stands whole over a path's bore",
  )
})

// Regression: a substation the CTR maps under the SR445's bridge west of Gragnola (552592647, at
// (−3256, 4472)) reached 1.1 m from the deck's centreline: the 1.2 m corridor left its walls, which
// stand at every level, on the deck, too narrow for a truck, and that cut the truck's network in two
// there; once Aulla's part made the north piece the larger, Monzone had no truck.
test("a deck's carriageway clips a footprint under it or beside it its whole w/2 out; a road at grade only its middle 1.2 m", () => {
  const road = (bridge: boolean): RoadF => ({
    id: 1,
    cls: "primary",
    w: 11.6,
    surface: "asphalt",
    private: false,
    ...(bridge ? { bridge: true as const } : {}),
    pts: [
      { x: 0, y: 0 },
      { x: 40, y: 0 },
    ],
  })
  // 10 × 6 m, from 1.1 to 7.1 m right of the centreline.
  const cabin: BuildingF = {
    id: -1,
    evidence: { claims: ["substation"] },
    height: 2.9,
    outer: [15, -1.1, 25, -1.1, 25, -7.1, 15, -7.1],
  }
  const nearest = (bs: ReadonlyArray<BuildingF>) =>
    Math.min(
      ...bs.flatMap((b) =>
        Array.from({ length: b.outer.length / 2 }, (_, k) =>
          Math.sqrt(segDist2(b.outer[2 * k]!, b.outer[2 * k + 1]!, 0, 0, 40, 0).d2),
        ),
      ),
    )
  const deck = clipBuildings([cabin], [road(true)]),
    grade = clipBuildings([cabin], [road(false)])
  assert.equal(deck.length, 1)
  assert.ok(Math.abs(nearest(deck) - 5.8) < 0.2, `under the deck: ${nearest(deck)} m`)
  assert.ok(Math.abs(nearest(grade) - 1.2) < 0.2, `at grade: ${nearest(grade)} m`)
})

// Regression: a house of the CTR 10k in the Valdantena (−1140807738327325) had a corner 0.98 m from
// the centreline of Toplecca's road (72223040) as shipped (0.9965 m from the unrounded road below),
// inside its 1.2 m corridor but with no cell centre in it: left whole, its wall stood inside the
// 1 m `map.map-test.ts` keeps every drive wall off a drivable road's centreline.
test("a footprint a drivable road's corridor reaches by less than a cell, with no cell centre inside it, is clipped too", () => {
  const road: RoadF = {
    id: 72223040,
    cls: "unclassified",
    w: 5.6,
    surface: "asphalt",
    private: false,
    pts: [
      [-16477.179691, 27522.532676],
      [-16481.259076, 27524.666091],
      [-16485.122493, 27527.11063],
      [-16493.921166, 27533.821998],
      [-16503.463727, 27547.022504],
      [-16506.575259, 27553.189407],
    ].map(([x, y]) => ({ x: x!, y: y! })),
  }
  const house: BuildingF = {
    id: -1140807738327325,
    evidence: { claims: ["house"] },
    height: 6,
    outer: [
      -16519.5, 27544.6, -16518.6, 27535.5, -16512.9, 27535.5, -16513.2, 27516.6, -16506.8, 27515.7,
      -16507.8, 27503.2, -16499.9, 27502.5, -16499.3, 27508.7, -16497.9, 27522.2, -16500.8, 27522.6,
      -16499.4, 27539.7, -16509.6, 27539.4, -16511.8, 27547.6,
    ],
  }
  const nearest = clipBuildings([house], [road]).flatMap((b) =>
    Array.from({ length: b.outer.length / 2 }, (_, k) =>
      Math.min(
        ...road.pts.slice(1).map((q, j) => {
          const p = road.pts[j]!
          return Math.sqrt(segDist2(b.outer[2 * k]!, b.outer[2 * k + 1]!, p.x, p.y, q.x, q.y).d2)
        }),
      ),
    ),
  )
  assert.ok(nearest.length >= 13, `${nearest.length} vertices left: the house stays`)
  assert.ok(Math.min(...nearest) >= 1.2, `${Math.min(...nearest)} m from the centreline`)
})

test("a road clips the footprint it lies inside, clear of its outline, and no footprint or court it only passes", () => {
  const road = (...pts: ReadonlyArray<readonly [number, number]>): RoadF => ({
    id: 1,
    cls: "residential",
    w: 5,
    surface: "asphalt",
    private: false,
    pts: pts.map(([x, y]) => ({ x, y })),
  })
  const hall: BuildingF = {
    id: -1,
    evidence: { claims: ["house"] },
    height: 6,
    outer: [0, 0, 40, 0, 40, 40, 0, 40],
  }
  const lane = road([15, 20], [25, 20])
  const holes = clipBuildings([hall], [lane]).map((b) => b.holes?.flat() ?? [])
  assert.equal(holes.length, 1)
  // 10 m of corridor, 1.2 m to either side, and its two round ends.
  const [hole] = holes,
    area = -signedArea(
      Array.from({ length: hole!.length / 2 }, (_, k) => [hole![2 * k]!, hole![2 * k + 1]!]),
    )
  assert.ok(Math.abs(area - (10 * 2.4 + Math.PI * 1.2 ** 2)) < 1, `${area} m² cut`)
  // The same lane in the middle of a 20 m court, and a road 2.1 m past a corner of the hall, whose
  // box holds a quarter of the hall.
  const court: BuildingF = { ...hall, holes: [[10, 10, 10, 30, 30, 30, 30, 10]] }
  assert.deepEqual(clipBuildings([court], [lane]), [court])
  assert.deepEqual(clipBuildings([hall], [road([20, 63], [63, 20])]), [hall])
})

test("a breakwater's outline opens only where a drivable road's middle crosses it, as a guard rail does: a path onto it leaves it whole", () => {
  const road = (cls: RoadF["cls"], w: number, x: number): RoadF => ({
    id: 1,
    cls,
    w,
    surface: "asphalt",
    private: false,
    pts: [
      { x, y: -20 },
      { x, y: 20 },
    ],
  })
  // Its south edge, from x 0 to 40 along y = 0, crossed by a footpath at x 10 and a service road
  // at x 30.
  const [south, ...rest] = openBarriers(
    [{ kind: "breakwater", pts: [0, 0, 40, 0] }],
    [road("path", 1.5, 10), road("service", 4, 30)],
  )
  assert.equal(rest.length, 1)
  assert.deepEqual([south!.pts[0], south!.pts.at(-2)! < 30 - 1.2], [0, true])
  assert.deepEqual([rest[0]!.pts[0]! > 30 + 1.2 - 0.25, rest[0]!.pts.at(-2)], [true, 40])
})

test("levelled wall pieces are 0.5 m long at least where their level climbs faster than LEVEL_STEP in that, and a segment shorter than that stands whole", () => {
  const walls: Array<number> = [],
    levels: Array<number> = []
  // 2 m climbing 3.9 m, as the 1.4 m path tunnel 717088463 climbs, and a 0.3 m stub on the flat.
  pushLevelled(walls, levels, [{ pts: [0, 0, 2, 0] }, { pts: [10, 0, 10.3, 0] }], (x) =>
    x < 5 ? 100 + 1.95 * x : 100,
  )
  assert.deepEqual(
    levels.map((_, w) => Math.round((walls[4 * w + 2]! - walls[4 * w]!) * 100) / 100),
    [0.5, 0.5, 0.5, 0.5, 0.3],
  )
})

// Streets run along OSM's city walls with the wall inside their w/2 (527211371 at Santo Stefano di
// Magra, 2 m off a 4.5 m street's centreline along 96 of its 107 m): opened over w/2, the wall was gone.
test("a city wall stands beside a street inside its w/2, and opens at the middle of a road, a path and a building passage through it, but not of a bored tunnel; it keeps its height", () => {
  const road = (
    cls: RoadF["cls"],
    w: number,
    from: readonly [number, number],
    to: readonly [number, number],
    more: Partial<RoadF> = {},
  ): RoadF => ({
    id: 1,
    cls,
    w,
    surface: "asphalt",
    private: false,
    pts: [from, to].map(([x, y]) => ({ x, y })),
    ...more,
  })
  const across = (cls: RoadF["cls"], w: number, x: number, more: Partial<RoadF> = {}) =>
    road(cls, w, [x, -20], [x, 20], more)
  const walls = openBarriers(
    [{ kind: "city_wall", height: 6, pts: [0, 0, 100, 0] }],
    [
      road("residential", 6, [0, -2], [100, -2]),
      across("residential", 6, 20),
      across("path", 1.5, 40),
      across("service", 3.5, 60, { tunnel: true, passage: true }),
      across("tertiary", 6, 80, { tunnel: true }),
    ],
  )
  assert.ok(walls.every((w) => w.kind === "city_wall" && w.height === 6))
  assert.deepEqual([walls[0]!.pts[0], walls.at(-1)!.pts.at(-2)], [0, 100])
  const gaps = walls.slice(1).map((w, k) => [walls[k]!.pts.at(-2)!, w.pts[0]!] as const)
  assert.equal(gaps.length, 3)
  for (const [k, [x, half]] of (
    [
      [20, 1.2],
      [40, 0.75],
      [60, 1.2],
    ] as const
  ).entries())
    for (const edge of gaps[k]!) {
      const gap = Math.abs(edge - x)
      assert.ok(
        gap >= half - 1e-9 && gap <= half + 0.3 + 1e-9,
        `the wall ends ${gap} m from the way at ${x}`,
      )
    }
})
