/**
 * Places along a flat line (x, y pairs), by metres down it: where a point lies on it, the point
 * beside it there, and which of its segments run near some points. The lane fit reads a road's
 * grade by them (`./lanes.ts`).
 *
 * @module along-line
 */
import { segDist2 } from "./collide.ts"

/** How far along the flat line `pts` its point nearest (x, y) lies, m. */
export const placeOn = (pts: ReadonlyArray<number>, x: number, y: number): number => {
  let best = Infinity,
    place = 0
  for (let k = 0, s = 0; k + 3 < pts.length; k += 2) {
    const { d2, t } = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!),
      length = Math.sqrt((pts[k + 2]! - pts[k]!) ** 2 + (pts[k + 3]! - pts[k + 1]!) ** 2)
    if (d2 < best) [best, place] = [d2, s + length * t]
    s += length
  }
  return place
}

/** The lengths of the flat line `pts`' segments, m. */
export const lengthsOf = (pts: ReadonlyArray<number>): Float64Array => {
  const lengths = new Float64Array(pts.length / 2 - 1)
  for (let k = 0; k < lengths.length; k++) {
    const dx = pts[2 * k + 2]! - pts[2 * k]!,
      dy = pts[2 * k + 3]! - pts[2 * k + 1]!
    lengths[k] = Math.sqrt(dx * dx + dy * dy)
  }
  return lengths
}

/** The point `along` m down the flat line `pts`, its segments `lengths` long, held to its ends, and `right` m to the right of the line there. */
export const pointBeside = (
  pts: ReadonlyArray<number>,
  lengths: Float64Array,
  along: number,
  right: number,
) => {
  let left = Math.max(0, along),
    on = -1
  for (let k = 0; k < lengths.length; k++) {
    if (lengths[k] === 0) continue
    if (on >= 0) left -= lengths[on]!
    on = k
    if (left <= lengths[k]!) break
  }
  if (on < 0) return { x: pts[0]!, y: pts[1]! }
  const length = lengths[on]!,
    dx = pts[2 * on + 2]! - pts[2 * on]!,
    dy = pts[2 * on + 3]! - pts[2 * on + 1]!,
    down = Math.min(left, length)
  return {
    x: pts[2 * on]! + (dx * down + dy * right) / length,
    y: pts[2 * on + 1]! + (dy * down - dx * right) / length,
  }
}

/** The segments of the flat line `pts`, by index, whose boxes come within `reach` m of the box round `points`. */
export const segmentsNear = (
  pts: ReadonlyArray<number>,
  points: ReadonlyArray<{ readonly x: number; readonly y: number }>,
  reach: number,
): ReadonlyArray<number> => {
  let x0 = Infinity,
    y0 = Infinity,
    x1 = -Infinity,
    y1 = -Infinity
  for (const { x, y } of points) {
    x0 = Math.min(x0, x - reach)
    y0 = Math.min(y0, y - reach)
    x1 = Math.max(x1, x + reach)
    y1 = Math.max(y1, y + reach)
  }
  const near: Array<number> = []
  for (let k = 0; 2 * k + 3 < pts.length; k++) {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      bx = pts[2 * k + 2]!,
      by = pts[2 * k + 3]!
    if (Math.max(ax, bx) < x0 || Math.min(ax, bx) > x1) continue
    if (Math.max(ay, by) < y0 || Math.min(ay, by) > y1) continue
    near.push(k)
  }
  return near
}
