import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../index.ts"
import { tileFromDisk } from "../../source.ts"
import { tilesOver } from "../../tiles.ts"
import { decodeTile } from "../tile-file.ts"
import { placeWalls, stepWalls } from "../wall-edges.ts"

/** A house with a court (edges 0–3, then the court's 4–6), one beside it (7–9), and a fence (10, 11), its first segment mapped again alone (12). */
const vectors = {
  buildings: {
    items: [
      { outer: [0, 0, 9.9, 0, 9.9, 9.9, 0, 9.9], holes: [[4, 4, 4, 6, 6, 6]] },
      { outer: [9.9, 0, 15.3, 0, 9.9, 9.9] },
    ],
  },
  barriers: { items: [{ pts: [-20, 0, -20, 5.1, -14.7, 5.1] }, { pts: [-20, 0, -20, 5.1] }] },
}

/** Each of `walls` as its step, and the walls that stored their coordinates; asserts they decode as they were. */
const stepped = (walls: ReadonlyArray<ReadonlyArray<number>>) => {
  const { steps, free } = stepWalls(walls.flat(), vectors)
  assert.deepEqual(Array.from(placeWalls(steps, Float64Array.from(free), vectors)), walls.flat())
  return { steps: Array.from(steps), free }
}

test("a wall that is an edge of a building or a barrier is stored as its step from the wall before: 0 for the next edge, round a ring's end and into the next ring, forward over the edges between and back", () => {
  const house = [
    [0, 0, 9.9, 0],
    [9.9, 0, 9.9, 9.9],
    [9.9, 9.9, 0, 9.9],
    [0, 9.9, 0, 0],
  ]
  const court = [4, 4, 4, 6],
    fence = [-20, 5.1, -14.7, 5.1]
  assert.deepEqual(stepped([...house, court]), { steps: [0, 0, 0, 0, 0], free: [] })
  // edge 11 from edge 0, then edge 2 from 11
  assert.deepEqual(stepped([house[0]!, fence, house[2]!]), { steps: [0, 10, -10], free: [] })
})

test("a wall on no edge stores its coordinates, and the walls after it step on from the last edge: a piece of an edge, an edge walked backwards, one a decimetre off, the edge of the wall before again", () => {
  const edge = [0, 0, 9.9, 0],
    next = [9.9, 0, 9.9, 9.9],
    others = [[0, 0, 5, 0], [9.9, 0, 0, 0], [0, 0, 9.9, 0.1], edge]
  assert.deepEqual(stepped([edge, ...others, next]), {
    steps: [0, -1, -1, -1, -1, 0],
    free: others.flat(),
  })
  assert.deepEqual(stepped([]), { steps: [], free: [] })
})

test("of two edges with the same coordinates a wall takes the next one, so a fence mapped twice steps by 0", () => {
  // the same coordinates are edge 10, after the second house's last, and edge 12, after edge 11
  const twice = [-20, 0, -20, 5.1]
  assert.deepEqual(stepped([[9.9, 9.9, 9.9, 0], twice]).steps, [9, 0])
  assert.deepEqual(stepped([[-20, 5.1, -14.7, 5.1], twice]).steps, [11, 0])
})

test("the start tiles' walls lie on thousands of edges, nearly each on the one after the wall before's, as the build lists them in the vectors' order", () => {
  const { x, y } = MAP.spawns.player
  let edges = 0,
    next = 0
  for (const key of tilesOver(x - 1000, y - 1000, x + 1000, y + 1000)) {
    const { walls, vectors } = decodeTile(tileFromDisk(key)),
      { steps } = stepWalls(walls.flat, vectors)
    edges += steps.filter((step) => step !== -1).length
    next += steps.filter((step) => step === 0).length
  }
  assert.ok(edges > 10_000, `${edges} walls on an edge`)
  assert.ok(next > 0.9 * edges, `${next} of ${edges} on the next edge`)
})
