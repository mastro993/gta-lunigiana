import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../index.ts"
import { anchorOf, OLIVE_TREES } from "../../kinds.ts"
import { tileFromDisk } from "../../source.ts"
import { tilesOver } from "../../tiles.ts"
import { decodeTile } from "../tile-file.ts"
import { guessTrees, placeTrees, TREES } from "../tree-guess.ts"

/** The first id of a tree in a 4 m cell (src/tools/trees.ts). */
const CELLS = 268_435_456

test("every lattice tree and olive of the start tiles stands on its guess from the region's anchor, and a tree in a 4 m cell in that cell", () => {
  const { x: ax, y: ay } = anchorOf(MAP.heightmap),
    { x, y } = MAP.spawns.player
  let lattice = 0,
    olives = 0,
    cells = 0
  for (const key of tilesOver(x - 1000, y - 1000, x + 1000, y + 1000)) {
    const { trees, ids } = decodeTile(tileFromDisk(key)),
      guess = guessTrees(ids)
    ids.forEach((id, k) => {
      const at = [trees[3 * k]! - ax, trees[3 * k + 1]! - ay, Math.round(trees[3 * k + 2]! * 100)]
      if (id >= CELLS && id < OLIVE_TREES) {
        // its pixel and its scale are its own: it stands within its cell, south-west of its guess by none
        for (const c of [0, 1]) assert.ok(at[c]! - guess[3 * k + c]! >= -1, `tree ${id}`)
        for (const c of [0, 1]) assert.ok(at[c]! - guess[3 * k + c]! <= 2, `tree ${id}`)
        cells++
        return
      }
      assert.deepEqual(at, Array.from(guess.subarray(3 * k, 3 * k + 3)), `tree ${id}`)
      if (id < CELLS) lattice++
      else olives++
    })
  }
  assert.ok(lattice > 100_000 && olives > 1000 && cells > 0, `${lattice} ${olives} ${cells}`)
})

test("a tree off its guess decodes exactly: its offsets hold the rest", () => {
  // a lattice tree, one in the 4 m cell (0, 0) from the anchor, guessed at (1, 1), and an olive
  const ids = [5, CELLS + 16_384 * 32_768 + 16_384, OLIVE_TREES + 70],
    trees = [-2100, -100, 0.8, 3, 1, 1.25, 40_000, -30_000, 1.3]
  assert.deepEqual(Array.from(guessTrees(ids).subarray(3, 5)), [1, 1])
  const offsets = TREES.encode({ trees, ids }, { trees: 3 }, "trees")
  assert.deepEqual(Array.from(offsets).slice(3, 6), [2, 0, 125 - guessTrees(ids)[5]!])
  assert.deepEqual(Array.from(placeTrees(ids, Int32Array.from(offsets))), trees)
})
