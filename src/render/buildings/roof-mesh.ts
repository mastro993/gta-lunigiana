/**
 * A roof drawn (`roofs.ts` says which): its slopes or its floor as triangles that look up, and the
 * gables no wall of the building stands under.
 *
 * @module render/buildings/roof-mesh
 */
import { ShapeUtils, Vector2 } from "three"

import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { type Roof, riseAt, TUCK, type Wing } from "./roofs.ts"
import type { Corner3 } from "./skeleton-roof.ts"

const UP = [0, 1, 0] as const
/** A point in three space. */
export type Point = readonly [number, number, number]

/** The triangle a-b-c, its front up; a sliver that covers no ground is left out. */
export const upward = (tris: Triangles, a: Point, b: Point, c: Point, hex: number): void => {
  const up = (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2])
  if (Math.abs(up) < 1e-3) return
  if (up > 0) tris.tri(...a, ...b, ...c, hex)
  else tris.tri(...a, ...c, ...b, hex)
}

/** The footprint of `b`, its holes left out, cut into triangles between its corners (map frame). */
export const footprintOf = (b: Building): Array<readonly [Vector2, Vector2, Vector2]> => {
  const rings = [b.outer, ...(b.holes ?? [])].map((ring) => {
      const points: Array<Vector2> = []
      for (let k = 0; k < ring.length; k += 2) points.push(new Vector2(ring[k], ring[k + 1]))
      return points
    }),
    [outer, ...holes] = rings as [Array<Vector2>, ...Array<Array<Vector2>>],
    corners = rings.flat()
  return ShapeUtils.triangulateShape(outer, holes).map(
    ([i, j, k]) => [corners[i!]!, corners[j!]!, corners[k!]!] as const,
  )
}

/** The footprint of `b` as triangles looking up, each corner at render y `h(x, y)`. */
const overFootprint = (
  tris: Triangles,
  b: Building,
  h: (x: number, y: number) => number,
  hex: number,
): void => {
  const point = ({ x, y }: Vector2): Point => [x, h(x, y), -y]
  for (const [p, q, r] of footprintOf(b)) upward(tris, point(p), point(q), point(r), hex)
}

/** The flat polygon `facet` as triangles looking up, its eaves at render y `eave`. */
const drawFacet = (tris: Triangles, facet: ReadonlyArray<Corner3>, eave: number, hex: number) => {
  const corners = facet.map(([x, y, h]): Point => [x, eave + h, -y])
  for (const [i, j, k] of ShapeUtils.triangulateShape(
    facet.map(([x, y]) => new Vector2(x, y)),
    [],
  ))
    upward(tris, corners[i!]!, corners[j!]!, corners[k!]!, hex)
}

/** The point `u` m along `wing` from its centre, `v` m to the left of its ridge and `rise` m over its eaves at render y `eave`, in three space. */
export const onWing =
  ({ cx, cy, ux, uy }: Wing, eave: number) =>
  (u: number, v: number, rise: number): Point => [
    cx + ux * u - uy * v,
    eave + rise,
    -(cy + uy * u + ux * v),
  ]

/** `wing`'s slopes in the colour `hex`, their eaves at render y `eave`, and its gables in the colour `wall` where it closes its own. */
const drawWing = (tris: Triangles, wing: Wing, eave: number, hex: number, wall?: number): void => {
  const { l, w, pitch, ends, out } = wing,
    p = onWing(wing, eave)
  /** The eave's corner by end `e` (0 at −u, 1 at +u) on side `s` (0 at −v, 1 at +v). */
  const corner = (e: 0 | 1, s: 0 | 1): Point => {
    const end = ends[e],
      over = end === "hip" ? Math.min(out[e], out[2 + s]!) : out[2 + s]!,
      // A joined slope meets the other wing's along the valley, which leaves its walls at the corner.
      past = end === "hip" ? over : end === "joined" ? -over : out[e]
    return p((e === 0 ? -1 : 1) * (l + past), (s === 0 ? -1 : 1) * (w + over), -over * pitch)
  }
  const ridge = (e: 0 | 1): Point => {
    const past = ends[e] === "hip" ? -w : ends[e] === "joined" ? w : out[e]
    return p((e === 0 ? -1 : 1) * (l + past), 0, w * pitch)
  }
  const r0 = ridge(0),
    r1 = ridge(1),
    // Hipped both ways over a square, the slopes meet at a point.
    peaked = Math.hypot(r1[0] - r0[0], r1[2] - r0[2]) < 1e-3
  for (const s of [0, 1] as const)
    if (peaked) upward(tris, corner(0, s), corner(1, s), r0, hex)
    else tris.face(corner(0, s), corner(1, s), r1, r0, UP, hex)
  for (const e of [0, 1] as const) {
    const way = e === 0 ? -1 : 1
    if (ends[e] === "hip") upward(tris, corner(e, 0), corner(e, 1), e === 0 ? r0 : r1, hex)
    // Seen from past the end, −v to +v runs left to right at +u and right to left at −u.
    else if (ends[e] === "gable" && wall !== undefined)
      tris.tri(
        ...p(way * l, -way * w, 0),
        ...p(way * l, way * w, 0),
        ...p(way * l, 0, w * pitch),
        wall,
      )
  }
}

/** `roof` over `b` with its eaves at render y `eave`, in the colour `hex`; `wall` is its walls'. */
export const drawRoof = (
  tris: Triangles,
  b: Building,
  roof: Roof,
  eave: number,
  hex: number,
  wall: number,
): void => {
  if (roof.form === "flat") overFootprint(tris, b, () => eave + roof.floor, hex)
  else if (roof.form === "pyramid") {
    const ring = b.outer,
      top: Point = [roof.x, eave + roof.rise, -roof.y]
    // Each eave stands `out` m past its corner, on the line from the peak down through it.
    const foot = (k: number): Point => {
      const dx = ring[k]! - roof.x,
        dy = ring[k + 1]! - roof.y,
        past = roof.out / Math.hypot(dx, dy)
      return [ring[k]! + dx * past, eave - roof.rise * past, -(ring[k + 1]! + dy * past)]
    }
    for (let k = 0; k < ring.length; k += 2)
      upward(tris, foot(k), foot((k + 2) % ring.length), top, hex)
  } else if (roof.form === "shed") {
    const { over } = roof
    if (over === undefined) overFootprint(tris, b, (x, y) => eave + riseAt(roof, x, y), hex)
    else {
      const { cx, cy, ux, uy, l, w, out } = over
      const at = (u: number, v: number): Point => {
        const x = cx + ux * u - uy * v,
          y = cy + uy * u + ux * v
        return [x, eave + riseAt(roof, x, y), -y]
      }
      tris.face(
        at(-l - out[0], -w - out[2]),
        at(l + out[1], -w - out[2]),
        at(l + out[1], w + out[3]),
        at(-l - out[0], w + out[3]),
        UP,
        hex,
      )
    }
  } else if (roof.form === "skeleton")
    for (const facet of roof.facets) drawFacet(tris, facet, eave, hex)
  else {
    // Wings squared off leave a strip along a skewed wall bare: the wall's own top closes it, under the eaves or level with a gable's foot.
    if (roof.split) overFootprint(tris, b, () => eave - TUCK, wall)
    for (const wing of roof.wings) drawWing(tris, wing, eave, hex, roof.split ? wall : undefined)
  }
}
