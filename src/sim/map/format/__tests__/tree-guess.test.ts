import assert from "node:assert/strict"
import { test } from "node:test"

import { MAP } from "../../index.ts"
import { anchorOf, crownOf, OLIVE_TREES, treeSize } from "../../kinds.ts"
import { tileFromDisk } from "../../source.ts"
import { tilesOver } from "../../tiles.ts"
import { decodeTile } from "../tile-file.ts"
import { guessTrees, placeTrees, TREES } from "../tree-guess.ts"

/** The first id of a tree in a 4 m cell (src/tools/trees.ts). */
const CELLS = 268_435_456

test("every lattice tree and olive of the start tiles stands on its guess from the region's anchor, a tree in a 4 m cell in that cell, and most lattice trees' crowns are their guesses", () => {
  const { x: ax, y: ay } = anchorOf(MAP.heightmap),
    { x, y } = MAP.spawns.player
  let lattice = 0,
    olives = 0,
    cells = 0,
    crowns = 0
  for (const key of tilesOver(x - 1000, y - 1000, x + 1000, y + 1000)) {
    const { trees, ids } = decodeTile(tileFromDisk(key)),
      guess = guessTrees(ids)
    ids.forEach((id, k) => {
      const at = [trees[3 * k]! - ax, trees[3 * k + 1]! - ay]
      if (id >= CELLS && id < OLIVE_TREES) {
        // its pixel is its own: it stands within its cell, south-west of its guess by none
        for (const c of [0, 1]) assert.ok(at[c]! - guess[3 * k + c]! >= -1, `tree ${id}`)
        for (const c of [0, 1]) assert.ok(at[c]! - guess[3 * k + c]! <= 2, `tree ${id}`)
        cells++
        return
      }
      assert.deepEqual(at, Array.from(guess.subarray(3 * k, 3 * k + 2)), `tree ${id}`)
      if (id >= CELLS) olives++
      else {
        lattice++
        if (Math.round(10 * crownOf(trees[3 * k + 2]!)) === guess[3 * k + 2]) crowns++
      }
    })
  }
  assert.ok(lattice > 100_000 && olives > 1000 && cells > 0, `${lattice} ${olives} ${cells}`)
  // in the closed woods round Monzone most crowns are half the way to the next lattice tree
  assert.ok(crowns > 0.75 * lattice, `${crowns} of ${lattice} crowns on their guess`)
})

test("a tree off its guess decodes exactly: four runs hold its x and y offsets, its height from the tree's before and its crown from its guess", () => {
  // a lattice tree, one in the 4 m cell (0, 0) from the anchor, guessed at (1, 1), and an olive
  const ids = [5, CELLS + 16_384 * 32_768 + 16_384, OLIVE_TREES + 70],
    trees = [
      -2100,
      -100,
      treeSize({ height: 12, crown: 3.5 }),
      3,
      1,
      treeSize({ height: 23.5, crown: 4.2 }),
      40_000,
      -30_000,
      treeSize({ height: 3, crown: 1.8 }),
    ]
  const guess = guessTrees(ids)
  assert.deepEqual(Array.from(guess.subarray(3, 9)), [1, 1, 0, guess[6]!, guess[7]!, 0])
  // a lattice tree's crown guess is a crown the scatter may give
  assert.ok(guess[2]! >= 15 && guess[2]! <= 80, `${guess[2]}`)
  const runs = Array.from(TREES.encode({ trees, ids }, { trees: 3 }, "trees"))
  assert.deepEqual(runs.slice(3, 9), [-100 - guess[1]!, 0, -30_000 - guess[7]!, 120, 115, -205])
  assert.deepEqual(runs.slice(9), [35 - guess[2]!, 42, 18])
  assert.deepEqual(Array.from(placeTrees(ids, Int32Array.from(runs))), trees)
  assert.throws(
    () => TREES.encode({ trees: [0, 0, 12.5], ids: [5] }, { trees: 1 }, "trees"),
    /trees: tree 5's size 12.5 is no treeSize/,
  )
})
