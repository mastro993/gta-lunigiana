// The check rail.test.ts (the chunks by Monzone station) and rail.map-test.ts (every chunk of the map) share: a chunk
// built from the pieces of the map tiles under it keeps exactly its cut of the whole-map build.
import assert from "node:assert/strict"

import { MAP } from "../../sim/map/index.ts"
import { streetLampPiece } from "../buildings/front-lamps.ts"
import { buildingPiece } from "../buildings/piece.ts"
import { chunkRect, chunkOf } from "../chunks.ts"
import { boxOver, emptySink, type Piece, type Sink } from "../geometry.ts"
import { liftPieces } from "../lifts.ts"
import { roadPieces, waterPiece } from "../lines.ts"
import { barrierPiece } from "../pieces.ts"
import type { Pieces } from "../pieces.ts"
import { railPieces } from "../rail.ts"
import { streetLampOf } from "../sky/lamps.ts"
import { stairheadPieces } from "../stairheads.ts"
import { stationPieces } from "../stations.ts"
import { type Vectors, vectorsAround } from "../testing.ts"
import { thrownSink } from "../thrown.ts"

/** Every road, building, river and barrier of the map, joined from every tile (map tests only), each by its index. */
export const wholeVectors = (): Vectors => {
  const { minX, minY, maxX, maxY } = MAP.bounds,
    vectors = vectorsAround(
      [{ x: (minX + maxX) / 2, y: (minY + maxY) / 2 }],
      Math.max(maxX - minX, maxY - minY),
    )
  for (const layer of ["roads", "buildings", "water", "barriers"] as const)
    assert.equal(vectors[layer].ids.length, MAP.vectors.counts[layer], `every one of the ${layer}`)
  vectors.lamps.ids.forEach((id, k) => assert.equal(id, k, `lamp ${k} is in a tile`))
  return vectors
}

/** The road and river pieces of `vectors`, in draw order. */
export const linesOf = ({ roads, water }: Vectors): Array<Piece> => [
  ...roads.items.flatMap(roadPieces),
  ...water.items.map(waterPiece),
]

/** A whole-map build: its pieces in draw order, and the box round each one's points, four numbers a piece (`boxOver`). */
export interface WholeBuild {
  readonly pieces: ReadonlyArray<Piece>
  readonly boxes: Float64Array
}

/**
 * Every piece of `vectors` (all of the map's, or all of them round a spot) in the whole map's draw order, as a whole-map
 * build makes them: the buildings, each road's ribbons and deck or bore, the rivers, the city walls, then the railway (its crossings laid over
 * every road ribbon of `vectors`), the stations, the lifts and the lamps (`vectors.lamps`, after the global pieces).
 */
export const wholeBuild = (vectors: Vectors): WholeBuild => {
  const lines = linesOf(vectors)
  const pieces = [
    ...vectors.buildings.items.map(buildingPiece),
    ...lines,
    ...vectors.barriers.items.flatMap((b) => barrierPiece(b)?.() ?? []),
    ...railPieces(() => lines),
    ...stationPieces(),
    ...stairheadPieces(),
    ...liftPieces(),
    ...vectors.lamps.items.map((lamp) => streetLampPiece(streetLampOf(lamp))),
  ]
  const boxes = new Float64Array(4 * pieces.length)
  pieces.forEach((piece, n) => boxes.set(boxOver(piece.pts), 4 * n))
  return { pieces, boxes }
}

/** How far past its points a piece draws, m: a ribbon's mitred edge, a lamp's arm, a building's sills (with room to spare). */
const MARGIN = 100

/**
 * Asserts that each chunk of `chunks` draws from the pieces of the tiles under it (`pieces`, which must hold them)
 * exactly the triangles, in the same order, that a whole build of `whole` (`wholeBuild`) sends it, and
 * nothing where the whole build sends nothing; only the pieces of `whole` whose points come within `MARGIN` of the chunks
 * are drawn. Returns how many of the chunks draw something.
 */
export const assertChunkCut = (
  whole: WholeBuild,
  pieces: Pieces,
  chunks: ReadonlyArray<number>,
): number => {
  const rects = chunks.map(chunkRect),
    minX = Math.min(...rects.map((r) => r.minX)),
    minY = Math.min(...rects.map((r) => r.minY)),
    maxX = Math.max(...rects.map((r) => r.maxX)),
    maxY = Math.max(...rects.map((r) => r.maxY))
  const { boxes } = whole,
    near = (n: number) =>
      boxes[4 * n + 2]! >= minX - MARGIN &&
      boxes[4 * n]! <= maxX + MARGIN &&
      boxes[4 * n + 3]! >= minY - MARGIN &&
      boxes[4 * n + 1]! <= maxY + MARGIN
  // The pieces drawn whole once, each triangle into the chunk `at` sends it to.
  const cut = new Map<number, Sink>()
  for (const piece of whole.pieces.filter((_, n) => near(n)))
    piece.draw(
      (x, y) => {
        const key = chunkOf(x, y)
        let s = cut.get(key)
        if (s === undefined) cut.set(key, (s = emptySink()))
        return s
      },
      0,
      Math.max(0, piece.pts.length / 2 - 2),
    )
  let drawn = 0
  for (const key of chunks) {
    const entries = pieces.entries(key),
      mine = emptySink(),
      elsewhere = thrownSink()
    for (let n = 0; n < entries.length; n += 3)
      pieces
        .piece(entries[n]!)
        .draw(
          (x, y) => (chunkOf(x, y) === key ? mine : elsewhere),
          entries[n + 1]!,
          entries[n + 2]!,
        )
    const expected = cut.get(key) ?? emptySink()
    for (const layer of ["solid", "buried", "decal", "water", "glow"] as const) {
      assert.deepEqual(mine[layer].position, expected[layer].position, `chunk ${key} ${layer}`)
      assert.deepEqual(mine[layer].color, expected[layer].color, `chunk ${key} ${layer} colours`)
      assert.deepEqual(mine[layer].code, expected[layer].code, `chunk ${key} ${layer} codes`)
    }
    assert.deepEqual(mine.water.stage, expected.water.stage, `chunk ${key} stage`)
    assert.deepEqual(mine.water.flow, expected.water.flow, `chunk ${key} flow`)
    if (entries.length > 0) drawn++
  }
  return drawn
}
