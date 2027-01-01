import assert from "node:assert/strict"
import { test } from "node:test"

import { coverName } from "../cover.ts"
import { AREA_KINDS } from "../index.ts"
import { coverBlocks } from "../raster.ts"

// 10 × 10 cells of 4 m from (0, 0); row 0 = south.
const heightmap = {
  cell: 4,
  cols: 11,
  rows: 11,
  x0: 0,
  y0: 0,
  data: Array.from({ length: 121 }, () => 2000),
}
/** Every cell of `heightmap`. */
const WHOLE = { c0: 0, r0: 0, cols: 10, rows: 10 }
const at = (raster: Uint8Array, x: number, y: number) =>
  coverName(raster[Math.floor(y / 4) * 10 + Math.floor(x / 4)]!)
const bare = { roads: [], buildings: [] }

test("areas fill even-odd (holes stay meadow) and later kinds draw over forest", () => {
  const raster = coverBlocks({
    ...bare,
    heightmap,
    water: [],
    areas: [
      { kind: "parking", rings: [[20, 20, 28, 20, 28, 28, 20, 28]] },
      {
        kind: "forest",
        rings: [
          [0, 0, 40, 0, 40, 40, 0, 40],
          [4, 4, 4, 12, 12, 12, 12, 4],
        ],
      },
    ],
  })(WHOLE)
  assert.equal(at(raster, 2, 2), "forest")
  assert.equal(at(raster, 6, 6), "meadow")
  assert.equal(at(raster, 22, 22), "parking")
})

test("a piste clears the woods under it and leaves a road's paving, a house's and a field's theirs", () => {
  const raster = coverBlocks({
    ...bare,
    heightmap,
    water: [],
    areas: [
      { kind: "forest", rings: [[0, 0, 40, 0, 40, 40, 0, 40]] },
      { kind: "farmland", rings: [[0, 28, 40, 28, 40, 36, 0, 36]] },
      // drawn after both, as the build lists the pistes after OSM's areas
      { kind: "piste", rings: [[0, 8, 40, 8, 40, 32, 0, 32]] },
    ],
  })(WHOLE)
  assert.equal(at(raster, 20, 2), "forest")
  assert.equal(at(raster, 20, 20), "piste")
  assert.equal(at(raster, 20, 30), "farmland")
})

test("wide water gets a pebble bed, narrow streams none", () => {
  const raster = coverBlocks({
    ...bare,
    heightmap,
    areas: [],
    water: [
      {
        id: 1,
        kind: "river",
        w: 14,
        bed: 11,
        depth: 2.5,
        pts: [0, 30, 40, 30],
        z: [200, 200],
        area: [40, 40],
      },
      {
        id: 2,
        kind: "stream",
        w: 2,
        bed: 3,
        depth: 1,
        pts: [0, 6, 40, 6],
        z: [200, 200],
        area: [1, 1],
      },
    ],
  })(WHOLE)
  assert.equal(at(raster, 10, 30), "pebble")
  assert.equal(at(raster, 10, 37), "pebble") // cell centre 8 m out: past the water (7 m), inside the bed (12 m)
  assert.equal(at(raster, 10, 6), "meadow")
})

test("every area kind paints as its own cover", () => {
  for (const kind of AREA_KINDS)
    assert.equal(
      at(
        coverBlocks({
          ...bare,
          heightmap,
          water: [],
          areas: [{ kind, rings: [[0, 0, 8, 0, 8, 8, 0, 8]] }],
        })(WHOLE),
        2,
        2,
      ),
      kind,
    )
})

test("open ground between a house and a road is paved; a garden behind the house stays meadow", () => {
  // A road along y = 10 (4 m wide), a house from y = 15 to y = 25, nothing else.
  const house = {
    id: 1,
    type: "villetta" as const,
    h: 6,
    z0: 200,
    outer: [8, 15, 32, 15, 32, 25, 8, 25],
  }
  const road = {
    id: 1,
    cls: "residential",
    w: 4,
    surface: "asphalt",
    pts: [0, 10, 40, 10],
    z: [200, 200],
  }
  const raster = coverBlocks({
    heightmap,
    water: [],
    areas: [],
    roads: [road],
    buildings: [house],
  })(WHOLE)
  assert.equal(at(raster, 18, 13), "paved") // the 3 m between the road edge and the house
  assert.equal(at(raster, 18, 35), "meadow") // 10 m behind it
  assert.equal(at(raster, 38, 38), "meadow")
})

test("a field's rows stop at a headland of grass along a road, and run on under a bridge and over a tunnel", () => {
  const areas = [
    { kind: "farmland" as const, rings: [[0, 0, 40, 0, 40, 20, 0, 20]] },
    { kind: "vineyard" as const, rings: [[0, 20, 40, 20, 40, 32, 0, 32]] },
    { kind: "olive" as const, rings: [[0, 32, 40, 32, 40, 40, 0, 40]] },
  ]
  // A dirt track 4 m wide up the middle, x = 18 to 22: its headlands reach x = 15 and x = 25.
  const track = { id: 1, cls: "track", w: 4, surface: "dirt", pts: [20, 0, 20, 40], z: [200, 200] }
  const drawn = (road: typeof track & { bridge?: true; tunnel?: true }) =>
    coverBlocks({ ...bare, heightmap, water: [], areas, roads: [road] })(WHOLE)
  const raster = drawn(track)
  for (const x of [18, 22]) {
    assert.equal(at(raster, x, 10), "meadow")
    assert.equal(at(raster, x, 26), "meadow")
    assert.equal(at(raster, x, 36), "olive", "a grove's grass runs to the road")
  }
  for (const x of [10, 30]) {
    assert.equal(at(raster, x, 10), "farmland")
    assert.equal(at(raster, x, 26), "vineyard")
  }
  assert.equal(at(drawn({ ...track, bridge: true }), 18, 10), "farmland")
  assert.equal(at(drawn({ ...track, tunnel: true }), 18, 10), "farmland")
})

test("a block of the raster has the cells the whole raster has there", () => {
  const map = {
    heightmap,
    areas: [
      { kind: "forest" as const, rings: [[0, 0, 40, 0, 40, 6, 0, 6]] },
      { kind: "parking" as const, rings: [[13, 9, 31, 11, 27, 33, 9, 22]] },
    ],
    water: [
      {
        id: 1,
        kind: "river" as const,
        w: 8,
        bed: 6,
        depth: 1,
        pts: [3, 37, 37, 3],
        z: [200, 199],
        area: [1, 1],
      },
    ],
    roads: [
      { id: 1, cls: "residential", w: 4, surface: "asphalt", pts: [0, 21, 40, 19], z: [200, 200] },
    ],
    buildings: [
      {
        id: 1,
        type: "villetta" as const,
        h: 6,
        z0: 200,
        outer: [6, 25, 14, 25, 14, 31, 6, 31],
      },
    ],
  }
  const whole = coverBlocks(map)(WHOLE)
  for (const block of [
    { c0: 3, r0: 4, cols: 5, rows: 2 },
    { c0: 7, r0: 0, cols: 3, rows: 10 },
  ]) {
    const part = coverBlocks(map)(block)
    part.forEach((v, k) =>
      assert.equal(
        v,
        whole[(block.r0 + Math.floor(k / block.cols)) * 10 + block.c0 + (k % block.cols)],
      ),
    )
  }
  assert.deepEqual([...new Set(whole)].map(coverName).sort(), [
    "forest",
    "meadow",
    "parking",
    "paved",
    "pebble",
  ])
})

test("every block coverBlocks fills has the cells the whole raster has there, areas beside it skipped", () => {
  const map = {
    heightmap,
    // Areas each in a corner or a stripe of the cells, so most blocks meet some and miss others.
    areas: [
      { kind: "forest" as const, rings: [[0, 0, 40, 0, 40, 6, 0, 6]] },
      { kind: "parking" as const, rings: [[13, 9, 31, 11, 27, 33, 9, 22]] },
      { kind: "rock" as const, rings: [[0.5, 33, 4.1, 33, 4.1, 40, 0.5, 40]] },
      { kind: "farmland" as const, rings: [[35.9, 30, 40, 30, 40, 34.2, 35.9, 34.2]] },
    ],
    water: [],
    roads: [],
    buildings: [],
  }
  const cover = coverBlocks(map),
    whole = cover(WHOLE)
  for (let c0 = 0; c0 < 10; c0++)
    for (let r0 = 0; r0 < 10; r0++)
      for (const [cols, rows] of [
        [1, 1],
        [2, 3],
        [10 - c0, 1],
        [1, 10 - r0],
      ] as const) {
        if (c0 + cols > 10 || r0 + rows > 10) continue
        const part = cover({ c0, r0, cols, rows })
        part.forEach((v, k) =>
          assert.equal(v, whole[(r0 + Math.floor(k / cols)) * 10 + c0 + (k % cols)], `${c0} ${r0}`),
        )
      }
})

// Regression: the scanline measured a crossing from the heightmap's corner, so where a polygon's edge
// passes a cell's centre to within a few ulps the cell came out filled on one box and not on another:
// three cells inside lucido differed on the 3x test region, this edge's among them.
test("the cover is the same on two heightmaps round one anchor where an edge grazes a cell's centre", () => {
  // A grassland whose west edge crosses row y = −5274 at x = −390 less 4e-13 m, the centre of a cell.
  const areas = [
    {
      kind: "grassland" as const,
      rings: [[-398.5, -5272.3, -386.5, -5274.7, -370, -5276, -370, -5270, -398.5, -5270]],
    },
  ]
  /** The cells x −412…−364 by y −5280…−5268 on a heightmap from (x0, −5280) round the anchor (−2900, −5280). */
  const cells = (x0: number) => {
    const map = {
      ...bare,
      water: [],
      areas,
      heightmap: { cell: 4, cols: 4001, rows: 4, x0, y0: -5280, ax: -2900, ay: -5280 },
    }
    return coverBlocks(map)({ c0: (-412 - x0) / 4, r0: 0, cols: 12, rows: 3 })
  }
  assert.deepEqual(cells(-10700), cells(-2900))
})

test("a cover keeps its byte: the old covers in their order, then river and lake, then the conifer and mixed woods, then the olive groves, then the sea and the sand, then the piste", () => {
  assert.deepEqual(
    Array.from({ length: 31 }, (_, v) => coverName(v)),
    [
      "meadow",
      "forest",
      "grassland",
      "scrub",
      "sparse",
      "scree",
      "rock",
      "quarry",
      "residential",
      "farmland",
      "farmyard",
      "vineyard",
      "park",
      "school",
      "cemetery",
      "pitch",
      "parking",
      "industrial",
      "paved",
      "platform",
      "ruins",
      "pebble",
      "river",
      "lake",
      "conifer",
      "mixed",
      "olive",
      "sea",
      "sand",
      "piste",
      "meadow", // past the list
    ],
  )
})

test("a river's gravel bar draws over its water, and a wide line's pebble bed paints only outside the river and the lake", () => {
  // A river polygon (x 0…24) and a lake (x 24…40) on rows y 12…28, a bar inside the river, and a
  // 14 m river line along y = 20 whose bed reaches 12 m out: rows y 8…32.
  const raster = coverBlocks({
    ...bare,
    heightmap,
    areas: [
      { kind: "pebble", rings: [[8, 16, 16, 16, 16, 24, 8, 24]] },
      { kind: "lake", rings: [[24, 12, 40, 12, 40, 28, 24, 28]] },
      { kind: "river", rings: [[0, 12, 24, 12, 24, 28, 0, 28]] },
    ],
    water: [
      {
        id: 1,
        kind: "river",
        w: 14,
        bed: 11,
        depth: 2.5,
        pts: [0, 20, 40, 20],
        z: [200, 200],
        area: [40, 40],
      },
    ],
  })(WHOLE)
  /** The cover the cell centred at (x, y) should read. */
  const expected = (x: number, y: number) => {
    if (y < 8 || y > 32) return "meadow"
    if (y < 12 || y > 28) return "pebble" // the line's bed beside the water areas
    if (x > 24) return "lake"
    return x > 8 && x < 16 && y > 16 && y < 24 ? "pebble" : "river"
  }
  for (let y = 2; y < 40; y += 4)
    for (let x = 2; x < 40; x += 4) assert.equal(at(raster, x, y), expected(x, y), `${x} ${y}`)
})

test("a lake draws over the forest round it, whichever comes first in the map", () => {
  const raster = coverBlocks({
    ...bare,
    heightmap,
    water: [],
    areas: [
      { kind: "lake", rings: [[8, 8, 24, 8, 24, 24, 8, 24]] },
      { kind: "forest", rings: [[0, 0, 40, 0, 40, 40, 0, 40]] },
    ],
  })(WHOLE)
  assert.equal(at(raster, 10, 10), "lake")
  assert.equal(at(raster, 22, 22), "lake")
  assert.equal(at(raster, 26, 26), "forest")
  assert.equal(at(raster, 2, 2), "forest")
})

test("the UCS's conifer and mixed woods refine a forest under them, and every other area draws over each wood, whichever comes first in the map", () => {
  // Farmland and grassland listed before the woods, as OSM's areas come before the UCS's.
  const raster = coverBlocks({
    ...bare,
    heightmap,
    water: [],
    areas: [
      { kind: "farmland", rings: [[0, 32, 40, 32, 40, 40, 0, 40]] },
      { kind: "grassland", rings: [[32, 0, 40, 0, 40, 32, 32, 32]] },
      { kind: "forest", rings: [[0, 0, 24, 0, 24, 40, 0, 40]] },
      { kind: "conifer", rings: [[0, 0, 12, 0, 12, 40, 0, 40]] },
      { kind: "mixed", rings: [[12, 0, 40, 0, 40, 12, 12, 12]] },
    ],
  })(WHOLE)
  assert.equal(at(raster, 2, 20), "conifer") // over the forest
  assert.equal(at(raster, 14, 6), "mixed") // over the forest
  assert.equal(at(raster, 26, 6), "mixed") // where nothing else is
  assert.equal(at(raster, 18, 20), "forest")
  assert.equal(at(raster, 2, 34), "farmland") // over the conifer wood
  assert.equal(at(raster, 34, 6), "grassland") // over the mixed wood
  assert.equal(at(raster, 30, 20), "meadow")
})

test("an olive grove draws over a wood, grassland, farmland and residential land, as a vineyard does, and a farmyard, a park or a square over it, whichever comes first in the map", () => {
  // OSM's areas listed before the UCS's olive grove, which spans every cell.
  const raster = coverBlocks({
    ...bare,
    heightmap,
    water: [],
    areas: [
      { kind: "forest", rings: [[0, 0, 12, 0, 12, 40, 0, 40]] },
      { kind: "farmland", rings: [[12, 32, 40, 32, 40, 40, 12, 40]] },
      { kind: "residential", rings: [[32, 0, 40, 0, 40, 32, 32, 32]] },
      { kind: "grassland", rings: [[12, 0, 32, 0, 32, 8, 12, 8]] },
      { kind: "park", rings: [[12, 12, 20, 12, 20, 28, 12, 28]] },
      { kind: "paved", rings: [[24, 12, 32, 12, 32, 20, 24, 20]] },
      { kind: "farmyard", rings: [[24, 24, 28, 24, 28, 28, 24, 28]] },
      { kind: "olive", rings: [[0, 0, 40, 0, 40, 40, 0, 40]] },
    ],
  })(WHOLE)
  for (const [x, y] of [
    [6, 20], // over the forest
    [20, 36], // over the farmland
    [36, 20], // over the residential land
    [20, 4], // over the grassland
    [30, 30], // where nothing else is
  ])
    assert.equal(at(raster, x!, y!), "olive", `${x}, ${y}`)
  assert.equal(at(raster, 16, 20), "park")
  assert.equal(at(raster, 28, 16), "paved")
  assert.equal(at(raster, 26, 26), "farmyard")
})

test("a beach's sand draws over the open land, the rock and the built covers over the sand, a river, a lake and their gravel over it, the sea over them all, and a river line's pebble bed never over the sea, whichever comes first in the map", () => {
  // The sea (y 0…16) under a beach (y 8…32) it reaches into, a lake and a river polygon on the
  // beach, a gravel bar in the river, the beach over grassland, a groyne's rock (x 28…32) and a
  // promenade (y 28…32) on it, and an 8 m river line along x = 38 running out into the sea, its
  // bed 7 m either side.
  const raster = coverBlocks({
    ...bare,
    heightmap,
    areas: [
      { kind: "sea", rings: [[0, 0, 40, 0, 40, 16, 0, 16]] },
      { kind: "pebble", rings: [[16, 24, 24, 24, 24, 32, 16, 32]] },
      { kind: "lake", rings: [[0, 24, 8, 24, 8, 32, 0, 32]] },
      { kind: "river", rings: [[8, 24, 24, 24, 24, 32, 8, 32]] },
      { kind: "sand", rings: [[0, 8, 40, 8, 40, 32, 0, 32]] },
      { kind: "grassland", rings: [[0, 24, 40, 24, 40, 40, 0, 40]] },
      { kind: "rock", rings: [[28, 0, 32, 0, 32, 24, 28, 24]] },
      { kind: "paved", rings: [[24, 28, 40, 28, 40, 32, 24, 32]] },
    ],
    water: [
      {
        id: 1,
        kind: "river",
        w: 8,
        bed: 7,
        depth: 1.5,
        pts: [38, 40, 38, 0],
        z: [0, 0],
        area: [40, 40],
      },
    ],
  })(WHOLE)
  assert.equal(at(raster, 2, 2), "sea")
  assert.equal(at(raster, 2, 14), "sea") // over the beach reaching into it
  assert.equal(at(raster, 2, 18), "sand")
  assert.equal(at(raster, 2, 26), "lake")
  assert.equal(at(raster, 10, 26), "river")
  assert.equal(at(raster, 18, 26), "pebble") // the bar over the river
  assert.equal(at(raster, 26, 26), "sand") // over the grassland
  assert.equal(at(raster, 2, 36), "grassland")
  assert.equal(at(raster, 30, 18), "rock") // the groyne on the beach
  assert.equal(at(raster, 30, 10), "sea") // and out in the sea
  assert.equal(at(raster, 26, 30), "paved") // the promenade
  assert.equal(at(raster, 34, 2), "sea") // the river line's bed stops at the sea
  assert.equal(at(raster, 34, 18), "pebble") // and lies on the beach
})
