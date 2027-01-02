// How deep in a road's carriageway, as drawn, a point lies, worked out from the point's place by the road's segments, not from
// the carriageway's corners (../carriageway.ts): what the checks of the bridges' railings (src/render/__tests__/railing-checks.ts)
// and of the map's walls on the same line (src/tools/__tests__/parapets.ts) read a joining road by.
import { Ops } from "@typeonce/ritmo-math"

/** A road's line, flat (x, y) points, and its width, m. */
interface Line {
  readonly pts: ReadonlyArray<number>
  readonly w: number
}

/**
 * How far in from the edge of the carriageway of `line` along its segment `k`, as drawn, (x, y) lies, m; off it, less than 0: how
 * far past its side or its road's square end, the farther. The carriageway fills the outside of the bend to the next segment; a
 * point past the segment there, or before its start, is the next one's or the last one's to read: -Infinity.
 */
export const depthIn = ({ pts, w }: Line, k: number, x: number, y: number): number => {
  const last = pts.length / 2 - 2,
    /** How far along segment `n` the point lies, past its end, and off its line, m. */
    on = (n: number) => {
      const ax = pts[2 * n]!,
        ay = pts[2 * n + 1]!,
        dx = pts[2 * n + 2]! - ax,
        dy = pts[2 * n + 3]! - ay,
        l = Ops.hypot(dx, dy),
        along = ((x - ax) * dx + (y - ay) * dy) / l
      return { along, past: along - l, off: Math.abs((y - ay) * dx - (x - ax) * dy) / l }
    },
    { along, past, off } = on(k)
  let depth = w / 2 - off
  if (k === 0) depth = Math.min(depth, along)
  else if (along < 0) return -Infinity
  if (k === last) return Math.min(depth, -past)
  if (past < 0) return depth
  const next = on(k + 1)
  return next.along < 0 ? Math.min(depth, w / 2 - next.off) : -Infinity
}
