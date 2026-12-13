/**
 * The trees' section of a tile file (docs/map.md, "A tile"): each tree's place and crown stored as
 * their offsets from its guess (GLOSSARY.md), and its height (`treeSize` in `../kinds.ts`). The
 * scatter (src/tools/trees.ts) numbers each tree by its cell, on a lattice from the region's anchor,
 * and places it from that cell's hash, so a lattice tree and an olive stand on their guess, counted
 * from the anchor rather than from 0: each stores the anchor's x and y, the same two numbers in every
 * such tree of the region, which gzip to almost nothing. A tree in a 4 m cell is guessed at the
 * cell's south-west pixel's centre and stores the rest. A lattice tree's crown is guessed too:
 * half the way to the nearest lattice point round its own, which a closed wood's crowns are (the
 * scatter caps each at half the way to its nearest tree). A tree's height has no guess, the canopy
 * gives it, so each is stored from the tree's before, which a wood's even canopy keeps small. Any
 * tree decodes exactly, wherever it stands: the guess only makes the stored values small.
 *
 * The guess is part of the format, not the scatter: a change to it changes what every tile file
 * decodes to, so it changes `MAP_VERSION`. A change to the scatter leaves it be, and only makes its
 * trees' offsets larger (`tree-guess.test.ts` checks the trees round Monzone on their guess).
 *
 * @module map/format/tree-guess
 */
import { hash01 } from "../../hash.ts"
import { CROWN_RADII, crownOf, heightOf, OLIVE_TREES, treeSize } from "../kinds.ts"
import type { Section } from "./sections.ts"

/** The lattice's step, m: a tree per 50 m². */
const STEP = Math.sqrt(50)
/** Lattice and olive cells numbered each way from the anchor. */
const SPAN = 8192
/** The first id of a tree in a 4 m cell, past every lattice cell's. */
const CELLS = 4 * SPAN * SPAN
/** 4 m cells numbered each way from the anchor, and their side, m. */
const CELL_SPAN = 16384,
  CELL = 4
/** The olive groves' lattice step, m, and how far an olive stands off its cell's middle, m. */
const OLIVE_STEP = 7,
  OLIVE_JITTER = 1

/**
 * The cell the tree `id` names: a lattice cell, a 4 m cell or an olive cell, numbered (i, j) each
 * way from the anchor.
 */
export const treeCell = (
  id: number,
): { readonly lattice: "trees" | "cells" | "olives"; readonly i: number; readonly j: number } => {
  if (id < CELLS)
    return { lattice: "trees", i: (id % (2 * SPAN)) - SPAN, j: Math.floor(id / (2 * SPAN)) - SPAN }
  if (id < OLIVE_TREES) {
    const n = id - CELLS
    return {
      lattice: "cells",
      i: (n % (2 * CELL_SPAN)) - CELL_SPAN,
      j: Math.floor(n / (2 * CELL_SPAN)) - CELL_SPAN,
    }
  }
  const n = id - OLIVE_TREES
  return { lattice: "olives", i: (n % (2 * SPAN)) - SPAN, j: Math.floor(n / (2 * SPAN)) - SPAN }
}

/**
 * The points of the lattice cells round `ids`' lattice trees, whole metres from the anchor, where
 * the scatter stands their trees: flat (x, y) pairs over every cell from one before the lowest
 * (i, j) of theirs to one past the highest, worked out once for a tile's trees, whose neighbours
 * each tree's crown guess reads.
 */
const latticePoints = (ids: ArrayLike<number>) => {
  let i0 = Infinity,
    j0 = Infinity,
    i1 = -Infinity,
    j1 = -Infinity
  for (let k = 0; k < ids.length && ids[k]! < CELLS; k++) {
    const { i, j } = treeCell(ids[k]!)
    i0 = Math.min(i0, i - 1)
    j0 = Math.min(j0, j - 1)
    i1 = Math.max(i1, i + 1)
    j1 = Math.max(j1, j + 1)
  }
  const cols = Math.max(0, i1 - i0 + 1),
    points = new Int32Array(2 * cols * Math.max(0, j1 - j0 + 1))
  for (let j = j0, at = 0; j <= j1; j++)
    for (let i = i0; i <= i1; i++, at += 2) {
      points[at] = Math.round((i + hash01(i, j, 1)) * STEP)
      points[at + 1] = Math.round((j + hash01(i, j, 2)) * STEP)
    }
  return { points, i0, j0, cols }
}

/**
 * A lattice tree's crown guess, dm, its cell's point at `at` in `points` (`latticePoints`, rows of
 * `cols` cells): half the way to the nearest of the eight lattice points round it,
 * CROWN_RADII.least to most. The scatter caps a crown at half the way to the nearest tree
 * (src/tools/trees.ts), so in a closed wood, where every cell holds its tree and the canopy round
 * each stays high, the guess is the crown.
 */
const crownGuess = (points: Int32Array, at: number, cols: number): number => {
  const x = points[at]!,
    y = points[at + 1]!
  let nearest = Infinity
  for (let dj = -1; dj <= 1; dj++)
    for (let di = -1; di <= 1; di++) {
      if (di === 0 && dj === 0) continue
      const n = at + 2 * (dj * cols + di),
        dx = points[n]! - x,
        dy = points[n + 1]! - y
      nearest = Math.min(nearest, dx * dx + dy * dy)
    }
  const half = Math.sqrt(nearest) / 2
  return Math.round(10 * Math.min(CROWN_RADII.most, Math.max(CROWN_RADII.least, half)))
}

/**
 * The guess of each of `ids`: flat (x, y, crown) triples, x and y whole metres from the anchor, and
 * a lattice tree's crown guess in dm (`crownGuess`; 0 for any other tree).
 */
export const guessTrees = (ids: ArrayLike<number>): Int32Array => {
  const out = new Int32Array(3 * ids.length),
    { points, i0, j0, cols } = latticePoints(ids)
  for (let k = 0; k < ids.length; k++) {
    const { lattice, i, j } = treeCell(ids[k]!),
      at = 3 * k
    if (lattice === "trees") {
      const p = 2 * ((j - j0) * cols + i - i0)
      out[at] = points[p]!
      out[at + 1] = points[p + 1]!
      out[at + 2] = crownGuess(points, p, cols)
    } else if (lattice === "cells") {
      out[at] = i * CELL + 1
      out[at + 1] = j * CELL + 1
    } else {
      const half = Math.floor(OLIVE_STEP / 2)
      out[at] = Math.round(i * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(i, j, 21) - 1))
      out[at + 1] = Math.round(j * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(i, j, 22) - 1))
    }
  }
  return out
}

/** What the trees' section is packed from: the trees as `TileData` holds them, and their ids. */
interface Trees {
  /** Flat (x, y, size) triples, x and y whole metres. */
  readonly trees: ArrayLike<number>
  readonly ids: ArrayLike<number>
}

/**
 * The tile's trees as four runs of a value each, which gzip best apart: every tree's x offset from
 * its guess, then every y offset, then every height (dm) from the tree's before, then every crown
 * (dm) from its guess. `placeTrees` adds the guesses back, as a section decodes alone.
 */
export const TREES: Section<Trees, { readonly trees: number }, Int32Array> = {
  label: "trees",
  bytes: 4,
  stride: null,
  count: (line) => 4 * line.trees,
  encode: ({ trees, ids }, _, what) => {
    const n = ids.length
    if (trees.length !== 3 * n) throw new Error(`${what}: ${trees.length / 3} trees and ${n} ids`)
    const guess = guessTrees(ids),
      out = new Float64Array(4 * n)
    let before = 0
    for (let k = 0; k < n; k++) {
      const size = trees[3 * k + 2]!
      if (!Number.isInteger(size) || size < 0)
        throw new Error(`${what}: tree ${ids[k]}'s size ${size} is no treeSize`)
      const height = Math.round(10 * heightOf(size))
      out[k] = trees[3 * k]! - guess[3 * k]!
      out[n + k] = trees[3 * k + 1]! - guess[3 * k + 1]!
      out[2 * n + k] = height - before
      out[3 * n + k] = Math.round(10 * crownOf(size)) - guess[3 * k + 2]!
      before = height
    }
    return out
  },
  decode: (runs) => runs,
}

/** The trees of `ids` from their runs (`TREES`): flat (x, y, size) triples, m and the size. */
export const placeTrees = (ids: ArrayLike<number>, runs: Int32Array): Float64Array => {
  const n = ids.length,
    guess = guessTrees(ids),
    out = new Float64Array(3 * n)
  let height = 0
  for (let k = 0; k < n; k++) {
    height += runs[2 * n + k]!
    out[3 * k] = runs[k]! + guess[3 * k]!
    out[3 * k + 1] = runs[n + k]! + guess[3 * k + 1]!
    out[3 * k + 2] = treeSize({
      height: height / 10,
      crown: (runs[3 * n + k]! + guess[3 * k + 2]!) / 10,
    })
  }
  return out
}
