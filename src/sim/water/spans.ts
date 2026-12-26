/**
 * What of a point or a segment lies inside a river polygon, as `inRings` and `insideSpans`
 * (src/sim/collide.ts) answer to the bit, reading only the outline's edges in its bands of y
 * (`edgesAcross`, the play area's index): a river polygon lies whole in every tile it comes near,
 * the Magra's with 1,632 vertices on its outline.
 *
 * @module water/spans
 */
import { edgesAcross, type Rings } from "../map/outline.ts"

/** An edge this far (m) off a segment's y range is not read: past any rounding in where the two cross. */
const CLEAR = 1

/** Whether (x, y) is inside `rings`, even-odd over them all: one band of y, so each edge once; the others do not cross its row. */
export const holds = (rings: Rings, x: number, y: number): boolean => {
  let inside = false
  for (const ring of rings)
    edgesAcross(ring, y, y, (i) => {
      const j = i === 0 ? ring.length / 2 - 1 : i - 1,
        xi = ring[2 * i]!,
        yi = ring[2 * i + 1]!,
        xj = ring[2 * j]!,
        yj = ring[2 * j + 1]!
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside
    })
  return inside
}

/**
 * The parts of a segment a→b inside flat `rings` (even-odd over them all), as shares along it from
 * a, in order: cut where it crosses their edges, each part kept whose middle lies inside and that
 * is `shortest` m long at least. The sums are `insideSpans`' (src/sim/collide.ts), in its order.
 */
export const bandedSpans =
  (rings: Rings, shortest: number) =>
  (ax: number, ay: number, bx: number, by: number): Array<readonly [number, number]> => {
    const rx = bx - ax,
      ry = by - ay,
      cuts = [0, 1]
    for (const ring of rings)
      edgesAcross(ring, Math.min(ay, by) - CLEAR, Math.max(ay, by) + CLEAR, (i) => {
        const j = i === 0 ? ring.length / 2 - 1 : i - 1,
          cx = ring[2 * j]!,
          cy = ring[2 * j + 1]!,
          sx = ring[2 * i]! - cx,
          sy = ring[2 * i + 1]! - cy,
          den = rx * sy - ry * sx,
          qx = cx - ax,
          qy = cy - ay,
          t = (qx * sy - qy * sx) / den,
          u = (qx * ry - qy * rx) / den
        // An edge given once a band cuts at the same share again: no part lies between.
        if (den !== 0 && t > 0 && t < 1 && u >= 0 && u <= 1) cuts.push(t)
      })
    cuts.sort((p, q) => p - q)
    const out: Array<readonly [number, number]> = [],
      length2 = rx * rx + ry * ry
    for (let n = 0; n + 1 < cuts.length; n++) {
      const t0 = cuts[n]!,
        t1 = cuts[n + 1]!,
        t = (t0 + t1) / 2
      if (
        t1 > t0 &&
        (t1 - t0) * (t1 - t0) * length2 >= shortest * shortest &&
        holds(rings, ax + rx * t, ay + ry * t)
      )
        out.push([t0, t1])
    }
    return out
  }
