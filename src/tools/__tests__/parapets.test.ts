import assert from "node:assert/strict"
import { test } from "node:test"

import type { RoadClass } from "../../sim/map/kinds.ts"
import { gridGround, levelOn } from "../build-ground.ts"
import type { RoadF } from "../features.ts"
import { r1, segDist2 } from "../geometry.ts"
import { LINK } from "../mouth-links.ts"
import { parapets } from "../parapets.ts"
import type { Grid } from "../terrain.ts"
import { parapetFaults, type ShippedRoad } from "./parapets.ts"

/** A road as the build carries it (`f`) and as the map ships it, its profile `z` per vertex, a bridge or in a tunnel `as` says. */
const road = (
  id: number,
  cls: RoadClass,
  w: number,
  pts: ReadonlyArray<readonly [number, number]>,
  z: ReadonlyArray<number>,
  as?: "bridge" | "tunnel",
) => {
  const f: RoadF = {
    id,
    cls,
    w,
    surface: "asphalt",
    private: false,
    ...(as === undefined ? {} : { [as]: true }),
    pts: pts.map(([x, y]) => ({ x, y })),
  }
  const shipped: ShippedRoad = { ...f, pts: pts.flat(), z }
  return { f, shipped }
}

// A primary road's 7 m deck along y 0, its top 150.16 m (its profile 150 m, ROAD_LIFT 0.16 m), over
// a residential road 7 m under it at x 30, which a residential road on its level joins at x 45.
const DECK = road(
  1,
  "primary",
  7,
  [
    [0, 0],
    [20, 0],
    [45, 0],
    [60, 0],
  ],
  [150, 150, 150, 150],
  "bridge",
)
const UNDER = road(
  2,
  "residential",
  4.5,
  [
    [30, -20],
    [30, 20],
  ],
  [143, 143],
)
const JOIN = road(
  3,
  "residential",
  4.5,
  [
    [45, 0],
    [45, 20],
  ],
  [150, 151],
)
const ROADS = [DECK, UNDER, JOIN]
/** A 4 m grid of 31 × 21 nodes from (−30, −40), its node at (x, y) at `z(x, y)`, to the decimetre. */
const grid = (z: (x: number, y: number) => number): Grid => {
  const cols = 31,
    rows = 21
  return {
    cell: 4,
    cols,
    rows,
    x0: -30,
    y0: -40,
    ax: -30,
    ay: -40,
    z: Float64Array.from(
      { length: cols * rows },
      (_, n) => Math.round(z(-30 + (n % cols) * 4, -40 + Math.floor(n / cols) * 4) * 10) / 10,
    ),
  }
}
/** The valley under the deck: the terrain 130 m a.s.l., under every road. */
const VALLEY = grid(() => 130)
/** Each of `roads`' surface by its index, over the terrain of `g` (`roadLevel`). */
const levelOf = (roads: ReadonlyArray<ReturnType<typeof road>>, g = VALLEY) =>
  levelOn(
    gridGround(
      g,
      roads.map((r) => r.f),
      roads.map((r) => r.shipped),
    ),
  )
/** The parapets of `roads` over the terrain of `g`. */
const build = (roads: ReadonlyArray<ReturnType<typeof road>>, g = VALLEY) =>
  parapets(
    roads.map((r) => r.f),
    levelOf(roads, g),
  )
const built = build(ROADS)

/** The parapet walls within 0.1 m of (x, y), each as its level. */
const levelsAt = (
  walls: ReadonlyArray<number>,
  levels: ReadonlyArray<number>,
  x: number,
  y: number,
) =>
  levels.filter(
    (_, w) =>
      segDist2(x, y, walls[4 * w]!, walls[4 * w + 1]!, walls[4 * w + 2]!, walls[4 * w + 3]!).d2 <
      0.01,
  )

test("parapets close a deck's sides over a road passing under it, at the deck's top, and open them where a road on its level joins it", () => {
  // The parapets stand 3.75 m off the centreline: over the road under it on both sides, closed.
  for (const y of [3.75, -3.75])
    assert.deepEqual(
      levelsAt(built.walls, built.levels, 30, y),
      [150.2],
      `over the road under it at y ${y}`,
    )
  // Where the road on its level joins it from the north, open on that side alone.
  assert.deepEqual(levelsAt(built.walls, built.levels, 45, 3.75), [])
  assert.deepEqual(levelsAt(built.walls, built.levels, 46, -3.75), [150.2])
  assert.ok(
    built.walls.every((v) => Math.abs(v * 10 - Math.round(v * 10)) < 1e-9),
    "on 0.1 m",
  )
  assert.ok(
    built.walls.every(
      (_, k) =>
        k % 4 !== 0 ||
        Math.hypot(
          built.walls[k + 2]! - built.walls[k]!,
          built.walls[k + 3]! - built.walls[k + 1]!,
        ) <= 16,
    ),
    "16 m at most",
  )
})

test("parapets stay closed by a road at grade whose surface the terrain lifts off the deck's level, as the game stands a car on it", () => {
  // The joining road's profile is on the deck's level, but it runs at grade over a bank 156 m high
  // north-east of the deck: its surface floats over the terrain there (`roadZ`), past ONE_LEVEL over
  // the deck's top where it meets the parapet.
  const bank = build(
    ROADS,
    grid((x, y) => (x >= 42 && y >= 4 ? 156 : 130)),
  )
  assert.deepEqual(levelsAt(bank.walls, bank.levels, 46, 3.75), [150.2])
})

test("parapets open onto what a body goes on onto beside the deck, on its level, and no other bridge's", () => {
  // Ground beside the deck's north side from x 5 to 15, on its level or a road's height under it.
  const beside = (top: number, bridge: number) =>
    parapets(
      ROADS.map((r) => r.f),
      levelOf(ROADS),
      (way, x, y) => (way === bridge && y > 3 && x > 5 && x < 15 ? top : undefined),
    )
  const at = (p: ReturnType<typeof build>) => levelsAt(p.walls, p.levels, 9.7, 3.75)
  assert.deepEqual(at(beside(150.3, 0)), [], "on its level")
  assert.deepEqual(at(beside(145, 0)), [150.2], "under it")
  assert.deepEqual(at(beside(150.3, 1)), [150.2], "another way's")
  const open = beside(150.3, 0)
  assert.deepEqual(levelsAt(open.walls, open.levels, 9.7, -3.75), [150.2], "the other side")
})

test("parapetFaults: none where the parapets hold; an opening over the road under the deck, a parapet across a road on its level, a wall with no level over the road under it, each one", () => {
  const shipped = ROADS.map((r) => r.shipped),
    level = levelOf(ROADS)
  const walls = (drive: ReadonlyArray<number>, levels: ReadonlyArray<number>) => ({
    walls: drive,
    levels,
  })
  assert.deepEqual(parapetFaults(shipped, walls(built.walls, built.levels), level), [])
  // The parapets as they were, open over every road's carriageway: as if the road under the deck ran on its level.
  const before = build([
    DECK,
    road(
      2,
      "residential",
      4.5,
      [
        [30, -20],
        [30, 20],
      ],
      [150, 150],
    ),
    JOIN,
  ])
  const faults = parapetFaults(shipped, walls(before.walls, before.levels), level)
  assert.equal(faults.length, 1)
  assert.match(
    faults[0]!,
    /^primary bridge 1: open where no road on its level reaches it, at \(2\d\.\d, -3\.8\), its deck's top 150\.16 m$/,
  )
  // A parapet closed across the road joining the deck.
  assert.match(
    parapetFaults(
      shipped,
      walls([...built.walls, 43, 3.8, 47, 3.8], [...built.levels, 150.2]),
      level,
    )[0]!,
    /^primary bridge 1: its parapet at 150\.2 m stops a car on road 3 at 150\.\d+ m/,
  )
  // The parapets with no level stop the road under the deck.
  assert.match(
    parapetFaults(
      shipped,
      walls(
        built.walls,
        built.levels.map(() => NaN),
      ),
      level,
    )[0]!,
    /^primary bridge 1: a wall with no level stops a car on road 2 at 143\.12 m/,
  )
})

test("parapetFaults reads a road at grade where the parapet stands: one ending where a road climbing with the terrain leaves the deck's level holds, one closed along all of it fails", () => {
  // A primary road at grade beside the deck, its carriageway reaching 2.5 m past the parapet, its
  // profile 140 m, over terrain climbing 1.5 m a metre east of x 10 to 158 m: its surface crosses
  // the deck's level, 150.16 m, along the parapet.
  const SIDE = road(
    4,
    "primary",
    7,
    [
      [0, 6],
      [60, 6],
    ],
    [140, 140],
  )
  const roads = [DECK, SIDE],
    climb = grid((x) => Math.min(158, Math.max(140, 140 + 1.5 * (x - 10)))),
    level = levelOf(roads, climb)
  const walls = (p: ReturnType<typeof build>) => ({
    walls: p.walls,
    levels: p.levels,
  })
  assert.deepEqual(
    parapetFaults(
      roads.map((r) => r.shipped),
      walls(build(roads, climb)),
      level,
    ),
    [],
  )
  // The parapets built as if the road kept to its profile: closed along it, where it is on the deck's level.
  assert.match(
    parapetFaults(
      roads.map((r) => r.shipped),
      walls(build(roads)),
      level,
    )[0]!,
    /^primary bridge 1: its parapet at 150\.2 m stops a car on road 4 at 1(4[89]|5[01])\.\d+ m/,
  )
})

// Regression: the A15's carriageways at Aulla, the 13.5 m 491154922 and the 10 m 136455102, climb
// side by side 1.1–2.7 m apart, their decks overlapping in plan: a parapet piece of 16 m on the 6%
// deck stood 0.51 m off its deck's top, at 76.8 m over 76.29, and a car at 78.54 m on the other
// deck, 2.25 m over the top, met it.
test("parapets: each piece within 0.1 m of its deck's top all along it, and a deck beside another a little over ONE_LEVEL off its level stops no car on it", () => {
  // Two 10 m decks along x 0–100, 9 m apart, climbing 6% from 130 and 132.15 m: each one's inner
  // parapet stands on the other's carriageway.
  const lower = road(
      1,
      "motorway",
      10,
      [
        [0, 0],
        [100, 0],
      ],
      [130, 136],
      "bridge",
    ),
    upper = road(
      2,
      "motorway",
      10,
      [
        [0, 9],
        [100, 9],
      ],
      [132.15, 138.15],
      "bridge",
    ),
    roads = [lower, upper],
    level = levelOf(roads),
    { walls, levels } = build(roads)
  for (let w = 0; w < levels.length; w++) {
    const [ax, ay, bx, by] = walls.slice(4 * w, 4 * w + 4) as [number, number, number, number]
    // The lower deck's parapets stand at y ±5.25, the upper's at 3.75 and 14.25.
    const deck = Math.abs(Math.abs(ay) - 5.25) < 0.1 ? 0 : 1
    for (const [x, y] of [
      [ax, ay],
      [bx, by],
    ] as const)
      assert.ok(
        Math.abs(levels[w]! - level(deck, x, y)) <= 0.1 + 1e-9,
        `a piece at ${levels[w]} m by the deck's top ${level(deck, x, y)} m`,
      )
  }
  assert.deepEqual(
    parapetFaults(
      roads.map((r) => r.shipped),
      { walls, levels },
      level,
    ),
    [],
  )
})

// Regression: at Gragnola, Via Borgo Lucido runs off its 3.4 m bridge into a passage under a house
// through 2.2 m at grade, and nothing walled that piece: a car drove off it into the river.
test("parapets run on along a mouth link to its tunnel's mouth, joined to its deck's, and along no piece a vehicle stands on whole", () => {
  // A 3.4 m deck along y 0 to x 20 over the valley, a 5 m road at grade on the bank from there into
  // a 5 m tunnel at x 22.2 (or 0.1 m past the shortest vehicle's length, LINK).
  const linked = (mouth: number) => [
    road(
      5,
      "unclassified",
      3.4,
      [
        [0, 0],
        [20, 0],
      ],
      [150, 150],
      "bridge",
    ),
    road(
      6,
      "unclassified",
      5,
      [
        [20, 0],
        [mouth, 0],
      ],
      [150, 150],
    ),
    road(
      7,
      "unclassified",
      5,
      [
        [mouth, 0],
        [30, 0],
      ],
      [150, 150],
      "tunnel",
    ),
  ]
  const bank = grid((x) => (x < 20 ? 130 : 150)),
    roads = linked(22.2),
    { walls, levels } = build(roads, bank)
  // Along both sides of the link, 2.75 m off its line, and to them across the deck's end from each of
  // its parapets, 1.95 m off: at the link's top, 150.14 m, to 0.1 m.
  for (const [x, y] of [
    [21.1, 2.75],
    [21.1, -2.75],
    [20, 2.4],
    [20, -2.4],
  ] as const)
    assert.deepEqual(levelsAt(walls, levels, x, y), [150.1], `at (${x}, ${y})`)
  const level = levelOf(roads, bank),
    shipped = roads.map((r) => r.shipped)
  assert.deepEqual(parapetFaults(shipped, { walls, levels }, level), [])
  // Without the link's walls: open along it.
  const kept = levels.flatMap((_, w) =>
    Math.abs(Math.abs(walls[4 * w + 1]!) - 2.75) < 0.1 ? [] : [w],
  )
  assert.match(
    parapetFaults(
      shipped,
      {
        walls: kept.flatMap((w) => walls.slice(4 * w, 4 * w + 4)),
        levels: kept.map((w) => levels[w]!),
      },
      level,
    )[0]!,
    /^unclassified mouth link 6: open where no road on its level reaches it/,
  )
  // A piece longer than LINK is a road at grade: nothing walls it.
  const longer = build(linked(20 + LINK + 0.1), bank)
  assert.deepEqual(levelsAt(longer.walls, longer.levels, 21.5, 2.75), [])
})

// A footway at a mouth link's end or along it left it no link: neither side was walled.
test("parapets wall a mouth link that a footway meets at its deck's end or along it, open where the footway reaches them", () => {
  const bank = grid((x) => (x < 20 ? 130 : 150))
  for (const at of [20, 21.1]) {
    const roads = [
      road(
        5,
        "unclassified",
        3.4,
        [
          [0, 0],
          [20, 0],
        ],
        [150, 150],
        "bridge",
      ),
      road(
        6,
        "unclassified",
        5,
        [
          [20, 0],
          [21.1, 0],
          [22.2, 0],
        ],
        [150, 150, 150],
      ),
      road(
        7,
        "unclassified",
        5,
        [
          [22.2, 0],
          [30, 0],
        ],
        [150, 150],
        "tunnel",
      ),
      road(
        8,
        "path",
        2,
        [
          [at, 0],
          [at, 12],
        ],
        [150, 150],
      ),
    ]
    const { walls, levels } = build(roads, bank)
    // The link's side away from the footway walled, the footway's side open where it reaches.
    assert.deepEqual(levelsAt(walls, levels, 21.6, -2.75), [150.1], `a footway at x ${at}`)
    assert.deepEqual(levelsAt(walls, levels, at, 2.75), [], `a footway at x ${at}`)
    assert.deepEqual(
      parapetFaults(
        roads.map((r) => r.shipped),
        { walls, levels },
        levelOf(roads, bank),
      ),
      [],
    )
  }
})

// A link turned off its deck's line opens the parapet on the inside of the turn, back past the deck's last segment where that is short.
test("parapets join a mouth link's walls to its deck's parapets where these stop, at the deck's end or as far back as a turned link opens them", () => {
  const bank = grid((x) => (x < 20 ? 130 : 150)),
    // 2.2 m on from the deck's end, straight or turned 45° to the left.
    straight = [22.2, 0] as const,
    turned = [21.6, 1.6] as const
  const cases = [
    { deck: [0, 20], mouth: straight, back: 0 },
    { deck: [0, 20], mouth: turned, back: 1.5 },
    { deck: [0, 19, 20], mouth: turned, back: 1.5 },
  ].flatMap((c) => [c, { ...c, deck: [...c.deck].reverse() }])
  for (const { deck, mouth, back } of cases) {
    const beyond = [20 + (mouth[0] - 20) * 5, mouth[1] * 5] as const
    const roads = [
      road(
        5,
        "unclassified",
        3.4,
        deck.map((x) => [x, 0] as const),
        deck.map(() => 150),
        "bridge",
      ),
      road(6, "unclassified", 5, [[20, 0], mouth], [150, 150]),
      road(7, "unclassified", 5, [mouth, beyond], [150, 150], "tunnel"),
    ]
    const { walls, levels } = build(roads, bank)
    const label = `a mouth at (${mouth}), the deck [${deck}]`
    // The walls run end to end on each side: free ends only at the deck's start and the mouth.
    const ends = new Map<string, number>()
    for (let e = 0; e < walls.length; e += 2) {
      const key = `${walls[e]!},${walls[e + 1]!}`
      ends.set(key, (ends.get(key) ?? 0) + 1)
    }
    const len = Math.hypot(mouth[0] - 20, mouth[1]),
      off = (side: number): string =>
        `${r1(mouth[0] - (mouth[1] / len) * side * 2.75)},${r1(mouth[1] + ((mouth[0] - 20) / len) * side * 2.75)}`
    assert.deepEqual(
      [...ends].flatMap(([key, n]) => (n === 1 ? [key] : [])).sort(),
      [`0,${r1(-1.95)}`, `0,${r1(1.95)}`, off(1), off(-1)].sort(),
      label,
    )
    // The deck's own parapets, on y -1.9 and 2: whole on the outside, and back from its end inside the turn.
    const reaches = (y: number) =>
      Math.max(
        ...walls.flatMap((v, k) =>
          k % 2 === 0 && Math.abs(walls[k + 1]! - y) < 0.01 && v <= 20 ? [v] : [],
        ),
      )
    assert.equal(reaches(r1(-1.95)), 20, label)
    assert.ok(Math.abs(20 - reaches(r1(1.95)) - back) < 0.35, `${label}: ${reaches(r1(1.95))}`)
    assert.deepEqual(
      parapetFaults(
        roads.map((r) => r.shipped),
        { walls, levels },
        levelOf(roads, bank),
      ),
      [],
      label,
    )
  }
})

// Regression (#488): a parapet opened within half a road's width of the road's line, and so in a half circle past its end: where a
// wider road carried on from a bridge, a car drove through the last metres of its railing.
test("parapets stand to a deck's end where a wider road carries on from it, and open where its carriageway lies, as drawn", () => {
  /** How far along the deck, 7 m wide along y 0 to x 60, its parapet on `side` stands, m. */
  const standsTo = (on: ReadonlyArray<readonly [number, number]>, side: 1 | -1) => {
    const roads = [
        DECK,
        road(
          4,
          "primary",
          12,
          on,
          on.map(() => 150),
        ),
      ],
      { walls, levels } = build(roads)
    assert.deepEqual(
      parapetFaults(
        roads.map((r) => r.shipped),
        { walls, levels },
        levelOf(roads),
      ),
      [],
    )
    return Math.max(
      ...walls.flatMap((x, k) =>
        k % 2 === 0 && Math.abs(walls[k + 1]! - side * 3.75) < 0.1 ? [x] : [],
      ),
    )
  }
  const straight = [
    [60, 0],
    [90, 0],
  ] as const
  for (const side of [1, -1] as const) assert.ok(standsTo(straight, side) > 59.7)
  // Turned 45° to the left, its square end lies over the parapet on that side from x 56.25 on, and clear of the other.
  const turned = [
    [60, 0],
    [80, 20],
  ] as const
  assert.ok(Math.abs(standsTo(turned, 1) - 56.25) < 0.3)
  assert.ok(standsTo(turned, -1) > 59.7)
  // A road past the deck's end that bends there, 90° round the corner (52, -2) its ribbon fills: the parapet beside it opens from x 52 on.
  const bend = [
    [90, 4],
    [58, 4],
    [58, -30],
  ] as const
  assert.ok(Math.abs(standsTo(bend, 1) - 52) < 0.3)
})

test("parapetFaults: a parapet open past a road's square end, as far as the half circle round it", () => {
  const on = road(
      4,
      "primary",
      12,
      [
        [60, 0],
        [90, 0],
      ],
      [150, 150],
    ),
    roads = [DECK, on],
    { walls, levels } = build(roads),
    // The walls on the deck's north side cut back to where the half circle 6 m round (60, 0) crosses them.
    cut = walls.map((v, k) => (k % 2 === 0 && walls[k + 1]! > 0 ? Math.min(v, 55.3) : v))
  assert.match(
    parapetFaults(
      roads.map((r) => r.shipped),
      { walls: cut, levels },
      levelOf(roads),
    )[0]!,
    /^primary bridge 1: open where no road on its level reaches it, at \(55\.\d, 3\.8\)/,
  )
})
