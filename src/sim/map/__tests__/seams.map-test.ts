// The A15, the SS62 and the Pontremolese run unbroken from Pontremoli's north edge (y 26000) down
// through its seams with the parts beside it: the overlap with Aulla's part (y 11900…13000) and the
// seam with Bagnone's at x −13500 (issue #24's acceptance). A line is a chain of pieces that share
// a vertex; one chain must reach from the north edge to south of the overlap and cross each seam
// where it does, with no piece of the line north of y 11900 left out of it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { MAP } from "../index.ts"

const WHOLE = wholeMap()
/** The part's north edge, the overlap's south end and north end, and Bagnone's seam, m. */
const NORTH = 26000,
  OVERLAP_SOUTH = 11900,
  OVERLAP_NORTH = 13000,
  SEAM_X = -13500
/** Where the shipped coordinates round: 0.1 m. */
const ROUNDING = 0.1

/** A piece of a line: its flat (x, y) vertices, and whether it is the line's own (a `link` only joins its pieces: a roundabout with no ref). */
interface Piece {
  readonly pts: ReadonlyArray<number>
  readonly link?: true
}

/** What a chain of pieces reaches and crosses. */
interface Chain {
  readonly pieces: number
  /** Whether it holds a piece of the line itself. */
  readonly own: boolean
  readonly maxY: number
  readonly minY: number
  /** Whether a segment of it runs from one side of `axis = at` to the other (or has a vertex on it). */
  readonly crosses: (axis: "x" | "y", at: number) => boolean
}

/** The pieces joined into chains: two pieces are in one chain where they share a vertex. */
const chainsOf = (pieces: ReadonlyArray<Piece>): Array<Chain> => {
  const parent = pieces.map((_, i) => i)
  const find = (i: number): number => (parent[i] === i ? i : (parent[i] = find(parent[i]!)))
  const at = new Map<string, number>()
  pieces.forEach(({ pts }, i) => {
    for (let k = 0; k < pts.length; k += 2) {
      const key = `${pts[k]},${pts[k + 1]}`,
        j = at.get(key)
      if (j === undefined) at.set(key, i)
      else parent[find(i)] = find(j)
    }
  })
  const members = new Map<number, Array<Piece>>()
  pieces.forEach((piece, i) => members.set(find(i), [...(members.get(find(i)) ?? []), piece]))
  return [...members.values()].map((chain) => {
    const ys = chain.flatMap(({ pts }) => pts.filter((_, k) => k % 2 === 1))
    return {
      pieces: chain.length,
      own: chain.some((p) => p.link !== true),
      maxY: Math.max(...ys),
      minY: Math.min(...ys),
      crosses: (axis, value) =>
        chain.some(({ pts }) => {
          const o = axis === "x" ? 0 : 1
          for (let k = 0; k + 2 < pts.length; k += 2)
            if ((pts[k + o]! - value) * (pts[k + 2 + o]! - value) <= 0) return true
          return false
        }),
    }
  })
}

/**
 * What fails of a line's `pieces`: they must hold `count` chains from the north edge to south of
 * the overlap, each crossing both seams, and no other chain with a vertex north of the overlap's
 * south end. One line each.
 */
const broken = (pieces: ReadonlyArray<Piece>, count: number): Array<string> => {
  const chains = chainsOf(pieces).filter((c) => c.own),
    out: Array<string> = [],
    north = chains.filter((c) => c.maxY >= NORTH - ROUNDING)
  if (north.length !== count) out.push(`${north.length} chains reach y ${NORTH}, not ${count}`)
  for (const c of chains)
    if (!north.includes(c) && c.maxY > OVERLAP_SOUTH)
      out.push(`a chain of ${c.pieces} pieces reaches y ${c.maxY} but not the north edge`)
  for (const c of north) {
    const name = `the chain of ${c.pieces} pieces`
    if (c.minY >= OVERLAP_SOUTH)
      out.push(`${name} stops at y ${c.minY}, north of y ${OVERLAP_SOUTH}`)
    if (!c.crosses("y", OVERLAP_NORTH)) out.push(`${name} does not cross y ${OVERLAP_NORTH}`)
    if (!c.crosses("y", OVERLAP_SOUTH)) out.push(`${name} does not cross y ${OVERLAP_SOUTH}`)
    if (!c.crosses("x", SEAM_X)) out.push(`${name} does not cross x ${SEAM_X}`)
  }
  return out
}

test("seams: each A15 carriageway is one chain from the north edge to south of the overlap, across both seams", () => {
  const a15 = WHOLE.roads.filter((r) => r.cls === "motorway" && r.ref === "A15")
  assert.deepEqual(broken(a15, 2), [])
})

test("seams: the SS62 is one chain from the north edge to south of the overlap, across both seams", () => {
  // Its roundabouts are primary pieces with no ref (Pontremoli's at (−15999, 18907)): they link it.
  const ss62 = WHOLE.roads.flatMap((r): Array<Piece> =>
    r.ref === "SS62"
      ? [r]
      : r.cls === "primary" && r.ref === undefined
        ? [{ pts: r.pts, link: true }]
        : [],
  )
  assert.deepEqual(broken(ss62, 1), [])
})

test("seams: the Pontremolese's running track is one chain from the north edge to south of the overlap, across both seams", () => {
  assert.deepEqual(
    broken(
      MAP.rail.filter((r) => r.kind === undefined),
      1,
    ),
    [],
  )
})
