import assert from "node:assert/strict"
import { test } from "node:test"

import { coarseHeightAt } from "../../sim/map/coarse.ts"
import { MAP } from "../../sim/map/index.ts"
import { setTileSource, tileFromDisk } from "../../sim/map/source.ts"
import { dropTile, isListed, residentTiles } from "../../sim/map/tiles.ts"
import { farTerrainY, terrainResident, terrainY, yOf } from "../ground.ts"
import { terrainAgainst } from "../terrain-ceiling.ts"
import { residentAround } from "../testing.ts"

/** A listed tile with an unlisted one east of it: the edge of a notch, or of the map's outline. */
const EDGE = MAP.tiles.find(({ i, j }) => !isListed(i + 1, j) && isListed(i, j + 1))!

/** Checks that `terrainAgainst` answers as `farTerrainY` does whichever way it is asked, at heights round the terrain's and over it. */
const assertAgrees = (x: number, y: number) => {
  const ground = farTerrainY(x, y)
  for (const over of [-40, -0.05, -1e-9, 0, 1e-9, 0.05, 0.2, 3, 40, 400]) {
    const h = ground + over,
      read = terrainAgainst(x, y, h),
      where = `${over} m over (${x}, ${y})`
    assert.equal(read > h, ground > h, where)
    assert.equal(h > read, h > ground, where)
  }
}

/** Points in the 160 m round (x, y), off the grid's nodes and on them. */
const assertAgreesRound = (x: number, y: number) => {
  for (let i = -20; i <= 20; i++)
    for (let j = -20; j <= 20; j++) assertAgrees(x + 3.9 * i, y + 3.9 * j)
  for (let i = -20; i <= 20; i++) assertAgrees(x + 4 * i, y - 4 * i)
}

test("terrainAgainst says as farTerrainY does whether the terrain stands over a height: round Monzone, over a tile seam, at a notch's edge and past the map", () => {
  residentAround([{ x: 0, y: 500 }], 200)
  assertAgreesRound(-493.8, 436.9)
  assertAgreesRound(0, 500)
  const edge = { x: 2000 * (EDGE.i + 1), y: 2000 * EDGE.j + 1000 }
  residentAround([edge], 200)
  assertAgreesRound(edge.x, edge.y)
  const { minX, minY } = MAP.bounds
  residentAround([{ x: minX, y: minY }], 200)
  assertAgreesRound(minX, minY)
})

test("terrainAgainst well over the ground answers with its block's ceiling, one height for all of it, the terrain never over it", () => {
  // The 80 m block north-west of the origin.
  const x = -70,
    y = 10,
    h = terrainY(x, y) + 200,
    ceiling = terrainAgainst(x, y, h)
  for (let i = 0; i < 16; i++)
    for (let j = 0; j < 16; j++) {
      assert.equal(terrainAgainst(-79 + 5 * i, 1 + 5 * j, h), ceiling)
      assert.ok(terrainY(-79 + 5 * i, 1 + 5 * j) < ceiling)
    }
  assert.ok(ceiling < h)
})

// The last cells west of the x = 0 seam read tile 0_0's nodes: with it out they stand on the coarse grid, which can lie over the exact terrain.
test("terrainAgainst holds as a tile goes and comes back while its neighbour's ceilings are kept, and never reads a tile that is out", () => {
  residentAround([{ x: 0, y: 500 }], 700)
  const spots = [-400, 0, 300, 700, 1200, 1700].flatMap((y) =>
    [-30, -3.9, -2, -0.1, 0.1, 2, 60].map((x) => ({ x, y })),
  )
  const agree = () => {
    for (const { x, y } of spots) assertAgrees(x, y)
  }
  agree()
  setTileSource(undefined)
  try {
    dropTile("0_0")
    assert.equal(terrainResident(-2, 500), false)
    assert.equal(farTerrainY(60, 500), yOf(coarseHeightAt(60, 500)))
    agree()
    for (const key of residentTiles()) dropTile(key)
    agree()
  } finally {
    setTileSource(tileFromDisk)
  }
  residentAround([{ x: 0, y: 500 }], 700)
  assert.equal(farTerrainY(60, 500), terrainY(60, 500))
  agree()
})
