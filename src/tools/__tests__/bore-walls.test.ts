import assert from "node:assert/strict"
import { test } from "node:test"

import { BORE_KERB, ON_DECK, ONE_LEVEL, ROAD_PAD, type RoadClass } from "../../sim/map/kinds.ts"
import { PERSON_RADIUS } from "../../sim/tuning.ts"
import { boreWalls } from "../bore-walls.ts"
import { gridGround, levelOn } from "../build-ground.ts"
import type { RoadF } from "../features.ts"
import { segDist2 } from "../geometry.ts"
import type { Grid } from "../terrain.ts"
import { boreFaults, CAR, floorFaults, type ShippedRoad, WALKER } from "./bore-walls.ts"

/** A road as the build carries it (`f`) and as the map ships it, its profile `z` at every vertex or each one's. */
const road = (
  id: number,
  cls: RoadClass,
  w: number,
  pts: ReadonlyArray<readonly [number, number]>,
  z: number | ReadonlyArray<number>,
  tunnel?: true,
) => {
  const f: RoadF = {
    id,
    cls,
    w,
    surface: "asphalt",
    private: false,
    ...(tunnel ? { tunnel } : {}),
    pts: pts.map(([x, y]) => ({ x, y })),
  }
  const shipped: ShippedRoad = {
    ...f,
    pts: pts.flat(),
    z: typeof z === "number" ? pts.map(() => z) : z,
  }
  return { f, shipped }
}

// A primary road's 7 m tunnel, its floor 100.16 m (its profile 100 m, ROAD_LIFT 0.16 m), in from its
// approach at grade along y 0 at x 0, turning 45° left at x 30 and on as a second way from (50, 20),
// turning 45° right there; a residential road in a tunnel of its own joins it on its level at x 15
// from the south, and a residential road at grade crosses the hill over it at x 70.
const APPROACH = road(
  1,
  "primary",
  7,
  [
    [-25, 0],
    [0, 0],
  ],
  100,
)
const BORE = road(
  2,
  "primary",
  7,
  [
    [0, 0],
    [15, 0],
    [30, 0],
    [50, 20],
  ],
  100,
  true,
)
const ON = road(
  3,
  "primary",
  7,
  [
    [50, 20],
    [85, 20],
  ],
  100,
  true,
)
const BRANCH = road(
  4,
  "residential",
  4.5,
  [
    [15, 0],
    [15, -30],
  ],
  100,
  true,
)
const OVER = road(
  5,
  "residential",
  4.5,
  [
    [70, -38],
    [70, 38],
  ],
  112,
)
const ROADS = [APPROACH, BORE, ON, BRANCH, OVER]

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
/** The hill: 112 m a.s.l. from x 6 east, the approach's cutting west of it at the floor's 100 m. */
const HILL = grid((x) => (x >= 6 ? 112 : 100))
const ground = gridGround(
    HILL,
    ROADS.map((r) => r.f),
    ROADS.map((r) => r.shipped),
  ),
  level = levelOn(ground)
const built = boreWalls(
  ROADS.map((r) => r.f),
  level,
  ground.terrainZ,
)

/** The levels of the walls of `built` within `r` m of (x, y). */
const levelsAt = (x: number, y: number, r = 0.15, { walls, levels } = built) =>
  levels.filter(
    (_, w) =>
      segDist2(x, y, walls[4 * w]!, walls[4 * w + 1]!, walls[4 * w + 2]!, walls[4 * w + 3]!).d2 <
      r * r,
  )

test("bore walls stand BORE_KERB past a tunnel's carriageway at its floor's level under the hill, none where the hill stands no higher than the floor", () => {
  const wall = 3.5 + BORE_KERB
  for (const y of [wall, -wall]) {
    assert.deepEqual(levelsAt(8, y), [100.2], `under the hill at y ${y}`)
    assert.deepEqual(levelsAt(1, y, 0.5), [], `in the cutting at y ${y}`)
  }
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

test("bore walls open where a road on the floor's level joins the bore, close round the outside of its bends and joints, and stay closed under a road over the hill", () => {
  const wall = 3.5 + BORE_KERB
  assert.deepEqual(levelsAt(16, -wall), [], "where the branch joins it from the south")
  assert.deepEqual(levelsAt(16, wall), [100.2], "across from the branch")
  // Round the bend at (30, 0), turning left: its outside is south-east, its inside north-west.
  for (let a = -Math.PI / 2; a <= -Math.PI / 4; a += Math.PI / 32)
    assert.equal(levelsAt(30 + wall * Math.cos(a), wall * Math.sin(a)).length > 0, true, `at ${a}`)
  // Inside it the two segments' walls cross 1.9 m short of the bend, and neither runs on past there.
  assert.deepEqual(levelsAt(29.5, wall), [], "the first segment's, past the crossing")
  assert.deepEqual(levelsAt(27.2, 3.6), [], "the second one's, before it")
  // Under the road over the hill at x 70, 12 m over the floor.
  assert.deepEqual(levelsAt(70, 20 + wall), [100.2])
  for (const body of [CAR, WALKER])
    assert.deepEqual(
      boreFaults(
        ROADS.map((r) => r.shipped),
        body,
        { walls: built.walls, levels: body === WALKER ? built.onFoot : built.levels },
        level,
        ground.terrainZ,
      ),
      [],
    )
})

test("boreFaults: an opening under the hill where no road on the floor's level reaches, and a wall with a level across a carriageway on its level, each one", () => {
  const shipped = ROADS.map((r) => r.shipped)
  const faults = (walls: ReadonlyArray<number>, levels: ReadonlyArray<number>) =>
    boreFaults(shipped, CAR, { walls, levels }, level, ground.terrainZ)
  // The walls round the bend at (30, 0) taken out.
  const kept = built.levels.flatMap((_, w) =>
    Math.hypot(built.walls[4 * w]! - 30, built.walls[4 * w + 1]!) < 6 ? [] : [w],
  )
  const open = faults(
    kept.flatMap((w) => built.walls.slice(4 * w, 4 * w + 4)),
    kept.map((w) => built.levels[w]!),
  )
  assert.equal(open.length, 1)
  assert.match(open[0]!, /^primary tunnel 2: open under the hill at \(.+\), its floor 100\.16 m$/)
  // A wall on the floor's level across the bore.
  assert.match(
    faults([...built.walls, 20, -2, 20, 2], [...built.levels, 100.2])[0]!,
    /^primary tunnel 2: a wall at 100\.2 m stops a car on road 2 at 100\.16–100\.16 m/,
  )
})

test("floorFaults: a car anywhere inside a bore's walls stands on its floor, never on the hill, and a wheel thrown up off it under the hill lands on it; where the hill holds one, one fault", () => {
  const shipped = ROADS.map((r) => r.shipped)
  assert.deepEqual(floorFaults(shipped, level, ground), [])
  // The floor reaching ROAD_PAD past the carriageway alone, as it did (issue #265): under the hill
  // the kerbs short of the branch stand on it.
  const kerbs = floorFaults(shipped, level, {
    ...ground,
    groundZ: (x, y, near) =>
      x > 6 && x < 11 && Math.abs(y) > 3.5 + ROAD_PAD
        ? ground.terrainZ(x, y)
        : ground.groundZ(x, y, near),
  })
  assert.equal(kerbs.length, 1)
  assert.match(
    kerbs[0]!,
    /^primary tunnel 2: a car on its floor at 100\.16 m stands on the hill at 112\.00 m at \(6\.5, 4\.\d\)$/,
  )
  // The floor gone in the kerbs over a hill 0.3 m under it, within ON_DECK, as round the bend of
  // Lunigiana's 1326730181.
  const low = (x: number, y: number) =>
      x > 6 && x < 11 && Math.abs(y) > 3.5 + ROAD_PAD ? 99.86 : ground.terrainZ(x, y),
    step = floorFaults(shipped, level, {
      ...ground,
      terrainZ: low,
      groundZ: (x, y, near) => (low(x, y) === 99.86 ? 99.86 : ground.groundZ(x, y, near)),
    })
  assert.equal(step.length, 1)
  assert.match(
    step[0]!,
    /^primary tunnel 2: a car on its floor at 100\.16 m stands on the hill at 99\.86 m at \(6\.5, 4\.\d\)$/,
  )
  // The same for someone on foot alone, as round the outside of Cesena's 615269461's bend.
  const walker = floorFaults(shipped, level, {
    ...ground,
    terrainZ: low,
    footZ: (x, y, near) => (low(x, y) === 99.86 ? 99.86 : ground.footZ(x, y, near)),
  })
  assert.equal(walker.length, 1)
  assert.match(
    walker[0]!,
    /^primary tunnel 2: someone on foot on its floor at 100\.16 m stands on the hill at 99\.86 m at \(6\.5, 4\.\d\)$/,
  )
  // The hill holding a wheel thrown up past the floor's hold there, as it did in the SR445's east
  // mouth before the hold.
  const thrown = floorFaults(shipped, level, {
    ...ground,
    groundZ: (x, y, near) =>
      x > 6 && x < 11 && near !== undefined && near > 100.16 + ON_DECK
        ? ground.terrainZ(x, y)
        : ground.groundZ(x, y, near),
  })
  assert.equal(thrown.length, 1)
  assert.match(
    thrown[0]!,
    /^primary tunnel 2: a wheel thrown 0\.6 m up off its floor at 100\.16 m lands on the hill at 112\.00 m at \(6\.5, 4\.\d\)$/,
  )
})

test("boreFaults: an opening under the hill shorter than two of the build's samples at a wall's end is none, a longer one is", () => {
  // The bore's north wall from where the hill rises out of the cutting, x 2.3, on to x 15.
  const north = 3.5 + BORE_KERB,
    w = built.levels.findIndex(
      (_, w) =>
        built.walls[4 * w] === 2.3 &&
        built.walls[4 * w + 1] === north &&
        built.walls[4 * w + 2] === 15 &&
        built.walls[4 * w + 3] === north,
    )
  assert.ok(w >= 0)
  const shortBy = (cut: number) => {
    const walls = [...built.walls]
    walls[4 * w] = 2.3 + cut
    return boreFaults(
      ROADS.map((r) => r.shipped),
      CAR,
      { walls, levels: built.levels },
      level,
      ground.terrainZ,
    )
  }
  assert.deepEqual(shortBy(0.4), [], "open at x 2.25 alone")
  assert.match(shortBy(1)[0]!, /^primary tunnel 2: open under the hill at \(2\.3, 4\.5\)/)
})

// Two service roads' tunnels side by side under the hill, their carriageways overlapping in plan as a
// garage's ramps are drawn (Cesena's 775633109 and 775633114): LOW on the level at 100 m, its floor
// 100.1 m (a service road's ROAD_LIFT), and RAMP 2.1 m north of it falling 11.5% from 106 m to
// 101.4 m, so LOW's north wall stands 1.1 m inside RAMP's carriageway, on its floor's level from x 54.8.
const LOW = road(
  6,
  "service",
  3.5,
  [
    [20, 0],
    [60, 0],
  ],
  100,
  true,
)
const RAMP = road(
  7,
  "service",
  3.5,
  [
    [20, 2.1],
    [60, 2.1],
  ],
  [106, 101.4],
  true,
)

test("a bore's wall opens across a ramp beside it from where a car on the ramp can touch it on the wall's level: half a bus short of where the ramp comes onto it", () => {
  const stacked = [LOW, RAMP],
    under = gridGround(
      HILL,
      stacked.map((r) => r.f),
      stacked.map((r) => r.shipped),
    ),
    on = levelOn(under),
    walls = boreWalls(
      stacked.map((r) => r.f),
      on,
      under.terrainZ,
    )
  const north = 1.75 + BORE_KERB
  // A bus on the ramp at x 54.8 touches LOW's wall 5.4 m back up it, by x 49.4.
  assert.deepEqual(levelsAt(30, north, 0.15, walls), [100.1], "where the ramp is well over it")
  assert.deepEqual(
    levelsAt(50, north, 0.15, walls),
    [],
    "a bus's half length short of where the ramp reaches it",
  )
  assert.deepEqual(
    boreFaults(
      stacked.map((r) => r.shipped),
      CAR,
      walls,
      on,
      under.terrainZ,
    ),
    [],
  )
})

// A path's 1.5 m tunnel on from a stair's 2 m one at (40, −20), each a way of its own, the path's
// listed first: its walls 1.75 m out, the stair's 2 m.
const PATH = road(
  8,
  "path",
  1.5,
  [
    [40, -20],
    [60, -20],
  ],
  100,
  true,
)
const STAIR = road(
  9,
  "steps",
  2,
  [
    [20, -20],
    [40, -20],
  ],
  100,
  true,
)

test("a joint of bores is walled across the wider one's end, on the narrower one's walls past it, and round its disc on the outside of a bend", () => {
  // An 11 m primary bore from x 10 on into a 6 m one at (40, 0) and on east, and a 2 m stair's bore
  // on into a 1.5 m path's (PATH, STAIR): the wide one's round end opened the narrow one's walls for
  // 4.5 m past the joint, the nearest wall left 2.1 m outside them.
  const wide = road(
      14,
      "primary",
      11,
      [
        [10, 0],
        [40, 0],
      ],
      100,
      true,
    ),
    narrow = road(
      15,
      "secondary",
      6,
      [
        [40, 0],
        [70, 0],
      ],
      100,
      true,
    )
  for (const [joined, step, walls] of [
    [[wide, narrow], 4.75, [42, 44]],
    [[PATH, STAIR], 1.9, [40.5, 41]],
  ] as const) {
    const y0 = joined[0].shipped.pts[1]!,
      under = gridGround(
        HILL,
        joined.map((r) => r.f),
        joined.map((r) => r.shipped),
      ),
      on = levelOn(under),
      built = boreWalls(
        joined.map((r) => r.f),
        on,
        under.terrainZ,
      ),
      o = Math.min(...joined.map((r) => r.f.w / 2 + BORE_KERB))
    for (const side of [1, -1]) {
      assert.equal(levelsAt(40.15, y0 + side * step, 0.15, built).length > 0, true, `step ${side}`)
      for (const x of walls)
        assert.equal(levelsAt(x, y0 + side * o, 0.15, built).length > 0, true, `${x}, ${side}`)
    }
    assert.deepEqual(
      boreFaults(
        joined.map((r) => r.shipped),
        CAR,
        built,
        on,
        under.terrainZ,
      ),
      [],
    )
  }
})

test("a road with no bore ending on a bore running on through leaves the bore's far wall standing past its round end", () => {
  // A 1.5 m path's bore through (30, 0) under the hill, and a 4.5 m building passage (no bore) on
  // its level ending there from the south: its carriageway's round end reached 2.25 m past the
  // path's line, past the path's far wall 1.75 m off it.
  const path = road(
      16,
      "path",
      1.5,
      [
        [10, 0],
        [30, 0],
        [50, 0],
      ],
      100,
      true,
    ),
    under = road(
      17,
      "residential",
      4.5,
      [
        [30, -20],
        [30, 0],
      ],
      100,
      true,
    ),
    passage = {
      f: { ...under.f, passage: true as const },
      shipped: { ...under.shipped, passage: true },
    },
    joined = [path, passage],
    at = gridGround(
      HILL,
      joined.map((r) => r.f),
      joined.map((r) => r.shipped),
    ),
    on = levelOn(at),
    built = boreWalls(
      joined.map((r) => r.f),
      on,
      at.terrainZ,
    )
  assert.equal(levelsAt(30, 0.75 + BORE_KERB, 0.15, built).length > 0, true, "the far wall")
  assert.deepEqual(levelsAt(30, -0.75 - BORE_KERB, 0.15, built), [], "where the passage joins")
  const faults = (gone: (w: number) => boolean) =>
    boreFaults(
      joined.map((r) => r.shipped),
      CAR,
      {
        walls: built.walls.filter((_, k) => !gone(k >> 2)),
        levels: built.levels.filter((_, w) => !gone(w)),
      },
      on,
      at.terrainZ,
    )
  assert.deepEqual(
    faults(() => false),
    [],
  )
  // Without the far wall's pieces there, the check finds the opening.
  const far = (w: number) =>
    segDist2(
      30,
      0.75 + BORE_KERB,
      built.walls[4 * w]!,
      built.walls[4 * w + 1]!,
      built.walls[4 * w + 2]!,
      built.walls[4 * w + 3]!,
    ).d2 <
    0.15 ** 2
  assert.match(faults(far)[0] ?? "", /^path tunnel 16: open under the hill at \(/)
})

test("a wide bore ending on a narrower one running on through leaves the narrower one's far wall standing", () => {
  // A primary road's 7 m bore from x 10 ending at (40, 0), on a service road's 3.5 m bore running
  // north–south through there: the wide one's round end would reach 4.35 m past (40, 0), 1.6 m past
  // the narrow one's far wall at x 42.75.
  const through = road(
      10,
      "service",
      3.5,
      [
        [40, -30],
        [40, 0],
        [40, 30],
      ],
      100,
      true,
    ),
    stem = road(
      11,
      "primary",
      7,
      [
        [10, 0],
        [40, 0],
      ],
      100,
      true,
    ),
    t = [through, stem],
    under = gridGround(
      HILL,
      t.map((r) => r.f),
      t.map((r) => r.shipped),
    ),
    on = levelOn(under),
    walls = boreWalls(
      t.map((r) => r.f),
      on,
      under.terrainZ,
    )
  assert.deepEqual(levelsAt(42.75, 1, 0.15, walls), [100.1], "the far wall")
  assert.deepEqual(
    levelsAt(37.25, 0, 0.15, walls),
    [],
    "the near one, where the wide bore comes in",
  )
  assert.deepEqual(
    boreFaults(
      t.map((r) => r.shipped),
      CAR,
      walls,
      on,
      under.terrainZ,
    ),
    [],
  )
})

test("a bore ending at a slant on a narrower one running on through is walled across its end on either side of the narrow one", () => {
  // A primary road's 7 m bore ending at (40, 0) 15° off a service road's 3.5 m bore running
  // north–south through there: its walls end 4.35 m either side of (40, 0), 1.6 m past the narrow
  // one's, and its room ends square across the gaps between them.
  const through = road(
      12,
      "service",
      3.5,
      [
        [40, -30],
        [40, 0],
        [40, 30],
      ],
      100,
      true,
    ),
    slant = (15 * Math.PI) / 180,
    stem = road(
      13,
      "primary",
      7,
      [
        [40 - 30 * Math.sin(slant), -30 * Math.cos(slant)],
        [40, 0],
      ],
      100,
      true,
    ),
    t = [through, stem],
    under = gridGround(
      HILL,
      t.map((r) => r.f),
      t.map((r) => r.shipped),
    ),
    on = levelOn(under),
    walls = boreWalls(
      t.map((r) => r.f),
      on,
      under.terrainZ,
    )
  // Across its end, on either side of the narrow one's room.
  assert.equal(levelsAt(43.9, -0.9, 0.15, walls).length > 0, true, "the obtuse corner")
  assert.equal(levelsAt(36.7, 1.05, 0.15, walls).length > 0, true, "the acute corner")
  assert.deepEqual(
    boreFaults(
      t.map((r) => r.shipped),
      CAR,
      walls,
      on,
      under.terrainZ,
    ),
    [],
  )
})

test("a bore wall stands within LEVEL_STEP of its floor along a segment whose floor sags and rises again", () => {
  // One 60 m segment as the build reads it, its profile as shipped sagging from 100 m to 95 m at its
  // middle and back: its ends on one level.
  const f: RoadF = {
      id: 12,
      cls: "secondary",
      w: 6,
      surface: "asphalt",
      private: false,
      tunnel: true,
      pts: [
        { x: 20, y: -30 },
        { x: 80, y: -30 },
      ],
    },
    shipped: ShippedRoad = { ...f, pts: [20, -30, 50, -30, 80, -30], z: [100, 95, 100] },
    under = gridGround(HILL, [f], [shipped]),
    on = levelOn(under),
    { walls, levels } = boreWalls([f], on, under.terrainZ)
  assert.ok(levels.length > 0)
  levels.forEach((level, w) => {
    for (const end of [0, 2]) {
      const floor = on(0, walls[4 * w + end]!, walls[4 * w + end + 1]!)
      assert.ok(
        Math.abs(level - floor) <= 0.15,
        `its wall at ${level} m by (${walls[4 * w + end]}, ${walls[4 * w + end + 1]}), its floor ${floor.toFixed(2)} m`,
      )
    }
  })
})

// Regression: for someone on foot the check knew a bore's wall by its lowered level alone, and missed one on the floor's.
test("boreFaults: a wall on a bore's floor's level across a path under it, which stops whoever walks there", () => {
  const path = road(
      14,
      "path",
      2,
      [
        [20, -15],
        [20, 15],
      ],
      98.2,
      true,
    ),
    roads = [APPROACH, BORE, ON, path],
    shipped = roads.map((r) => r.shipped),
    under = gridGround(
      HILL,
      roads.map((r) => r.f),
      shipped,
    ),
    on = levelOn(under),
    { walls, onFoot } = boreWalls(
      roads.map((r) => r.f),
      on,
      under.terrainZ,
    ),
    faults = (more: ReadonlyArray<number>, level: ReadonlyArray<number>) =>
      boreFaults(
        shipped,
        WALKER,
        { walls: [...walls, ...more], levels: [...onFoot, ...level] },
        on,
        under.terrainZ,
      )
  assert.deepEqual(faults([], []), [])
  assert.match(
    faults([18, 3, 22, 3], [100.1]).join(),
    /primary tunnel 2: a wall at 100\.1 m stops someone on foot on road 14 at 98\.\d\d–98\.\d\d m/,
  )
})

/** A 2 m wide path tunnel 20 m long climbing at `grade` from (20, −30) to (40, −30), `cover` m under ground as steep, and its walls. */
const steep = (grade: number, cover: number) => {
  const f: RoadF = {
      id: 13,
      cls: "path",
      w: 2,
      surface: "asphalt",
      private: false,
      tunnel: true,
      pts: [
        { x: 20, y: -30 },
        { x: 40, y: -30 },
      ],
    },
    shipped: ShippedRoad = { ...f, pts: [20, -30, 40, -30], z: [100, 100 + 20 * grade] },
    under = gridGround(
      grid((x) => 100 + grade * (x - 20) + cover),
      [f],
      [shipped],
    ),
    on = levelOn(under),
    { walls, onFoot } = boreWalls([f], on, under.terrainZ)
  /** Whether someone at (x, y) on ground at `z` touches a wall they meet. */
  const stopped = (x: number, y: number, z: number) =>
    onFoot.some(
      (level, w) =>
        Math.abs(level - z) < ONE_LEVEL &&
        segDist2(x, y, walls[4 * w]!, walls[4 * w + 1]!, walls[4 * w + 2]!, walls[4 * w + 3]!).d2 <
          PERSON_RADIUS ** 2,
    )
  /** Each wall's level for walkers, and how far east it runs. */
  const each = onFoot.map((level, w) => ({
    level,
    east: Math.max(walls[4 * w]!, walls[4 * w + 2]!),
  }))
  return { stopped, each, floorAt: (x: number) => on(0, x, -30), hillAt: under.terrainZ }
}

// Regression: read off each wall's middle, a walker's level left someone climbing a steep path tunnel (Cesena's 615269461) too
// little to spare, and they stepped out through its wall; read off its highest floor alone, it stopped someone on the ground
// just over the tunnel.
test("a steep bore's walls for walkers stop anyone on its floor, under a hill or 0.6 m of ground, and nobody on that ground", () => {
  for (const [grade, cover] of [
    [0.6, 6],
    [0.3, 0.6],
  ] as const) {
    const { stopped, each, floorAt, hillAt } = steep(grade, cover)
    // Every wall alone, not only where the next one uphill stops them too.
    for (const { level, east } of each)
      assert.ok(
        floorAt(east + PERSON_RADIUS) - level < ONE_LEVEL,
        `a wall at ${level} m lets out whoever stands past its uphill end at x ${east}`,
      )
    for (let x = 22; x <= 38; x += 0.05)
      for (const side of [-1, 1]) {
        const y = -30 + side * (1 + BORE_KERB - PERSON_RADIUS + 0.02)
        assert.ok(
          stopped(x, y, floorAt(x + PERSON_RADIUS)),
          `open at x ${x.toFixed(2)} under ${cover} m`,
        )
        for (let off = 0; off <= 3; off += 0.1)
          assert.ok(
            !stopped(x, -30 + side * off, hillAt(x, -30 + side * off)),
            `a wall in the way at x ${x.toFixed(2)}, ${off.toFixed(1)} m off, ${cover} m over the floor`,
          )
      }
  }
})
