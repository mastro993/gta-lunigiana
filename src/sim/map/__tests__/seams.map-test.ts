// The A15, the SS62 and the Pontremolese run unbroken from where they leave the play area at the
// Emilia border (the Cisa part's, issue #25) down across the seams below it: Pontremoli's north
// edge (y 26000, once the box's, now the Cisa part's seam with it), the overlap with Aulla's part
// (y 11900…13000) and the seam with Bagnone's at x −13500 (issue #24's acceptance). A line is a
// chain of pieces that share a vertex; one chain must hold every place the line leaves the play
// area at the Emilia border, reach south of the overlap and cross each seam where it does, with no piece of the line
// north of y 11900 left out of it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { wholeMap } from "../../../tools/map-file.ts"
import { MAP, outlineDistance } from "../index.ts"
import { type At, chainsOf, driven, type Piece, ROUNDING } from "./seam-chains.ts"

const WHOLE = wholeMap()
/** The Cisa part's south edge (Pontremoli's north one), the overlap's south end and north end, and Bagnone's seam, m. */
const CISA_SOUTH = 26000,
  OVERLAP_SOUTH = 11900,
  OVERLAP_NORTH = 13000,
  SEAM_X = -13500
/**
 * Where each line leaves the play area at the Emilia border: the A15's two bores of the Valico
 * della Cisa's tunnel (ways 520551868 and 26370565), the SS62 east of the Cisa pass's houses
 * (71594182) and the Pontremolese's two tracks into the Borgallo tunnel (479012114 and 419207030),
 * which runs on under Emilia.
 */
const A15_ENDS: ReadonlyArray<At> = [
    [-15786.5, 34330.5],
    [-15755.2, 34316.5],
  ],
  SS62_ENDS: ReadonlyArray<At> = [[-15981.9, 34510.6]],
  RAIL_ENDS: ReadonlyArray<At> = [
    [-25617.6, 32106.9],
    [-25612.5, 32107.8],
  ]

/**
 * What fails of a line's `pieces`: one chain must hold every one of the places it leaves the play
 * area at the Emilia border (`ends`, each on the outline), reach south of the overlap and cross y `CISA_SOUTH`, both
 * ends of the overlap and the seam at x `SEAM_X`; no other chain of the line's own pieces may have
 * a vertex north of the overlap's south end. One line each.
 */
const broken = (pieces: ReadonlyArray<Piece>, ends: ReadonlyArray<At>): Array<string> => {
  const chains = chainsOf(pieces).filter((c) => c.own),
    out: Array<string> = []
  for (const [x, y] of ends)
    if (outlineDistance(x, y) >= ROUNDING) out.push(`(${x}, ${y}) is not on the play area's edge`)
  for (const e of ends)
    if (!chains.some((c) => c.holds(e))) out.push(`no chain reaches the border at (${e})`)
  const home = chains.filter((c) => ends.some((e) => c.holds(e)))
  if (home.length > 1)
    out.push(`${home.length} chains reach the border: of ${home.map((c) => c.pieces)} pieces`)
  for (const c of chains)
    if (!home.includes(c) && c.maxY > OVERLAP_SOUTH)
      out.push(`a chain of ${c.pieces} pieces reaches y ${c.maxY} but not the border`)
  for (const c of home) {
    const name = `the chain of ${c.pieces} pieces`
    if (c.minY >= OVERLAP_SOUTH)
      out.push(`${name} stops at y ${c.minY}, north of y ${OVERLAP_SOUTH}`)
    for (const y of [CISA_SOUTH, OVERLAP_NORTH, OVERLAP_SOUTH])
      if (!c.crosses("y", y)) out.push(`${name} does not cross y ${y}`)
    if (!c.crosses("x", SEAM_X)) out.push(`${name} does not cross x ${SEAM_X}`)
  }
  return out
}

/**
 * The A15's own pieces and the slip roads that start and end on them (the Cisa's two crossovers):
 * as links that only join pieces, or as pieces a car drives. A junction's ramp to another road is
 * left out, so no chain or drive goes round a break through one.
 */
const a15Pieces = (links: boolean): Array<Piece> => {
  const own = WHOLE.roads.filter((r) => r.cls === "motorway" && r.ref === "A15"),
    vertices = new Set(
      own.flatMap((r) => [`${r.pts[0]},${r.pts[1]}`, `${r.pts.at(-2)},${r.pts.at(-1)}`]),
    )
  const crossovers = WHOLE.roads.filter(
    (r) =>
      r.ramp === true &&
      vertices.has(`${r.pts[0]},${r.pts[1]}`) &&
      vertices.has(`${r.pts.at(-2)},${r.pts.at(-1)}`),
  )
  return [...own, ...crossovers.map((r) => (links ? { pts: r.pts, link: true as const } : r))]
}

test("seams: the A15 is one chain from the Valico tunnel's two bores at the Emilia border to south of the overlap, across every seam", () => {
  // The Cisa's two crossovers (ways 1306211673 and 1306211675, `motorway_link`, the works'
  // contraflow, the carriageway between them mapped as a closed `service` road) join its two
  // carriageways, so the A15 is one chain from the border down once its slip roads link its pieces.
  assert.deepEqual(broken(a15Pieces(true), A15_ENDS), [])
})

test("seams: the A15's two-way pieces are the Cisa works' contraflow and the Diramazione's, so no carriageway is driven the wrong way round a break", () => {
  const twoWay = WHOLE.roads
    .filter((r) => r.cls === "motorway" && r.ref === "A15" && r.oneway !== true)
    .map((r) => r.id)
    .sort((a, b) => a - b)
  assert.deepEqual(
    twoWay,
    [72603680, 91436259, 91436943, 122617264, 157169363, 237655814, 608037494],
  )
})

test("seams: a car drives each A15 carriageway all its way: from the La Spezia bore at the border to south of the overlap and east of Bagnone's seam, and from there up to the Parma bore", () => {
  const [laSpezia, parma] = A15_ENDS
  for (const [name, reach] of [
    ["the La Spezia bore's border end", driven(a15Pieces(false), laSpezia!)],
    ["the Parma bore's border end", driven(a15Pieces(false), parma!, true)],
  ] as const) {
    assert.ok(
      reach.some(([, y]) => y < OVERLAP_SOUTH),
      `${name} is driven to south of y ${OVERLAP_SOUTH}`,
    )
    assert.ok(
      reach.some(([x]) => x > SEAM_X),
      `${name} is driven east of x ${SEAM_X}`,
    )
  }
})

test("seams: the SS62 is one chain from the border east of the Cisa pass's houses to south of the overlap, across every seam", () => {
  // Its roundabouts are primary pieces with no ref (Pontremoli's at (−15999, 18907)): they link it.
  const ss62 = WHOLE.roads.flatMap((r): Array<Piece> =>
    r.ref === "SS62"
      ? [r]
      : r.cls === "primary" && r.ref === undefined
        ? [{ pts: r.pts, link: true }]
        : [],
  )
  assert.deepEqual(broken(ss62, SS62_ENDS), [])
})

test("seams: the Pontremolese's running track is one chain from the Borgallo tunnel at the Emilia border to south of the overlap, across every seam", () => {
  assert.deepEqual(
    broken(
      MAP.rail.filter((r) => r.kind === undefined),
      RAIL_ENDS,
    ),
    [],
  )
})
