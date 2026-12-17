// Keeps the terrain mesh off the carriageways of the roads at grade (issue #211): after a window's
// claims are written, each node that is a corner of a triangle a carriageway runs over is cut down to
// the road's level there, where the claims' cores left it standing over it.
import { segDist2 } from "./geometry.ts"
import type { Claim } from "./grid-claims.ts"
import { forNodesNear, type Grid } from "./terrain.ts"

/** Whether the claim writes the node at (x, y): where its `ahead` and `writes` say. */
export const writesAt = (c: Claim, x: number, y: number): boolean =>
  c.ahead === undefined
    ? (c.writes?.(x, y) ?? true)
    : (x - c.ahead[0]) * c.ahead[2] + (y - c.ahead[1]) * c.ahead[3] >= 0 ||
      (c.writes?.(x, y) ?? false)

/** The most (m) a node may stand over the road's level before the cap cuts it: half the map's 0.1 m rounding. */
const HELD = 0.05

/** Whether segments a-b and c-d cross (touching counts), by their orientations. */
const crosses = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean => {
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) =>
    Math.sign((qx - px) * (ry - py) - (qy - py) * (rx - px))
  return (
    side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) <= 0 &&
    side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) <= 0
  )
}

/** Whether point (px, py) lies inside the triangle whose corners are the flat list `t`. */
const inside = (px: number, py: number, t: ReadonlyArray<number>): boolean => {
  const s = (i: number, j: number) =>
    (t[2 * j]! - t[2 * i]!) * (py - t[2 * i + 1]!) -
    (t[2 * j + 1]! - t[2 * i + 1]!) * (px - t[2 * i]!)
  const [a, b, c] = [s(0, 1), s(1, 2), s(2, 0)]
  return (a >= 0 && b >= 0 && c >= 0) || (a <= 0 && b <= 0 && c <= 0)
}

/** Whether the triangle `t` (a flat list of its corners) lies within `r` of segment a-b: the carriageway's capsule runs over it. */
const near = (
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
  t: ReadonlyArray<number>,
): boolean => {
  if (inside(ax, ay, t) || inside(bx, by, t)) return true
  const r2 = r * r
  for (let i = 0; i < 3; i++) {
    const cx = t[2 * i]!,
      cy = t[2 * i + 1]!,
      dx = t[2 * ((i + 1) % 3)]!,
      dy = t[2 * ((i + 1) % 3) + 1]!
    if (
      crosses(ax, ay, bx, by, cx, cy, dx, dy) ||
      segDist2(cx, cy, ax, ay, bx, by).d2 <= r2 ||
      segDist2(ax, ay, cx, cy, dx, dy).d2 <= r2 ||
      segDist2(bx, by, cx, cy, dx, dy).d2 <= r2
    )
      return true
  }
  return false
}

/**
 * Whether node (x, y) of a grid of `s` m cells is a corner of a mesh triangle (each cell split
 * along its south-west to north-east diagonal, as the game draws it) within `r` m of segment a-b.
 */
export const touches = (
  x: number,
  y: number,
  s: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number,
): boolean => {
  // The node's six triangles: south-west and north-east corner of a cell in both of its, south-east
  // and north-west in one.
  const o = [
    [x, y, x + s, y, x + s, y + s],
    [x, y, x + s, y + s, x, y + s],
    [x - s, y, x, y, x, y + s],
    [x, y - s, x + s, y, x, y],
    [x - s, y - s, x, y - s, x, y],
    [x - s, y - s, x, y, x - s, y],
  ]
  return o.some((t) => near(ax, ay, bx, by, r, t))
}

/**
 * Cuts the nodes of window `g` that are corners of a triangle a carriageway of a claim with `clear`
 * (the carriageway's reach, m, by segment) runs over down to the road's level at their projection,
 * where they stand over it: only nodes no core owns (`owner` 255) and no water protects, and none
 * of a segment the claim skips or a node it does not write. Run after every claim, so the order of
 * the claims moves no node, and it only lowers: a stream's bed carved after it still carves.
 */
export const capBanks = (
  g: Grid,
  claims: ReadonlyArray<Claim>,
  owner: Uint8Array,
  protect: Uint8Array,
): void => {
  const caps = new Map<number, number>()
  for (const c of claims) {
    if (c.clear === undefined) continue
    const { p } = c
    for (let k = 0; k + 1 < p.z.length; k++) {
      if (c.skip[k] === 1) continue
      const r = c.clear[k]!,
        ax = p.x[k]!,
        ay = p.y[k]!,
        bx = p.x[k + 1]!,
        by = p.y[k + 1]!
      forNodesNear(g, ax, ay, bx, by, r + g.cell * Math.SQRT2, (n, _d, t, x, y) => {
        if (owner[n] !== 255 || protect[n] === 1 || !writesAt(c, x, y)) return
        if (!touches(x, y, g.cell, ax, ay, bx, by, r)) return
        const z = p.z[k]! + (p.z[k + 1]! - p.z[k]!) * t
        if (z < (caps.get(n) ?? Infinity)) caps.set(n, z)
      })
    }
  }
  for (const [n, z] of caps) if (g.z[n]! > z + HELD) g.z[n] = z
}
