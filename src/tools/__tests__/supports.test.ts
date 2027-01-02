import assert from "node:assert/strict"
import { test } from "node:test"

import { ONE_LEVEL, type RoadClass } from "../../sim/map/kinds.ts"
import { ABUTMENT, archDrop, shifted, type Supports } from "../../sim/map/supports.ts"
import { PERSON_HEIGHT } from "../../sim/tuning.ts"
import { REACH } from "../bore-walls.ts"
import { gridGround } from "../build-ground.ts"
import type { RoadF } from "../features.ts"
import { supportsOf } from "../supports.ts"

/** A way, its profile `z` at every vertex. */
interface Way {
  readonly cls: RoadClass
  readonly w?: number
  readonly pts: ReadonlyArray<readonly [number, number]>
  readonly z: number
  /** Its profile at each vertex, where it is not `z` all along. */
  readonly zs?: ReadonlyArray<number>
  readonly bridge?: boolean
  readonly tunnel?: boolean
}

/** The ground's height the scenes' decks stand over, m. */
const FLOOR = 100

/** The supports and walls of `ways` over flat ground, or the one `terrain` gives, with `rails` (profile FLOOR) and `buildings`' outlines under them. */
const build = (
  ways: ReadonlyArray<Way>,
  {
    terrain = () => FLOOR,
    rails = [],
    buildings = [],
  }: {
    readonly terrain?: (x: number, y: number) => number
    readonly rails?: ReadonlyArray<ReadonlyArray<number>>
    readonly buildings?: ReadonlyArray<ReadonlyArray<number>>
  } = {},
) => {
  const roads = ways.map(({ cls, w = 7, pts, bridge, tunnel }, id): RoadF => ({
      id,
      cls,
      w,
      surface: "asphalt",
      private: false,
      ...(bridge === true ? { bridge } : {}),
      ...(tunnel === true ? { tunnel } : {}),
      pts: pts.map(([x, y]) => ({ x, y })),
    })),
    lines = ways.map(({ pts, z, zs }) => ({ pts: pts.flat(), z: zs ?? pts.map(() => z) })),
    cols = 101,
    rows = 31,
    ground = gridGround(
      {
        cell: 4,
        cols,
        rows,
        x0: -40,
        y0: -60,
        ax: -40,
        ay: -60,
        z: Float64Array.from({ length: cols * rows }, (_, n) =>
          terrain(-40 + (n % cols) * 4, -60 + Math.floor(n / cols) * 4),
        ),
      },
      roads,
      lines.map((line, i) => ({ ...roads[i]!, ...line })),
    )
  return supportsOf(
    ground,
    roads,
    lines,
    rails.map((pts) => ({ pts, z: Array.from({ length: pts.length / 2 }, () => FLOOR) })),
    buildings.map((outer) => ({ outer })),
  )
}

/** A bridge along y 0 from x 0 to `length`, its profile `over` m over FLOOR. */
const bridge = (cls: RoadClass, length: number, over: number, w?: number): Way => ({
  cls,
  ...(w === undefined ? {} : { w }),
  pts: [
    [0, 0],
    [length, 0],
  ],
  z: FLOOR + over,
  bridge: true,
})

/** The places a bridge's first numbers in every `size` stand for. */
const every = (values: ReadonlyArray<number> = [], size: number) =>
  values.filter((_, k) => k % size === 0)

/** The widest gap between neighbours of a deck `length` m long: its supports, and its two ends. */
const widest = ({ piers = [], abutments = [], columns }: Supports, length: number) => {
  const at = [0, ...piers, ...abutments, ...every(columns, 2), length].sort((a, b) => a - b)
  return Math.max(...at.slice(1).map((s, k) => s - at[k]!))
}

test("a viaduct stands on an abutment at either end and piers all along it, the higher it is the farther apart", () => {
  const low = build([bridge("primary", 200, 8)]).supports.get(0)!,
    high = build([bridge("primary", 200, 18)]).supports.get(0)!
  for (const s of [low, high]) {
    assert.deepEqual(s.abutments, [ABUTMENT, 200 - ABUTMENT])
    assert.equal(s.arches, undefined, "a concrete one has no arches")
    assert.equal(s.shafts, true)
  }
  assert.ok(widest(low, 200) <= 21, `${widest(low, 200)} m at 8 m high`)
  assert.ok(widest(high, 200) <= 42, `${widest(high, 200)} m at 18 m high`)
  assert.ok(widest(high, 200) > widest(low, 200) + 5)
})

test("a masonry bridge has an arch over every span, from support to support, none through its deck", () => {
  const { piers = [], arches = [] } = build([bridge("track", 60, 8, 4)]).supports.get(0)!
  assert.ok(piers.length >= 4, `${piers.length} piers`)
  assert.equal(arches.length / 3, piers.length + 1)
  for (let a = 0; a < arches.length; a += 3) {
    const [from, to, rise] = arches.slice(a, a + 3) as [number, number, number]
    assert.ok(rise > 1 && rise <= (to - from) / 2, `rise ${rise} over ${to - from} m`)
    assert.equal(archDrop(from, to, rise, (from + to) / 2), 0)
    assert.equal(archDrop(from, to, rise, from), rise)
  }
})

test("a culvert, and a deck lying on its ground, have no supports", () => {
  assert.equal(build([bridge("primary", 2.5, 5)]).supports.size, 0)
  assert.equal(build([bridge("primary", 60, 0.8)]).supports.size, 0)
})

test("pieces joined end to end are one bridge: their joint has a pier at most, and the abutments stand at the outer ends", () => {
  const first = bridge("primary", 50, 8),
    // Its second piece drawn the other way, towards the first.
    second: Way = {
      ...first,
      pts: [
        [100, 0],
        [50, 0],
      ],
    },
    { supports } = build([first, second])
  assert.deepEqual(supports.get(0)!.abutments, [ABUTMENT])
  assert.deepEqual(supports.get(1)!.abutments, [ABUTMENT], "from its own first vertex, at x 100")
  const all = [...supports.get(0)!.piers!, ...supports.get(1)!.piers!.map((s) => 100 - s)].sort(
    (a, b) => a - b,
  )
  assert.ok(
    all.slice(1).every((s, k) => s - all[k]! > 10),
    `piers at ${all.join(", ")} m`,
  )
})

test("no support stands in a road, a track or a house under the deck, where a pier would: it moves, and an arch clears what passes under it", () => {
  const roadAt = (x: number): Way => ({
    cls: "secondary",
    pts: [
      [x, -50],
      [x, 50],
    ],
    z: FLOOR,
  })
  const deck = bridge("primary", 100, 8),
    plain = build([deck]).supports.get(0)!.piers!
  // A track, a road and a house, each over a pier of the deck with nothing under it.
  const [track, road, house] = [plain[1]!, plain[3]!, plain[5]!],
    { piers = [] } = build([deck, roadAt(road)], {
      rails: [[track, -50, track, 50]],
      buildings: [[house - 3, -6, house + 3, -6, house + 3, 6, house - 3, 6]],
    }).supports.get(0)!
  assert.equal(piers.length, plain.length)
  for (const s of piers) {
    assert.ok(Math.abs(s - road) > 4, `${s} m, in the road at ${road} m`)
    assert.ok(Math.abs(s - track) > 1.9, `${s} m, on the track at ${track} m`)
    assert.ok(Math.abs(s - house) > 3.3, `${s} m, in the house at ${house} m`)
  }
  // Regression: at Cesena the underpasses OSM maps as tunnels lost their traffic to a pier; a tunnel
  // deep under the ground stops none.
  const nearest = (under: number) =>
    Math.min(
      ...build([deck, { ...roadAt(road), tunnel: true, z: FLOOR - under }])
        .supports.get(0)!
        .piers!.map((s) => Math.abs(s - road)),
    )
  assert.ok(nearest(1) > 4, `${nearest(1)} m from an underpass's middle`)
  assert.equal(nearest(20), 0)
  // A rail viaduct over a road 6 m under its deck's underside: 3.8 m clear over the road's middle and edges.
  const { arches = [] } = build([bridge("track", 60, 7, 4), roadAt(30)]).supports.get(0)!
  assert.ok(arches.length > 0)
  for (let a = 0; a < arches.length; a += 3) {
    const [from, to, rise] = arches.slice(a, a + 3) as [number, number, number]
    for (const s of [26.5, 30, 33.5])
      if (s > from && s < to) assert.ok(archDrop(from, to, rise, s) < 2.7, `at ${s} m`)
  }
})

// Regression: Pontremoli's rail bridge 85995805 crosses the primary road's bridge 85995759 1.95 m over it, and its pier stood in the road.
test("no support stands in a road less than a level under the deck either", () => {
  const road: Way = {
      cls: "primary",
      w: 9,
      pts: [
        [30, -40],
        [30, 40],
      ],
      z: FLOOR + 6,
    },
    deck = bridge("track", 60, 7.9, 4),
    near = ({ piers = [], columns = [] }: Supports) =>
      [...piers, ...every(columns, 2)].filter((s) => Math.abs(s - 30) < 5).length
  assert.ok(near(build([deck]).supports.get(0)!) > 0, "with no road there")
  assert.equal(near(build([deck, road]).supports.get(0)!), 0)
})

test("where a road runs along under the whole deck, columns stand beside it instead of piers", () => {
  const along: Way = {
    cls: "residential",
    w: 4,
    pts: [
      [-40, 0],
      [140, 0],
    ],
    z: FLOOR,
  }
  const { piers, columns = [] } = build([bridge("primary", 100, 8, 12), along]).supports.get(0)!
  assert.equal(piers, undefined)
  assert.ok(columns.length >= 2 * 2 * 3, `${columns.length / 2} columns`)
  for (let c = 1; c < columns.length; c += 2)
    assert.ok(Math.abs(columns[c]!) > 2.8 && Math.abs(columns[c]!) < 6.5, `${columns[c]} m off`)
})

test("a concrete bridge over a gorge stands on one arch off its banks", () => {
  const { piers, arches = [] } = build([bridge("secondary", 40, 1)], {
    terrain: (x) => (x <= 0 || x >= 40 ? FLOOR : FLOOR - 20),
  }).supports.get(0)!
  assert.equal(piers, undefined)
  assert.equal(arches.length, 3)
  assert.ok(arches[2]! >= 5 && arches[2]! <= 40 / 3, `rise ${arches[2]} m`)
})

test("walls stand round every foot at the ground's level, more than a level under the deck, and round an arch's ends as far as a person's head meets it", () => {
  const { supports, walls } = build([bridge("track", 60, 8, 4)]),
    { arches = [] } = supports.get(0)!,
    top = FLOOR + 8
  assert.ok(walls.walls.length > 0)
  assert.equal(walls.walls.length, 4 * walls.levels.length)
  for (const level of walls.levels)
    assert.ok(level >= FLOOR - 0.1 && top - level > ONE_LEVEL, `a wall at ${level} m`)
  /** Whether some wall lies across the deck's line at `x` or the line is within a block there: the crossings left of `x` are odd. */
  const inside = (x: number) => {
    let crossings = 0
    for (let w = 0; w < walls.walls.length; w += 4) {
      const [ax, ay, bx, by] = walls.walls.slice(w, w + 4) as [number, number, number, number]
      if (ay > 0.01 !== by > 0.01 && ax + ((bx - ax) * (0.01 - ay)) / (by - ay) < x) crossings++
    }
    return crossings % 2 === 1
  }
  const [from, to, rise] = arches.slice(3, 6) as [number, number, number],
    under = top + 0.14 - 0.9
  for (let s = from + 0.3; s < to - 0.3; s += 0.25) {
    const headroom = under - archDrop(from, to, rise, s) - FLOOR
    if (headroom < PERSON_HEIGHT - 0.5) assert.ok(inside(s), `${s} m along, ${headroom} m high`)
    if (headroom > PERSON_HEIGHT + 0.8) assert.ok(!inside(s), `${s} m along, ${headroom} m high`)
  }
})

// Regression: at Cesena the ground over the tertiary road 160905537's underpass lies 1.8 m under a
// rail bridge, and the walls round its arches' ends, 2 m over the road, stopped its traffic.
test("no wall stands in the path of an underpass mapped as a tunnel, where the ground over it nears the arches", () => {
  const deck = bridge("track", 24, 2.6, 4),
    road: Way = {
      cls: "tertiary",
      pts: [
        [12, -40],
        [12, 40],
      ],
      z: FLOOR - 3,
      tunnel: true,
    },
    // The ground over the road falls away on the deck's north side.
    terrain = (_: number, y: number) => (y > 0 ? FLOOR - 2 : FLOOR)
  /** The walls within a car's reach of the road's line that it meets on its level. */
  const inPath = ({ walls: { walls, levels } }: ReturnType<typeof build>) =>
    levels.filter(
      (level, w) =>
        Math.abs((walls[4 * w]! + walls[4 * w + 2]!) / 2 - 12) < 3 && level - road.z < ONE_LEVEL,
    ).length
  assert.ok(inPath(build([deck], { terrain })) > 0, "with no road there")
  assert.equal(inPath(build([deck, road], { terrain })), 0)
})

// Regression: on the tertiary bridge 160009179, which falls 1.9 m over its last 12 m, a pier's walls 2.5 m under the deck above
// them stood within a level of a bus whose middle was down the slope, and closed 81 pieces of the buses' way.
test("a support's walls stand a level under a bus's middle too, where the deck falls away beside them", () => {
  let walled = 0
  for (let bend = 30; bend <= 54; bend += 2) {
    // Level 4.5 m up as far as `bend`, then down to 1 m over the next 6 m and level again.
    const topAt = (x: number) => FLOOR + 4.5 - 3.5 * Math.min(1, Math.max(0, (x - bend) / 6))
    const xs = [0, bend, bend + 6, 70],
      deck: Way = {
        cls: "tertiary",
        pts: xs.map((x) => [x, 0] as const),
        z: FLOOR,
        zs: xs.map(topAt),
        bridge: true,
      },
      { walls } = build([deck])
    walled += walls.levels.length
    walls.levels.forEach((level, w) => {
      const x = Math.max(walls.walls[4 * w]!, walls.walls[4 * w + 2]!)
      assert.ok(topAt(x + REACH) - level > ONE_LEVEL, `a wall at ${x} m, the deck bent at ${bend}`)
    })
  }
  assert.ok(walled > 0)
})

test("shifted: every place moves along, no arch's rise nor column's side does", () => {
  const s: Supports = { piers: [10], abutments: [1], arches: [1, 9, 3], columns: [5, -2] }
  assert.deepEqual(shifted(s, 2), {
    piers: [12],
    abutments: [3],
    arches: [3, 11, 3],
    columns: [7, -2],
  })
  assert.deepEqual(shifted({ shafts: true }, 2), { shafts: true })
})
