import assert from "node:assert/strict"
import { test } from "node:test"

import { decodeMap } from "../../sim/map/format/global-file.ts"
import { decodeTile } from "../../sim/map/format/tile-file.ts"
import { joinTiles, joinWindow } from "../map-file.ts"
import { stampMap } from "../stamp-map.ts"
import { type BuiltMap, cutMap } from "../tile-map.ts"
import { built, cover, data, SIZES, withVectors } from "./built-map.ts"

/** `built`'s trees as the files hold them, in id order. */
const TREES = [-5, -5, SIZES[0], 0, 0, SIZES[1], 7, -3, SIZES[2]]

/** The stamped global map and the files of `map` cut as the build cuts it: the global file under "", each tile under its key. */
const filesOf = (map: BuiltMap) => {
  const cut = cutMap(map, "test"),
    tiles = cut.tiles().files
  const stamped = stampMap(cut.global(), tiles.values())
  const files = new Map<string, Uint8Array>([["", stamped.file]])
  for (const [key, file] of tiles) files.set(key, stamped.tile(file))
  return { global: stamped.global, files }
}

test("cutMap cuts the dense layers into tiles that joinTiles puts back as they were, walls and trees in order, trees merged by id", () => {
  const { global, files } = filesOf(built(data))
  assert.deepEqual(
    global.tiles.map(({ i, j }) => `${i}_${j}`),
    ["-1_-1", "0_-1", "-1_0", "0_0"],
  )
  const tiles = global.tiles.map(({ i, j }) => decodeTile(files.get(`${i}_${j}`)!))
  const whole = joinTiles(decodeMap(files.get("")!), tiles)
  assert.deepEqual(Array.from(whole.heightmap.data), data)
  for (const kind of ["walk", "shore", "drive"] as const)
    assert.deepEqual(Array.from(whole.walls[kind]), built(data).walls[kind])
  for (const kind of ["walk", "drive"] as const)
    assert.deepEqual(Array.from(whole.walls.levels[kind]), built(data).walls.levels[kind])
  assert.deepEqual(Array.from(whole.trees), TREES)
  assert.deepEqual(Array.from(whole.treeIds), [12, 40_000, 2 ** 28 + 5])
  assert.deepEqual(
    tiles.map((t) => Array.from(t.ids)),
    [[12], [2 ** 28 + 5], [], [40_000]],
  )
  assert.deepEqual(global.walls.lattice.trees, [-11, -11]) // the region's, not the lowest tree's
  assert.deepEqual(Array.from(whole.cover), cover)
  assert.equal(global.walls.reach, 13) // the 24 m shore wall on the edge reaches 12 m past its midpoint, plus the margin
})

test("cutMap gives the forest types' cells to the tiles that hold any alone, and joinTiles puts them back", () => {
  // The 6 × 6 cells' types: one in the north-east tile, one in the south-east.
  const types = Array.from({ length: 36 }, (_, k) => (k === 35 ? 27 : k === 5 ? 1 : 0))
  const { global, files } = filesOf({
    ...built(data),
    forest: (b) =>
      Array.from(
        { length: b.cols * b.rows },
        (_, k) => types[(b.r0 + Math.floor(k / b.cols)) * 6 + b.c0 + (k % b.cols)]!,
      ),
  })
  const tiles = global.tiles.map(({ i, j }) => decodeTile(files.get(`${i}_${j}`)!))
  assert.deepEqual(
    tiles.map((t) => t.forest.length),
    [0, 250_000, 0, 250_000],
  )
  assert.deepEqual(Array.from(joinTiles(decodeMap(files.get("")!), tiles).forest), types)
})

test("cutMap writes the listed tiles alone: a wall or tree in an unlisted one goes to the listed tile round it nearest it", () => {
  const whole = built(data)
  // (0, 0) unlisted, as an L leaves its notch; a wall and a tree in it
  const l: BuiltMap = {
    ...whole,
    tiles: whole.tiles.slice(0, 3),
    walls: {
      ...whole.walls,
      walk: [...Array.from(whole.walls.walk), 2, 2, 4, 2],
      levels: { ...whole.walls.levels, walk: [...Array.from(whole.walls.levels.walk), NaN] },
    },
  }
  const { global, files } = filesOf(l)
  assert.deepEqual([...files.keys()], ["", "-1_-1", "0_-1", "-1_0"])
  assert.deepEqual(
    global.tiles.map(({ i, j }) => `${i}_${j}`),
    ["-1_-1", "0_-1", "-1_0"],
  )
  const tiles = global.tiles.map(({ i, j }) => decodeTile(files.get(`${i}_${j}`)!))
  // The new wall, midpoint (3, 2), lies 2 m from 0_-1, 3 m from -1_0; 0_0's tree, at (0, 0), on all three, goes to the
  // first in key order, -1_-1.
  assert.deepEqual(
    tiles.map((t) => Array.from(t.wallIds.walk)),
    [[1], [2], [0]],
  )
  assert.deepEqual(
    tiles.map((t) => Array.from(t.ids)),
    [[12, 40_000], [2 ** 28 + 5], []],
  )
  const joined = joinTiles(decodeMap(files.get("")!), tiles)
  assert.deepEqual(Array.from(joined.walls.walk), l.walls.walk)
  assert.deepEqual(Array.from(joined.trees), TREES)
})

test("cutMap puts each baked farm in the tile that holds its building's centre and each lamp in the one that holds it, with its index; one in an unlisted tile goes to the listed tile round it nearest it", () => {
  const whole = withVectors(built(data)),
    l: BuiltMap = { ...whole, tiles: whole.tiles.slice(0, 3) }
  // building 0's centre (−293, −297) is in −1_−1; building 1's (103, 103) in 0_0, which is unlisted: 103 m from 0_−1 and from −1_0, the first in key order
  const farms = [
    { building: 0, rural: true, pen: false },
    { building: 1, rural: false, pen: true },
  ]
  const lamps = [
    { x: 1, y: -2.5, nx: 0, ny: 1, kind: "wall" as const, z: 304.5 },
    { x: -8, y: 9, nx: 1, ny: 0, kind: "pole" as const, z: 301 },
    { x: -6, y: -7, nx: 0, ny: -1, kind: "wall" as const, z: 302 },
    { x: 7, y: 8, nx: 0, ny: -1, kind: "wall" as const, z: 303 },
  ]
  const cut = cutMap(l, "test"),
    placed = new Map(
      [...cut.tiles({ farms, lamps }).files].map(([key, file]) => [key, decodeTile(file)]),
    )
  assert.deepEqual(
    [...placed].map(([key, t]) => [key, t.farms.map((f) => f.building), Array.from(t.lamps.ids)]),
    [
      ["-1_-1", [0], [2]],
      ["0_-1", [1], [0]],
      ["-1_0", [], [1, 3]],
    ],
  )
  // (the lamp in the notch, (7, 8), is 7 m from −1_0 and 8 m from 0_−1: −1_0's)
  const { files } = cut.tiles({ farms, lamps }),
    stamped = stampMap(cut.global(), files.values())
  const joined = joinTiles(
    stamped.global,
    [...files.values()].map((file) => decodeTile(stamped.tile(file))),
  )
  assert.deepEqual([joined.farms, joined.lamps], [farms, lamps])
})

test("a tile's trees are those of every part that fall in it, merged by id", () => {
  const whole = built(data)
  // Both parts have trees in -1_-1 (the south-west tile) and 0_0; ids ascend in each part, not across.
  // Each size goes through as it is.
  const parts = [
    { trees: [-5, -5, 12, -3, -3, 8, 4, 4, 9], ids: [12, 90, 40_000] },
    { trees: [-6, -6, 10, 2, 2, 11], ids: [30, 95] },
  ]
  const { global, files } = filesOf({ ...whole, trees: parts })
  const tiles = global.tiles.map(({ i, j }) => decodeTile(files.get(`${i}_${j}`)!))
  assert.deepEqual(
    tiles.map((t) => Array.from(t.ids)),
    [[12, 30, 90], [], [], [95, 40_000]],
  )
  assert.deepEqual(
    Array.from(joinTiles(decodeMap(files.get("")!), tiles).trees),
    [-5, -5, 12, -6, -6, 10, -3, -3, 8, 2, 2, 11, 4, 4, 9],
  )
})

test("an unlisted tile's coarse nodes and cells read the nearest listed node and cell, as the game's lookups there do", () => {
  const whole = built(data)
  const { global } = filesOf({ ...whole, tiles: whole.tiles.slice(0, 3) })
  // The coarse nodes at x, y = -64, 0, 64: the grid's nodes (clamped) at columns and rows 0, 3, 6,
  // and its cells at 0, 3, 5. Those in 0_0 (x, y ≥ 0) read the listed tiles round it nearest them,
  // the first in key order (-1_-1, 0_-1, -1_0) on a tie: the node (6, 6) is 0_-1's (6, 3), and the
  // cells (3, 3), (5, 3) and (5, 5) are 0_-1's (3, 2), (5, 2) and (5, 2), (3, 5) -1_0's (2, 5).
  // The nodes on 0_0's south and west sides are its neighbours' too.
  const node = (gi: number, gj: number) => data[gj * 7 + gi]!
  // south to north, rows of west to east
  assert.deepEqual(Array.from(global.coarse.heights), [
    node(0, 0),
    node(3, 0),
    node(6, 0),
    node(0, 3),
    node(3, 3),
    node(6, 3),
    node(0, 6),
    node(3, 6),
    node(6, 3),
  ])
  const cell = (ci: number, cj: number) => cover[cj * 6 + ci]!
  assert.deepEqual(Array.from(global.coarse.cover), [
    cell(0, 0),
    cell(3, 0),
    cell(5, 0),
    cell(0, 3),
    cell(3, 2),
    cell(5, 2),
    cell(0, 5),
    cell(2, 5),
    cell(5, 2),
  ])
})

test("joinTiles refuses a tile from another build", () => {
  const a = filesOf(built(data)),
    b = filesOf(built(data.map((z) => z + 1)))
  const tiles = a.global.tiles.map(({ i, j }) =>
    decodeTile((i === 0 && j === 0 ? b : a).files.get(`${i}_${j}`)!),
  )
  assert.throws(
    () => joinTiles(decodeMap(a.files.get("")!), tiles),
    new RegExp(`join: tile 0_0 is from another build \\(${b.global.hash}, not ${a.global.hash}\\)`),
  )
})

test("cutMap puts each vector whole in every tile it comes within the halo of, with its index, and joinTiles puts them back", () => {
  const map = withVectors(built(data))
  const cut = cutMap(map, "test")
  const bakes = { floors: [[279.31, 278.123456789]] }
  const { files } = cut.tiles(bakes)
  const tiles = new Map([...files].map(([key, file]) => [key, decodeTile(file)]))
  const ids = (layer: "roads" | "buildings" | "water" | "areas" | "barriers") =>
    [...tiles].map(([key, t]) => `${key}:${t.vectors[layer].ids.join(",")}`)
  assert.deepEqual(ids("roads"), ["-1_-1:", "0_-1:1", "-1_0:0", "0_0:0"])
  assert.deepEqual(ids("buildings"), ["-1_-1:0", "0_-1:", "-1_0:", "0_0:1"])
  assert.deepEqual(ids("water"), ["-1_-1:0", "0_-1:0", "-1_0:", "0_0:"])
  assert.deepEqual(ids("areas"), ["-1_-1:0", "0_-1:0", "-1_0:0", "0_0:0"])
  assert.deepEqual(ids("barriers"), ["-1_-1:", "0_-1:", "-1_0:", "0_0:0"])
  assert.deepEqual(tiles.get("0_0")!.vectors.roads.items, [
    { pts: [-100, 50, 100, 50], z: [300, 301.5] },
  ])
  assert.deepEqual(tiles.get("0_-1")!.vectors.water.items[0]!.floor, [279.31, 278.123456789])
  const stamped = stampMap(cut.global(bakes), files.values())
  const whole = joinTiles(
    stamped.global,
    [...files.values()].map((f) => decodeTile(stamped.tile(f))),
  )
  assert.deepEqual(whole.roads, map.roads)
  assert.deepEqual(whole.buildings, map.buildings)
  assert.deepEqual(whole.water, [{ ...map.water[0]!, floor: [279.31, 278.123456789] }])
  assert.deepEqual(whole.areas, map.areas)
  assert.deepEqual(whole.barriers, map.barriers)
  assert.deepEqual(stamped.global.vectors, {
    halo: 32,
    counts: { roads: 2, buildings: 2, water: 1, areas: 1, barriers: 1 },
    lattice: { buildings: [-300, -300], water: [10, -100] },
  })
})

test("cutMap puts a wide river in every tile its bed reaches", () => {
  const map = withVectors(built(data))
  const wide = {
    ...map,
    water: [{ ...map.water[0]!, w: 212.6, bed: 107.3, pts: [10, 90, 20, 90] }],
  }
  const files = cutMap(wide, "test").tiles().files
  const tiles = [...files].map(([key, file]) => [key, decodeTile(file)] as const)
  assert.deepEqual(
    tiles.map(([key, tile]) => `${key}:${tile.vectors.water.ids.join(",")}`),
    ["-1_-1:0", "0_-1:0", "-1_0:0", "0_0:0"],
  )
})

test("a vector by an unlisted tile goes to the listed tiles round it, which a lookup there reads", () => {
  const map = withVectors(built(data))
  const { files } = cutMap({ ...map, tiles: map.tiles.slice(0, 3) }, "test").tiles()
  const of = (key: string) => decodeTile(files.get(key)!).vectors
  // the north-east building and barrier, in the notch, are in all three tiles round it
  for (const key of ["-1_-1", "0_-1", "-1_0"]) {
    assert.ok(of(key).buildings.ids.includes(1), key)
    assert.deepEqual(of(key).barriers.ids, [0], key)
  }
})

test("cutMap refuses a road whose verge reaches past the halo", () => {
  const map = built(data)
  assert.throws(
    () =>
      cutMap(
        {
          ...map,
          roads: [
            { id: 9, cls: "motorway", w: 70, surface: "asphalt", pts: [0, 0, 1, 0], z: [1, 1] },
          ],
        },
        "test",
      ),
    /road 9 reaches 36.3 m off its centreline, past the 32 m halo/,
  )
})

test("joinWindow joins the tiles it is given alone: their grid, their vectors by their index in the whole map, each once", () => {
  const map = withVectors(built(data))
  const cut = cutMap(map, "test")
  const { files } = cut.tiles()
  const stamped = stampMap(cut.global(), files.values())
  const decoded = new Map([...files].map(([key, f]) => [key, decodeTile(stamped.tile(f))]))
  const whole = joinTiles(stamped.global, [...decoded.values()])
  // The two tiles east of x 0: the grid's columns 3…6 (x 0…12), all its rows.
  const east = joinWindow(stamped.global, [decoded.get("0_-1")!, decoded.get("0_0")!])
  const { cols, rows, x0, y0 } = east.heightmap
  assert.deepEqual([cols, rows, x0, y0], [4, 7, 0, -12])
  assert.deepEqual(
    Array.from(east.heightmap.data),
    Array.from({ length: 7 }, (_, r) =>
      Array.from(whole.heightmap.data).slice(7 * r + 3, 7 * r + 7),
    ).flat(),
  )
  assert.deepEqual(east.roadIds, [0, 1])
  assert.deepEqual(east.roads, whole.roads)
  const west = joinWindow(stamped.global, [decoded.get("-1_-1")!])
  assert.deepEqual(west.roadIds, [])
  assert.deepEqual(west.buildings, [whole.buildings[0]])
  assert.deepEqual(Array.from(west.walls.walk), [-10, -10, -8, -9])
  assert.throws(
    () => joinWindow(stamped.global, [{ ...decoded.get("0_0")!, i: 9 }]),
    /tile 9_0 is not in the map/,
  )
})
