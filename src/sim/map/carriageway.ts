/**
 * A road's carriageway as it is drawn (the roads' ribbons, src/render/ribbons.ts): square at the road's ends, and filling the
 * outside of its bends. What opens a bridge's railing (src/render/railings.ts) and the map's wall for the cars on the same line
 * (src/tools/parapets.ts). Imports no data, so the build can use it before the map exists.
 *
 * @module map/carriageway
 */
import { Ops } from "@typeonce/ritmo-math"

/** A point, map m. */
type Point = readonly [x: number, y: number]

/** How far off its segment the farthest corner of a carriageway lies, in halves of its width: a bend's filled corner, two along and one aside. */
export const FARTHEST = Math.sqrt(5)

/**
 * How far past vertex `k` of the line `pts` (flat x, y) a carriageway `half` m either side of it runs on along its right edge, m,
 * where it bends left there (along its left edge where less than 0): to the corner its ribbon fills on the outside of a bend, as
 * far as the width at most. 0 at an end, where it is square.
 */
const fills = (pts: ReadonlyArray<number>, k: number, half: number): number => {
  if (k === 0 || 2 * k + 2 >= pts.length) return 0
  const px = pts[2 * k]! - pts[2 * k - 2]!,
    py = pts[2 * k + 1]! - pts[2 * k - 1]!,
    qx = pts[2 * k + 2]! - pts[2 * k]!,
    qy = pts[2 * k + 3]! - pts[2 * k + 1]!,
    turn = Ops.atan2(px * qy - py * qx, px * qx + py * qy)
  return half * Math.max(-2, Math.min(2, Ops.tan(turn / 2)))
}

/**
 * The corners of the carriageway along segment `k` of the line `pts` (flat x, y), `half` m either side of it, clockwise round it
 * from its start's left. None along a segment of no length.
 */
export const carriagewayCorners = (
  pts: ReadonlyArray<number>,
  k: number,
  half: number,
): ReadonlyArray<Point> => {
  const ax = pts[2 * k]!,
    ay = pts[2 * k + 1]!,
    dx = pts[2 * k + 2]! - ax,
    dy = pts[2 * k + 3]! - ay,
    l = Ops.hypot(dx, dy)
  if (l === 0) return []
  const ux = dx / l,
    uy = dy / l,
    from = fills(pts, k, half),
    to = fills(pts, k + 1, half),
    /** The point `along` m along the segment and `off` m to its left. */
    at = (along: number, off: number): Point => [
      ax + ux * along - uy * off,
      ay + uy * along + ux * off,
    ]
  return [
    at(Math.min(0, from), half),
    at(l + Math.max(0, -to), half),
    at(l + Math.max(0, to), -half),
    at(Math.min(0, -from), -half),
  ]
}

/** Whether (x, y) lies on the carriageway with `corners` (`carriagewayCorners`), its edge left out. */
export const onCarriageway = (corners: ReadonlyArray<Point>, x: number, y: number): boolean =>
  corners.length > 0 &&
  corners.every(([ax, ay], n) => {
    const [bx, by] = corners[(n + 1) % corners.length]!
    return (bx - ax) * (y - ay) < (by - ay) * (x - ax)
  })
