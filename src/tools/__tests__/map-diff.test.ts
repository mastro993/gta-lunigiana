import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { test } from "node:test"

import { MAP_VERSION } from "../../sim/map/format/sections.ts"
import { packLanes } from "../../sim/map/lane-table.ts"
import { exitCodeOf, parseArgs } from "../map-diff-args.ts"
import { diffMaps, formatDiff } from "../map-diff.ts"
import type { JoinedMap } from "../map-file.ts"
import { tempDir } from "./git-repo.ts"

type MonzoneMap = JoinedMap

/** Each lane class's lane offsets per traffic edge, b → a then a → b. */
const LANES = {
  panda: [1.5, 1.5, -1, -1],
  ape: [1, 1, 0.5, 0.5],
  truck: [-1, -1, -1, -1],
  giulia: [1.5, 1.25, -1, -1],
  van: [1.25, 1.25, -1, -1],
  tractor: [-1, -1, 1.5, 1.5],
  bus: [-1, -1, 1.75, 1.75],
}

const MAP: MonzoneMap = {
  version: MAP_VERSION,
  name: "monzone",
  hash: "0123456789abcdef",
  origin: { lat: 44.2, lon: 10.1 },
  mPerDeg: { lat: 111_000, lon: 80_000 },
  bounds: { minX: -50, minY: -20, maxX: 50, maxY: 20 },
  outline: [[-50, -20, 50, -20, 50, 20, -50, 20]],
  heightmap: { cell: 4, cols: 3, rows: 2, x0: -52, y0: -24, data: [100, 110, 120, 130, 140, 150] },
  tiles: [{ i: -1, j: -1, zmin: 100, zmax: 150 }],
  place: { floor: 10, downslope: 2 },
  cover: [0, 3],
  roads: [
    // two pieces cut from one OSM way share its id
    { id: 7, cls: "tertiary", w: 6, surface: "asphalt", pts: [0, 0, 10, 0], z: [100, 101] },
    { id: 7, cls: "tertiary", w: 6, surface: "asphalt", pts: [10, 0, 20, 5], z: [101, 102] },
    {
      id: 8,
      cls: "path",
      name: "Via Roma",
      w: 1.5,
      surface: "dirt",
      pts: [0, 0, 0, 10],
      z: [100, 103],
    },
  ],
  buildings: [
    {
      id: -1,
      kind: "house",
      h: 6,
      z0: 100,
      style: "plaster",
      tint: 0,
      outer: [1, 1, 5, 1, 5, 5, 1, 5],
    },
  ],
  water: [
    {
      id: 3,
      kind: "stream",
      w: 2,
      bed: 2,
      depth: 0.5,
      pts: [-10, -10, -10, 10],
      z: [99, 98],
      area: [1, 1.1],
      floor: [98.5, 97.5],
    },
  ],
  rail: [{ id: 9, pts: [-40, 0, 40, 0], z: [100, 100] }],
  railway: {
    lines: [{ pieces: [{ rail: 0, rev: false }], maxspeed: [[0, 80, 60]], runOuts: [[], []] }],
    stations: [{ name: "Monzone", line: 0, s0: 10, s1: 30, side: 1 }],
    crossings: [{ road: 2, nodes: [0], x: 0, y: 0, line: 0, s: 40 }],
    platforms: [{ area: 1, axis: [-30, 0, -20, 0], top: [100.4, 100.4] }],
  },
  areas: [
    { kind: "forest", rings: [[-40, -15, -30, -15, -30, -5]] },
    { kind: "platform", rings: [[-30, 1, -20, 1, -20, 3, -30, 3]] },
  ],
  barriers: [{ kind: "wall", pts: [0, 5, 5, 5] }],
  pois: [{ id: 11, kind: "amenity=bar", name: "Bar", x: 2, y: 2 }],
  busStops: [
    { x: 5, y: -4 },
    { x: 15, y: 6 },
  ],
  districts: [{ name: "Monzone", x: 0, y: 0, r: 30 }],
  graph: {
    xy: [0, 0, 10, 0, 20, 5, 0, 10],
    edges: [0, 1, 0, 1, 2, 1, 0, 3, 2],
    traffic: [0, 1],
    walk: [0, 1, 2],
  },
  walls: {
    walk: [1, 1, 5, 1, 5, 1, 5, 5],
    shore: [-11, -10, -11, 10],
    drive: [1, 1, 5, 1],
    levels: { walk: [NaN, NaN], drive: [NaN] },
    reach: 3,
    lattice: {
      walk: [1, 1],
      land: [-11, -10],
      drive: [1, 1],
      traffic: [-11, -10],
      trees: [10, 10],
    },
    counts: { walk: 2, drive: 1 },
  },
  coarse: {
    cell: 64,
    cols: 2,
    rows: 2,
    x0: -64,
    y0: -64,
    heights: Int16Array.from([100, 110, 120, 130]),
    cover: Uint8Array.from([0, 1, 2, 3]),
  },
  trees: [10, 10, 1, 12, 10, 0.8],
  treeIds: [3, 7],
  spawns: {
    player: { x: 1, y: 2, angle: 0 },
    parked: [{ x: 3, y: 4, angle: 1, level: 0b1001 }],
    carabinieri: [{ spot: 0, rest: [100.5, 0, 0.01] }],
  },
  lanes: packLanes(LANES),
  farms: [{ building: 0, rural: true, pen: false }],
  lamps: [{ x: 1, y: 2, z: 104.5, nx: 0, ny: 1, kind: "wall" }],
}

/** The map with item `k` of `list` replaced by `item`. */
const swap = <T>(list: ReadonlyArray<T>, k: number, item: T): ReadonlyArray<T> =>
  list.map((x, i) => (i === k ? item : x))

test("identical maps, and maps that differ only in the order of lists other than the walls and the trees, have no differences", () => {
  assert.deepEqual(diffMaps(MAP, MAP), [])
  assert.equal(formatDiff(diffMaps(MAP, MAP)), "no differences")
  const road = MAP.roads[2]!
  const reordered: MonzoneMap = {
    ...MAP,
    roads: [...MAP.roads].reverse(),
    // the same fields built in another order
    pois: [{ y: 2, x: 2, name: "Bar", kind: "amenity=bar", id: 11 }],
    busStops: [...MAP.busStops].reverse(),
    // nodes 0 and 3 swapped, the edges reversed in order and pointing at the reversed roads
    graph: {
      xy: [0, 10, 10, 0, 20, 5, 0, 0],
      edges: [3, 0, 0, 1, 2, 1, 3, 1, 2],
      traffic: [2, 1],
      walk: [2, 1, 0],
    },
    railway: { ...MAP.railway, crossings: [{ ...MAP.railway.crossings[0]!, road: 0, nodes: [3] }] },
  }
  assert.equal(reordered.roads[0], road)
  assert.deepEqual(diffMaps(MAP, reordered), [])
})

const CASES: ReadonlyArray<readonly [string, Partial<MonzoneMap>, RegExp]> = [
  ["top level", { bounds: { ...MAP.bounds, maxX: 60 } }, /^bounds: maxX 50 -> 60$/],
  [
    "outline",
    { outline: [[-50, -20, 60, -20, 60, 20, -50, 20]] },
    /^rings: 1 added, 1 removed, in x -50\.\.60, y -20\.\.20$/,
  ],
  [
    "heightmap",
    { heightmap: { ...MAP.heightmap, data: [100, 110, 120, 130, 145, 150] } },
    /^nodes: 1 of 6 shared nodes differ, max 0\.5 m, RMS 0\.5 m over them, in x -48\.\.-48, y -20\.\.-20$/,
  ],
  [
    "heightmap",
    { heightmap: { ...MAP.heightmap, cell: 2 } },
    /^nodes: the grids do not line up, so no node is compared$/,
  ],
  [
    "walls",
    { walls: { ...MAP.walls, walk: [1, 1, 5, 1] } },
    /^walk: 1 removed, in x 5\.\.5, y 1\.\.5$/,
  ],
  [
    "walls",
    { walls: { ...MAP.walls, drive: [1, 1, 5, 1, 0, 0, 2, 2] } },
    /^drive: 1 added, in x 0\.\.2, y 0\.\.2$/,
  ],
  ["walls", { walls: { ...MAP.walls, shore: [] } }, /^shore: 1 removed/],
  // A wall that only took a level (a bridge's parapet) is another wall.
  [
    "walls",
    { walls: { ...MAP.walls, levels: { ...MAP.walls.levels, drive: [148.5] } } },
    /^drive: 1 added, 1 removed, in x 1\.\.5, y 1\.\.1$/,
  ],
  ["trees", { trees: [12, 10, 0.8], treeIds: [7] }, /^1 removed, in x 10\.\.10, y 10\.\.10$/],
  ["trees", { trees: [10, 10, 1.1, 12, 10, 0.8] }, /^1 added, 1 removed, in x 10\.\.10/],
  [
    "roads",
    { roads: swap(MAP.roads, 1, { ...MAP.roads[1]!, cls: "secondary" }) },
    /^ {2}changed road 7: cls "tertiary" -> "secondary"$/,
  ],
  [
    "roads",
    { roads: swap(MAP.roads, 2, { ...MAP.roads[2]!, z: [100, 103.5] }) },
    /^ {2}changed road 8 "Via Roma": z max diff 0\.5 \(1 of 2 values\)$/,
  ],
  [
    "roads",
    {
      roads: swap(MAP.roads, 0, { ...MAP.roads[0]!, pts: [0, 0, 5, 1, 10, 0], z: [100, 100, 101] }),
    },
    /^ {2}changed road 7: pts 4 -> 6 values, z 2 -> 3 values$/,
  ],
  [
    "buildings",
    { buildings: [{ ...MAP.buildings[0]!, outer: [1, 1, 6.5, 1, 5, 5, 1, 5] }] },
    /^ {2}changed building -1: outer max diff 1\.5 \(1 of 8 values\)$/,
  ],
  [
    "buildings",
    { buildings: [{ ...MAP.buildings[0]!, h: 7, holes: [[2, 2, 2, 3, 3, 3]] }] },
    /^ {2}changed building -1: h 6 -> 7, holes changed$/,
  ],
  [
    "buildings",
    {
      buildings: [
        ...MAP.buildings,
        { ...MAP.buildings[0]!, id: 5, outer: [20, 20, 25, 20, 25, 25] },
      ],
    },
    /^ {2}added building 5$/,
  ],
  ["water", { water: [{ ...MAP.water[0]!, w: 3 }] }, /^ {2}changed water 3: w 2 -> 3$/],
  [
    "rail",
    { rail: [{ ...MAP.rail[0]!, kind: "siding" }] },
    /^ {2}changed rail 9: kind \(none\) -> "siding"$/,
  ],
  [
    "railway",
    { railway: { ...MAP.railway, stations: [{ ...MAP.railway.stations[0]!, s1: 35 }] } },
    /^stations: 1 added, 1 removed$/,
  ],
  [
    "railway",
    { railway: { ...MAP.railway, crossings: [{ ...MAP.railway.crossings[0]!, nodes: [1] }] } },
    /^crossings: 1 added, 1 removed, in x 0\.\.0, y 0\.\.0$/,
  ],
  [
    "areas",
    { areas: [...MAP.areas, { kind: "water", rings: [[0, 0, 1, 0, 1, 1]] }] },
    /^1 added, in x 0\.\.1, y 0\.\.1 \(water \+1\)$/,
  ],
  [
    "barriers",
    { barriers: [{ kind: "guard_rail", pts: [0, 5, 5, 5] }] },
    /^1 added, 1 removed, in x 0\.\.5, y 5\.\.5 \(guard_rail \+1, wall -1\)$/,
  ],
  [
    "pois",
    { pois: [{ ...MAP.pois[0]!, name: "Caffè" }] },
    /^ {2}changed poi 11 "Bar": name "Bar" -> "Caffè"$/,
  ],
  [
    // a build from before the bus (format 13, read by the upgrader) holds no stops
    "bus stops",
    { busStops: [] },
    /^2 removed, in x 5\.\.15, y -4\.\.6$/,
  ],
  [
    "lifts",
    { lifts: [{ id: 7, kind: "chair_lift", pts: [0, 0, 100, 0], stations: [true, true] }] },
    /^ {2}added lift 7$/,
  ],
  [
    "districts",
    { districts: [{ ...MAP.districts[0]!, r: 40 }] },
    /^ {2}changed district "Monzone": r 30 -> 40$/,
  ],
  [
    "spawns",
    { spawns: { ...MAP.spawns, player: { x: 1, y: 2, angle: 0.5 } } },
    /^player: angle 0 -> 0\.5$/,
  ],
  [
    "spawns",
    {
      spawns: { ...MAP.spawns, parked: [...MAP.spawns.parked, { x: 9, y: 9, angle: 0, level: 0 }] },
    },
    /^parked: 1 added, in x 9\.\.9, y 9\.\.9$/,
  ],
  [
    "spawns",
    {
      spawns: {
        ...MAP.spawns,
        parked: [{ ...MAP.spawns.parked[0]!, level: 0b0001 }],
      },
    },
    /^parked: 1 added, 1 removed, in x 3\.\.3, y 4\.\.4$/,
  ],
  [
    "spawns",
    {
      spawns: { ...MAP.spawns, carabinieri: [{ spot: 0, rest: [100.6, 0, 0.01] }] },
    },
    /^carabinieri: 1 added, 1 removed, in x 3\.\.3, y 4\.\.4$/,
  ],
  ["spawns", { spawns: { ...MAP.spawns, police: { x: 5, y: 6 } } }, /^police: added at 5, 6$/],

  ["top level", { place: { floor: 11, downslope: 2 } }, /^place: floor 10 -> 11$/],
  ["top level", { name: "cesena" }, /^name: monzone -> cesena$/],
  ["tiles", { tiles: [{ i: -1, j: -1, zmin: 100, zmax: 151 }] }, /^1 added, 1 removed$/],
  [
    "cover",
    { cover: [0, 4] },
    /^cells: 1 of 2 shared cells differ, in x -46\.\.-46, y -22\.\.-22$/,
  ],
  [
    "lanes",
    { lanes: packLanes({ ...LANES, ape: [1, 1, 0.25, 0.5] }) },
    /^ape: 1 added, 1 removed$/,
  ],
  [
    // a build from before the bus's class (format 13, read by the upgrader) holds none of its lanes
    "lanes",
    {
      lanes: packLanes({
        panda: LANES.panda,
        ape: LANES.ape,
        truck: LANES.truck,
        giulia: LANES.giulia,
        van: LANES.van,
        tractor: LANES.tractor,
      } as typeof LANES),
    },
    /^bus: 2 removed$/,
  ],
  ["farms", { farms: [{ building: 0, rural: false, pen: false }] }, /^1 added, 1 removed/],
  ["walls", { walls: { ...MAP.walls, reach: 4 } }, /^reach: 3 -> 4$/],
  ["walls", { walls: { ...MAP.walls, counts: { walk: 2, drive: 2 } } }, /^counts: drive 1 -> 2$/],
  [
    "coarse",
    { coarse: { ...MAP.coarse, heights: Int16Array.from([100, 111, 120, 130]) } },
    /^heights: 1 of 4 nodes differ$/,
  ],
  [
    "coarse",
    { coarse: { ...MAP.coarse, cover: Uint8Array.from([0, 1, 2, 4]) } },
    /^cover: 1 of 4 nodes differ$/,
  ],
  ["coarse", { coarse: { ...MAP.coarse, cell: 32 } }, /^grid: cell 64 -> 32$/],
  ["lamps", { lamps: [] }, /^1 removed/],
  ["water", { water: [{ ...MAP.water[0]!, floor: [98.5, 97] }] }, /floor/],
  ["graph", { graph: { ...MAP.graph, walk: [0, 1] } }, /^walk: 1 removed, in x 0\.\.0, y 0\.\.10$/],
  [
    "graph",
    { graph: { ...MAP.graph, walk: [0, 1, 2, 2] } },
    /^walk: 1 added, in x 0\.\.0, y 0\.\.10$/,
  ],
]

test("each category's change is reported in its block alone", () => {
  for (const [category, change, line] of CASES) {
    const blocks = diffMaps(MAP, { ...MAP, ...change })
    assert.deepEqual(
      blocks.map((b) => b.category),
      [category],
      `${category}: ${JSON.stringify(change)}`,
    )
    assert.ok(
      blocks[0]!.lines.some((l) => line.test(l)),
      `${category}: ${blocks[0]!.lines.join(" | ")}`,
    )
  }
})

test("the Carabinieri station the build chose is reported under spawns: added, moved or removed", () => {
  const at = (x: number, y: number): MonzoneMap => ({
    ...MAP,
    spawns: { ...MAP.spawns, police: { x, y } },
  })
  assert.deepEqual(diffMaps(at(5, 6), at(5, 7.5)), [
    { category: "spawns", lines: ["police: y 6 -> 7.5"] },
  ])
  assert.deepEqual(diffMaps(at(5, 6), MAP), [{ category: "spawns", lines: ["police: removed"] }])
})

// The physics resolves contacts in wall order (another order lets a car into a building at a corner), and a tree's place
// in the list is its id: a multiset comparison would hide both.
test("walls of a kind and trees in another order are a difference, beside their adds and removals", () => {
  // Two swapped: one of them moved.
  assert.deepEqual(
    diffMaps(MAP, { ...MAP, walls: { ...MAP.walls, walk: [5, 1, 5, 5, 1, 1, 5, 1] } }),
    [{ category: "walls", lines: ["walk order: 1 of 2 shared segments moved, in x 1..5, y 1..1"] }],
  )
  assert.deepEqual(diffMaps(MAP, { ...MAP, trees: [12, 10, 0.8, 10, 10, 1], treeIds: [7, 3] }), [
    { category: "trees", lines: ["order: 1 of 2 shared trees moved, in x 10..10, y 10..10"] },
  ])
  // A tree added in front and one removed leave the others in their order: no reorder.
  assert.deepEqual(diffMaps(MAP, { ...MAP, trees: [5, 5, 1, 10, 10, 1], treeIds: [9, 3] }), [
    { category: "trees", lines: ["1 added, 1 removed, in x 5..12, y 5..10"] },
  ])
  // Added, and the shared ones swapped: both said.
  assert.deepEqual(
    diffMaps(MAP, {
      ...MAP,
      walls: { ...MAP.walls, walk: [0, 0, 1, 0, 5, 1, 5, 5, 1, 1, 5, 1] },
    })[0]!.lines,
    [
      "walk: 1 added, in x 0..1, y 0..0",
      "walk order: 1 of 2 shared segments moved, in x 1..5, y 1..1",
    ],
  )
})

// A tree's id seeds its look (kind, size, tint, turn): the same tree with another id looks different.
test("a tree on a spot both maps plant that carries another id there is a difference", () => {
  assert.deepEqual(diffMaps(MAP, { ...MAP, treeIds: [3, 8] }), [
    {
      category: "trees",
      lines: ["ids: 1 of 2 trees on a spot both maps plant renumbered, in x 12..12, y 10..10"],
    },
  ])
  // Renumbered with their spots, beside an added tree: the shared trees keep their ids.
  assert.deepEqual(
    diffMaps(MAP, { ...MAP, trees: [10, 10, 1, 12, 10, 0.8, 0, 0, 1], treeIds: [3, 7, 1] })[0]!
      .lines,
    ["1 added, in x 0..0, y 0..0"],
  )
})

// A building's id carries its survey sheet and source (survey-ids.ts): numbering them anew renumbers every CTR building
// and moves none, which matched by id alone would read as each one removed and added, and each farm on one changed.
test("buildings equal in every field but their id are one ids line, a farm on one is no difference, and --except buildings accepts it", () => {
  const renumbered: MonzoneMap = { ...MAP, buildings: [{ ...MAP.buildings[0]!, id: -2 }] }
  const blocks = diffMaps(MAP, renumbered)
  assert.deepEqual(blocks, [
    {
      category: "buildings",
      lines: [
        "ids: 1 of 1 buildings both maps hold renumbered, in x 1..5, y 1..5",
        "  renumbered building -1 -> -2",
      ],
    },
  ])
  // the farm's own change still is one
  assert.deepEqual(
    diffMaps(MAP, { ...renumbered, farms: [{ building: 0, rural: false, pen: false }] }).map(
      (b) => b.category,
    ),
    ["buildings", "farms"],
  )
  const { except } = parseArgs(["a.bin", "b.bin", "--except", "buildings"])
  assert.equal(exitCodeOf(blocks, new Set()), 1)
  assert.equal(exitCodeOf(blocks, except), 0)
  assert.match(
    formatDiff(blocks, except),
    /\n1 category differs: buildings; accepted \(--except\): buildings$/,
  )
})

test("a renumbered building that also changed is listed as before, removed and added, and counts as no building both maps hold", () => {
  const near = { ...MAP.buildings[0]!, id: -3, outer: [10, 10, 15, 10, 15, 15] },
    far = { ...MAP.buildings[0]!, id: -4, outer: [20, 20, 25, 20, 25, 25] }
  assert.deepEqual(
    diffMaps(
      { ...MAP, farms: [] },
      { ...MAP, farms: [], buildings: [{ ...MAP.buildings[0]!, id: -2, h: 7 }] },
    ),
    [
      {
        category: "buildings",
        lines: [
          "1 added, 1 removed, in x 1..5, y 1..5",
          "  removed building -1",
          "  added building -2",
        ],
      },
    ],
  )
  // Beside one renumbered, one the same in both and one changed under its id.
  assert.deepEqual(
    diffMaps(
      { ...MAP, buildings: [MAP.buildings[0]!, near, far] },
      { ...MAP, buildings: [{ ...MAP.buildings[0]!, id: -2 }, near, { ...far, h: 7 }] },
    ),
    [
      {
        category: "buildings",
        lines: [
          "1 changed, in x 20..25, y 20..25",
          "  changed building -4: h 6 -> 7",
          "ids: 1 of 2 buildings both maps hold renumbered, in x 1..5, y 1..5",
          "  renumbered building -1 -> -2",
        ],
      },
    ],
  )
})

// The map holds buildings sharing an id (the pieces a road cut one into), and an identical copy must pair once.
test("buildings equal but for their id pair one to one, in order of occurrence, so a farm finds its own copy", () => {
  const piece = MAP.buildings[0]!,
    other = { ...piece, outer: [10, 10, 15, 10, 15, 15] }
  assert.deepEqual(
    diffMaps(
      { ...MAP, buildings: [piece, piece, { ...other, id: -1 }] },
      {
        ...MAP,
        buildings: [piece, { ...piece, id: -2 }, { ...other, id: -2 }, { ...other, id: -2 }],
      },
    ),
    [
      {
        category: "buildings",
        lines: [
          "1 added, in x 10..15, y 10..15",
          "  added building -2",
          "ids: 2 of 3 buildings both maps hold renumbered, in x 1..15, y 1..15",
          "  renumbered building -1 -> -2",
          "  renumbered building -1 -> -2",
        ],
      },
    ],
  )
  // Five copies renumbered: the farm on the fourth stays on the fourth.
  const copies = (ids: ReadonlyArray<number>) => ({
    ...MAP,
    buildings: ids.map((id) => ({ ...piece, id })),
    farms: [{ building: 3, rural: true, pen: false }],
  })
  assert.deepEqual(diffMaps(copies([-1, -2, -3, -4, -5]), copies([-11, -12, -13, -14, -15])), [
    {
      category: "buildings",
      lines: [
        "ids: 5 of 5 buildings both maps hold renumbered, in x 1..5, y 1..5",
        "  renumbered building -1 -> -11",
        "  renumbered building -2 -> -12",
        "  renumbered building -3 -> -13",
        "  ... and 2 more",
      ],
    },
  ])
})

test("an order change counts the fewest items that must move, the one moved from the front to the back alone", () => {
  const row = [0, 1, 2, 3, 4].flatMap((x) => [x, 0, 1]),
    ids = [0, 1, 2, 3, 4]
  assert.deepEqual(
    diffMaps(
      { ...MAP, trees: row, treeIds: ids },
      { ...MAP, trees: [...row.slice(3), ...row.slice(0, 3)], treeIds: [...ids.slice(1), 0] },
    ),
    [{ category: "trees", lines: ["order: 1 of 5 shared trees moved, in x 0..0, y 0..0"] }],
  )
})

// The real maps hold identical wall segments (Lunigiana 4 walk and 4 drive, Cesena 51 of each): which copy went is
// unknown, so a wrong guess must not shift every segment between the copies out of place.
test("a segment with a copy removed is left out of the order, so the others between its copies keep theirs", () => {
  const twin = [9, 9, 9, 8],
    run = [1, 2, 3, 4, 5].flatMap((x) => [x, 0, x, 1])
  assert.deepEqual(
    diffMaps(
      { ...MAP, walls: { ...MAP.walls, walk: [0, 0, 0, 1, ...twin, ...run, ...twin] } },
      { ...MAP, walls: { ...MAP.walls, walk: [0, 0, 0, 2, ...twin, ...run] } },
    ),
    [{ category: "walls", lines: ["walk: 1 added, 2 removed, in x 0..9, y 0..9"] }],
  )
})

test("--except: the accepted categories' differences are still printed, and named, but leave the exit code 0; any other category's makes it 1", () => {
  const trees = diffMaps(MAP, { ...MAP, trees: [12, 10, 0.8], treeIds: [7] }),
    { except } = parseArgs(["a.bin", "b.bin", "--except", "trees"])
  assert.equal(exitCodeOf([], new Set()), 0)
  assert.equal(exitCodeOf(trees, new Set()), 1)
  assert.equal(exitCodeOf(trees, except), 0)
  assert.equal(
    formatDiff(trees, except),
    [
      "trees:",
      "  1 removed, in x 10..10, y 10..10",
      "1 category differs: trees; accepted (--except): trees",
    ].join("\n"),
  )
  const more = diffMaps(MAP, { ...MAP, trees: [12, 10, 0.8], treeIds: [7], lamps: [] })
  assert.equal(exitCodeOf(more, except), 1)
  assert.match(
    formatDiff(more, except),
    /2 categories differ: trees, lamps; accepted \(--except\): trees$/,
  )
})

test("a map built before the play area's outline (issue #7) differs from one with it in the outline alone", () => {
  // the outline key left out, as in a file written before it
  const before = Object.fromEntries(
    Object.entries(MAP).filter(([key]) => key !== "outline"),
  ) as MonzoneMap
  assert.deepEqual(diffMaps(before, MAP), [
    { category: "outline", lines: ["rings: 1 added, in x -50..50, y -20..20"] },
  ])
})

test("a key diffMaps does not compare, at the top level or inside a part it reads key by key, is reported, never no differences", () => {
  // keys a later map might add: the cast lets the map carry them
  const added = {
    ...MAP,
    lights: [1, 2],
    heightmap: { ...MAP.heightmap, scale: 10 },
    graph: { ...MAP.graph, signals: [0] },
    walls: { ...MAP.walls, fence: [0, 0, 1, 1] },
  } as MonzoneMap
  assert.deepEqual(diffMaps(MAP, added), [
    {
      category: "unhandled keys",
      lines: [
        "lights: differs",
        "heightmap.scale: differs",
        "graph.signals: differs",
        "walls.fence: differs",
      ],
    },
  ])
  const same = diffMaps(added, added)
  assert.deepEqual(
    same.map((b) => b.category),
    ["unhandled keys"],
  )
  assert.equal(same[0]!.lines[0], "lights: the same in both")
  assert.notEqual(formatDiff(same), "no differences")
})

test("a removed road piece leaves the piece sharing its id matched; the graph loses its edge", () => {
  const removed: MonzoneMap = {
    ...MAP,
    roads: MAP.roads.slice(1),
    // edge 0 (road 0) gone, the road indices after it one lower
    graph: { ...MAP.graph, edges: [1, 2, 0, 0, 3, 1], traffic: [0], walk: [0, 1] },
    railway: { ...MAP.railway, crossings: [{ ...MAP.railway.crossings[0]!, road: 1 }] },
    // the lanes of the traffic edge left
    lanes: packLanes({
      panda: LANES.panda.slice(2),
      ape: LANES.ape.slice(2),
      truck: LANES.truck.slice(2),
      giulia: LANES.giulia.slice(2),
      van: LANES.van.slice(2),
      tractor: LANES.tractor.slice(2),
      bus: LANES.bus.slice(2),
    }),
  }
  assert.deepEqual(diffMaps(MAP, removed), [
    { category: "roads", lines: ["1 removed, in x 0..10, y 0..0", "  removed road 7"] },
    {
      category: "graph",
      lines: [
        "edges: 1 removed, in x 0..10, y 0..0",
        "traffic: 1 removed, in x 0..10, y 0..0",
        "walk: 1 removed, in x 0..10, y 0..0",
      ],
    },
    {
      category: "lanes",
      lines: [
        "ape: 1 removed",
        "bus: 1 removed",
        "giulia: 1 removed",
        "panda: 1 removed",
        "tractor: 1 removed",
        "truck: 1 removed",
        "van: 1 removed",
      ],
    },
  ])
  assert.throws(() => diffMaps(MAP, { ...MAP, roads: [] }), /an index points at road 0 of 0/)
})

test("a moved graph node changes its node and the edges, traffic and walk sets through it", () => {
  const [block] = diffMaps(MAP, {
    ...MAP,
    graph: { ...MAP.graph, xy: [0, 0, 10, 0, 20, 6, 0, 10] },
  })
  assert.deepEqual(block, {
    category: "graph",
    lines: [
      "nodes: 1 added, 1 removed, in x 20..20, y 5..6",
      "edges: 1 added, 1 removed, in x 10..20, y 0..6",
      "traffic: 1 added, 1 removed, in x 10..20, y 0..6",
      "walk: 1 added, 1 removed, in x 10..20, y 0..6",
    ],
  })
})

test("a road inserted in front changes only the roads: graph edges and crossings compare by road id, platforms by their area", () => {
  const added = { id: 1, cls: "track", w: 3, surface: "gravel", pts: [30, 0, 40, 0], z: [100, 100] }
  const area = { kind: "grass", rings: [[30, 10, 31, 10, 31, 11]] }
  const shifted: MonzoneMap = {
    ...MAP,
    roads: [added, ...MAP.roads],
    areas: [area, ...MAP.areas],
    graph: { ...MAP.graph, edges: MAP.graph.edges.map((v, k) => (k % 3 === 2 ? v + 1 : v)) },
    railway: {
      ...MAP.railway,
      crossings: [{ ...MAP.railway.crossings[0]!, road: 3 }],
      platforms: [{ ...MAP.railway.platforms[0]!, area: 2 }],
    },
  }
  assert.deepEqual(diffMaps(MAP, shifted), [
    { category: "roads", lines: ["1 added, in x 30..40, y 0..0", "  added road 1"] },
    { category: "areas", lines: ["1 added, in x 30..31, y 10..11 (grass +1)"] },
  ])
})

test("the heightmap's grid change is reported, and the nodes both grids share are compared", () => {
  // one column off the west edge, and the node at (-44, -20) raised 1 m
  const [block] = diffMaps(MAP, {
    ...MAP,
    heightmap: { ...MAP.heightmap, cols: 2, x0: -48, data: [110, 120, 140, 160] },
  })
  assert.deepEqual(block, {
    category: "heightmap",
    lines: [
      "grid: cols 3 -> 2, x0 -52 -> -48; extent x -52..-44, y -24..-20 -> x -48..-44, y -24..-20",
      "nodes: 1 of 4 shared nodes differ, max 1 m, RMS 1 m over them, in x -44..-44, y -20..-20",
    ],
  })
})

test("the heightmap's anchor is compared as the node its lookups count from, named or not", () => {
  // Grown a column west round the same anchor: only the grid moved.
  const grown = {
    ...MAP.heightmap,
    cols: 4,
    x0: -56,
    ax: -52,
    ay: -24,
    data: [0, 100, 110, 120, 0, 130, 140, 150],
  }
  assert.deepEqual(diffMaps(MAP, { ...MAP, heightmap: grown })[0]?.lines, [
    "grid: cols 3 -> 4, x0 -52 -> -56; extent x -52..-44, y -24..-20 -> x -56..-44, y -24..-20",
  ])
  const moved = { ...MAP.heightmap, ax: -48, ay: -24 }
  assert.deepEqual(diffMaps(MAP, { ...MAP, heightmap: moved })[0]?.lines, [
    "grid: ax -52 -> -48; extent x -52..-44, y -24..-20 -> x -52..-44, y -24..-20",
  ])
})

test("the report lists each block's lines, at most 10 per kind of change, then the categories that differ", () => {
  const pois = Array.from({ length: 12 }, (_, k) => ({
    id: 100 + k,
    kind: "shop=bakery",
    x: k,
    y: 0,
  }))
  const report = formatDiff(diffMaps(MAP, { ...MAP, pois: [...MAP.pois, ...pois], trees: [] }))
  assert.equal(
    report,
    [
      "trees:",
      "  2 removed, in x 10..12, y 10..10",
      "pois:",
      "  12 added, in x 0..11, y 0..0",
      ...pois.slice(0, 10).map((p) => `    added poi ${p.id}`),
      "    ... and 2 more",
      "2 categories differ: trees, pois",
    ].join("\n"),
  )
})

test("a stamp map-diff cannot read is named unreadable, and map-diff goes on to read the maps", () => {
  const dir = tempDir("map-diff-stamp-"),
    a = join(dir, "a.bin"),
    b = join(dir, "b.bin")
  mkdirSync(join(dir, "a"))
  writeFileSync(join(dir, "a", "stamp.json"), '{"head": "x"')
  mkdirSync(join(dir, "b"))
  writeFileSync(join(dir, "b", "stamp.json"), '{"head": "x", "dirty": false, "hash": "h"}')
  const run = spawnSync(process.execPath, [join(import.meta.dirname, "../map-diff.ts"), a, b], {
    encoding: "utf8",
  })
  const lines = run.stdout.split("\n")
  for (const [i, bin] of [a, b].entries())
    assert.ok(lines[i]?.startsWith(`${bin}: unreadable map stamp (`), run.stdout)
  // neither map's global file exists, so the read that follows the stamps fails on a's
  assert.equal(run.status, 2)
  assert.ok(run.stderr.startsWith(`map-diff: ${a}: `), run.stderr)
})
