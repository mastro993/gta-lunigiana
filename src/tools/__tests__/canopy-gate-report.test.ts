import assert from "node:assert/strict"
import { test } from "node:test"

import { type SheetTally, type Tally, passes, tallySheet } from "../canopy-gate-report.ts"
import { NO_CANOPY, steps } from "../canopy.ts"

const tally = (cells: number, reference: number, candidate: number, both: number): Tally => ({
  cells,
  reference,
  candidate,
  both,
})
const sheet = (whole: Tally, open = whole): SheetTally => ({ sheet: "23d36", whole, open })
/** A candidate that draws the reference's trees and no other. */
const EXACT = tally(1000, 500, 500, 500)

test("a pixel is tree at 3 m, the candidate's by its tallest quarter; a pixel the reference never measured is left out, one under a wood counts on the whole sheet only", () => {
  const counted = tallySheet("23d36", [
    { reference: steps(3), quarters: [0, 0, 0, 3], wood: false },
    { reference: steps(2.9), quarters: [2.99, 2.99, 2.99, 2.99], wood: false },
    { reference: NO_CANOPY, quarters: [20, 20, 20, 20], wood: false },
    { reference: steps(15), quarters: [1, 1, 1, 1], wood: true },
  ])
  assert.deepEqual(counted, {
    sheet: "23d36",
    whole: tally(3, 2, 1, 1),
    open: tally(2, 1, 1, 1),
  })
})

test("a WorldCover-like candidate fails, and one that draws the reference's trees passes", () => {
  // WorldCover on the probe's crop of Monzone's floor: tree on 84.7% of the cells, where the
  // reference is tree on 53.3%, and 57.8% of its tree cells tree in the reference.
  const worldCover = tally(1000, 533, 847, 490)
  assert.equal(passes([sheet(worldCover), sheet(worldCover), sheet(worldCover)]), false)
  assert.equal(passes([sheet(EXACT), sheet(EXACT), sheet(EXACT)]), true)
})

test("a candidate that passes on the whole sheets fails on the ground outside the woods", () => {
  // CHMv2 on 23d36: precision 93.3% and recall 87.4% on the whole sheet, 68.2% and 46.5% outside.
  const chmv2 = sheet(tally(1000, 782, 733, 684), tally(1000, 437, 298, 203))
  assert.equal(passes([chmv2, sheet(EXACT), sheet(EXACT)]), false)
})

test("each ratio passes at 85% exactly, on three sheets and no fewer; a sheet with no tree fails", () => {
  const atGate = sheet(tally(1000, 100, 100, 85))
  assert.equal(passes([atGate, atGate, atGate]), true)
  assert.equal(passes([atGate, atGate]), false)
  const treeless = sheet(tally(1000, 0, 0, 0))
  assert.equal(passes([treeless, atGate, atGate]), false)
})
