import "../../sim/map/__tests__/use-cesena.ts"
import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP, TILE } from "../../sim/map/index.ts"
import { chunkCells, chunkOf, chunkRect } from "../chunks.ts"
import { vectorsAround } from "../testing.ts"
import { inPool } from "../water.ts"
import { boxOf, cellsOf, centreOf, chunksOf, drawn, LAST, poolAreas, wetCells } from "./pools.ts"

// This process loads Cesena, whose Savio's river polygon reaches its map's east edge (Lunigiana's
// lakes and river polygons all stand inside its bounds), picked on its first line.

const hm = MAP.heightmap
/** The tiles along the east edge, and their lakes and river polygons: never the whole map's. */
const POOL_AREAS = (() => {
  const { minY, maxY, maxX } = MAP.bounds,
    spots: Array<{ readonly x: number; readonly y: number }> = []
  for (let y = minY; y <= maxY; y += TILE) spots.push({ x: maxX, y })
  return poolAreas(vectorsAround(spots, 0))
})()
const { wetCell, wetCellsOf } = wetCells(POOL_AREAS)

/** The Savio's river polygon at the east edge of the map, found by geometry: the one reaching the edge. */
const SAVIO = (() => {
  const area = POOL_AREAS.find((a) => a.waters !== undefined && boxOf(a)[2] >= MAP.bounds.maxX)
  assert.ok(area !== undefined, "a river polygon reaching the map's east edge")
  return { area, cells: cellsOf(area) }
})()

test("poolWater, Cesena: in the apron east of the Savio its edge cells' water carries on, its nodes the edge nodes'", () => {
  assert.equal(MAP.name, "cesena")
  const edgeCell = SAVIO.cells.find(({ i }) => i === LAST.i)
  assert.ok(edgeCell !== undefined, "the Savio's polygon holds an edge cell")
  const edge = chunksOf([edgeCell])[0]!,
    { y } = centreOf(edgeCell.i, edgeCell.j),
    apron = chunkOf(chunkRect(edge).maxX + hm.cell / 2, y)
  assert.ok(chunkCells(apron).i0 > LAST.i && apron !== edge, "a chunk all apron, east of the edge")
  const quads = drawn(apron)
  assert.ok(quads.length > 0, "water in the apron")
  assert.deepEqual(
    quads.map((q) => `${q.i},${q.j}`).sort(),
    wetCellsOf(apron),
    "a quad over each apron cell beyond a cell of a water area",
  )
  // The edge chunk's nodes on the edge, where the apron's take their water from.
  const onEdge = new Map<number, ReadonlyArray<number>>()
  for (const { corners } of drawn(edge))
    for (const c of corners)
      if (c.i === hm.cols - 1) onEdge.set(c.j, [c.h, c.stage, ...c.flow, c.still])
  for (const { corners } of quads)
    for (const c of corners)
      assert.deepEqual(
        [c.h, c.stage, ...c.flow, c.still],
        onEdge.get(c.j),
        `node ${c.i},${c.j}: the edge node's water`,
      )
  const { i0, j0, i1, j1 } = chunkCells(apron),
    x = hm.x0 + ((i0 + i1) / 2) * hm.cell
  const dry = Array.from({ length: j1 - j0 }, (_, k) => j0 + k).find((j) => !wetCell(LAST.i, j))
  assert.ok(dry !== undefined, "an apron row beyond dry ground")
  assert.equal(inPool(x, y), true, "inPool in the apron beyond a cell of the polygon")
  assert.equal(inPool(x, hm.y0 + (dry + 0.5) * hm.cell), false, "inPool beyond dry ground")
})
