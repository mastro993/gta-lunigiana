// The canopy gate's count (issue #146, docs/map.md "The trees' canopy"): how a candidate canopy
// source's trees match the reference's, Regione Toscana's 2021 canopy as `fetch-rt` pins it, on the
// 2 m canopy pixels of a LiDAR sheet. `canopy-gate.ts` reads the pixels and prints the report.
import { NO_CANOPY, steps } from "./canopy.ts"
import { TREE_MIN } from "./trees.ts"

/** The least precision and recall a candidate needs on every sheet, whole and outside the woods. */
export const GATE = 0.85
/** How many sheets, each with a valley floor, the gate is measured on. */
export const SHEETS = 3

/** One canopy pixel: the reference's height in steps, the candidate's at the pixel's four quarters in metres, and whether the land cover draws a wood over it. */
export interface GatePixel {
  readonly reference: number
  readonly quarters: ReadonlyArray<number>
  readonly wood: boolean
}

/** Pixels counted: all of them, the reference's tree pixels, the candidate's, and those tree in both. */
export interface Tally {
  readonly cells: number
  readonly reference: number
  readonly candidate: number
  readonly both: number
}

/** A sheet's count, on the whole sheet and on its ground outside the woods. */
export interface SheetTally {
  readonly sheet: string
  readonly whole: Tally
  readonly open: Tally
}

/**
 * `sheet`'s pixels counted. A pixel is tree at TREE_MIN (3 m), the candidate's by its tallest
 * quarter, as `fetch-canopy` takes a pixel's height; a pixel the reference never measured
 * (NO_CANOPY) is left out, and one under a wood counts on the whole sheet only.
 */
export const tallySheet = (sheet: string, pixels: Iterable<GatePixel>): SheetTally => {
  const whole = { cells: 0, reference: 0, candidate: 0, both: 0 },
    open = { ...whole }
  for (const { reference, quarters, wood } of pixels) {
    if (reference === NO_CANOPY) continue
    const inReference = reference >= TREE_MIN,
      inCandidate = steps(Math.max(...quarters)) >= TREE_MIN
    for (const t of wood ? [whole] : [whole, open]) {
      t.cells++
      if (inReference) t.reference++
      if (inCandidate) t.candidate++
      if (inReference && inCandidate) t.both++
    }
  }
  return { sheet, whole, open }
}

/** The share of the candidate's tree pixels that are tree in the reference; NaN when it has none. */
export const precision = ({ candidate, both }: Tally): number => both / candidate

/** The share of the reference's tree pixels that are tree in the candidate; NaN when it has none. */
export const recall = ({ reference, both }: Tally): number => both / reference

/** Whether a candidate passes: on SHEETS sheets or more, each whole and outside the woods, both ratios GATE or more (a NaN fails). */
export const passes = (sheets: ReadonlyArray<SheetTally>): boolean =>
  sheets.length >= SHEETS &&
  sheets.every(({ whole, open }) =>
    [whole, open].every((t) => precision(t) >= GATE && recall(t) >= GATE),
  )
