/**
 * The railway as it sounds: where the rails clack (at the switches, wherever a piece of track the
 * line does not run on, a loop or a siding, meets it: the running track is long welded rail, with
 * no joints between). Any line of `MAP.railway` the same way; the switches are found on the first
 * query. How a train in a tunnel reaches the open air is ./bores.ts's.
 *
 * @module audio/places/track
 */
import { MAP } from "../../sim/map/index.ts"
import { LINES, linesNear } from "../../sim/rail/lines.ts"

/** A piece's end this near a line lies on it, m: shared vertices are bit-identical on the map's grid. */
const ON = 0.05

let switches: ReadonlyArray<ReadonlyArray<number>> | undefined

/** Each line's switches by s: where an end of a `MAP.rail` piece the line does not run on lies on the line. */
const switchesOf = (line: number): ReadonlyArray<number> => {
  switches ??= LINES.map((l) => {
    const runs = new Set(l.runs.map((run) => run.key)),
      found: Array<number> = []
    for (const [index, piece] of MAP.rail.entries()) {
      if (runs.has(index)) continue
      for (const k of [0, piece.z.length - 1]) {
        const near = linesNear(piece.pts[2 * k]!, piece.pts[2 * k + 1]!, ON).find(
          (p) => p.line === l.index,
        )
        if (near !== undefined) found.push(near.s)
      }
    }
    return found.sort((a, b) => a - b)
  })
  return switches[line] ?? []
}

/**
 * The s of `line`'s switches from `lo` to `hi`, m: the only gaps in its rails. RFI lays running track as long welded rail (its
 * design manual, RFI DTC SI M AR 01 001, as Italferr's designs for the Pontremolese quote it), and the Lucca–Aulla's renewal from
 * Fornaci di Barga to Aulla was welded in 2015 (Il Tirreno, 10 August 2015), so between its switches a line has no joints; its
 * glued insulated joints, where they are, are left out.
 */
export const switchesBetween = (line: number, lo: number, hi: number): Array<number> =>
  switchesOf(line).filter((s) => s >= lo && s <= hi)
