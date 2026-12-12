/**
 * The trees' section of a tile file (docs/map.md, "A tile"): each tree stored as its offset from its
 * guess, the place and scale its id alone gives (GLOSSARY.md). The scatter (src/tools/trees.ts)
 * numbers each tree by its cell, on a lattice from the region's anchor, and places it from that
 * cell's hash, so a lattice tree and an olive stand on their guess, counted from the anchor rather
 * than from 0: each stores the anchor's x and y and a scale offset of 0, the same three numbers in
 * every such tree of the region, which gzip to almost nothing. A tree in a 4 m cell is guessed at
 * the cell's south-west pixel's centre and stores the rest. Any tree decodes exactly, wherever it
 * stands: the guess only makes the offsets small.
 *
 * The guess is part of the format, not the scatter: a change to it changes what every tile file
 * decodes to, so it changes `MAP_VERSION`. A change to the scatter leaves it be, and only makes its
 * trees' offsets larger (`tree-guess.test.ts` checks the trees round Monzone on their guess).
 *
 * @module map/format/tree-guess
 */
import { hash01 } from "../../../tools/geometry.ts"
import { OLIVE_TREES } from "../kinds.ts"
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

/** A scale of `0.8 + 0.5 * h`, in hundredths, as the scatter rounds it to the decimetre. */
const hundredths = (h: number) => 10 * Math.round((0.8 + 0.5 * h) * 10)

/** (x, y, scale) of the tree `id` names, in whole metres from the anchor and hundredths, into `out` at `at`. */
const guessInto = (id: number, out: Int32Array, at: number) => {
  if (id < CELLS) {
    const gi = (id % (2 * SPAN)) - SPAN,
      gj = Math.floor(id / (2 * SPAN)) - SPAN
    out[at] = Math.round((gi + hash01(gi, gj, 1)) * STEP)
    out[at + 1] = Math.round((gj + hash01(gi, gj, 2)) * STEP)
    out[at + 2] = hundredths(hash01(gi, gj, 3))
  } else if (id < OLIVE_TREES) {
    const n = id - CELLS,
      ci = (n % (2 * CELL_SPAN)) - CELL_SPAN,
      cj = Math.floor(n / (2 * CELL_SPAN)) - CELL_SPAN
    out[at] = ci * CELL + 1
    out[at + 1] = cj * CELL + 1
    out[at + 2] = hundredths(hash01(ci, cj, 7))
  } else {
    const n = id - OLIVE_TREES,
      gi = (n % (2 * SPAN)) - SPAN,
      gj = Math.floor(n / (2 * SPAN)) - SPAN,
      half = Math.floor(OLIVE_STEP / 2)
    out[at] = Math.round(gi * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(gi, gj, 21) - 1))
    out[at + 1] = Math.round(gj * OLIVE_STEP + half + OLIVE_JITTER * (2 * hash01(gi, gj, 22) - 1))
    out[at + 2] = hundredths(hash01(gi, gj, 23))
  }
}

/** The guess of each of `ids`: flat (x, y, scale) triples, whole metres from the anchor and hundredths. */
export const guessTrees = (ids: ArrayLike<number>): Int32Array => {
  const out = new Int32Array(3 * ids.length)
  for (let k = 0; k < ids.length; k++) guessInto(ids[k]!, out, 3 * k)
  return out
}

/** What the trees' section is packed from: the trees as `TileData` holds them, and their ids. */
interface Trees {
  /** Flat (x, y, scale) triples, x and y whole metres. */
  readonly trees: ArrayLike<number>
  readonly ids: ArrayLike<number>
}

/**
 * Each tree's (x, y, scale) offset from its id's guess: whole metres, and the scale in hundredths.
 * Its values are the offsets; `placeTrees` adds the guesses back, as a section decodes alone.
 */
export const TREES: Section<Trees, { readonly trees: number }, Int32Array> = {
  label: "trees",
  bytes: 4,
  stride: null,
  count: (line) => 3 * line.trees,
  encode: ({ trees, ids }, _, what) => {
    if (trees.length !== 3 * ids.length)
      throw new Error(`${what}: ${trees.length / 3} trees and ${ids.length} ids`)
    const guess = guessTrees(ids)
    return Array.from(trees, (v, k) => (k % 3 === 2 ? Math.round(v * 100) : v) - guess[k]!)
  },
  decode: (offsets) => offsets,
}

/** The trees of `ids` from their offsets (`TREES`): flat (x, y, scale) triples, m and the scale. */
export const placeTrees = (ids: ArrayLike<number>, offsets: Int32Array): Float64Array => {
  const guess = guessTrees(ids),
    out = new Float64Array(offsets.length)
  for (let k = 0; k < out.length; k++) {
    const v = offsets[k]! + guess[k]!
    out[k] = k % 3 === 2 ? v / 100 : v
  }
  return out
}
