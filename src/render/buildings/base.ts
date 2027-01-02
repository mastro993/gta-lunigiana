/**
 * The top of a building's base: what the see-through cut leaves of a house that hides the player
 * (`BASE` in `render/see-through`), closed like the cut walls of the earth section, so the place
 * of the house still reads. The cut paints it concrete (`CUT_BASE` in `render/sky/surface-cut`); while the house is whole its walls and roof hide it.
 *
 * @module render/buildings/base
 */
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { BASE } from "../see-through.ts"
import { footprintOf, type Point, upward } from "./roof-mesh.ts"

/** A triangle is split where the ground stands this much over the line between its corners, m: under BASE, or the ground would show through. */
const BUMP = 0.25
/** A triangle under this is never split, m²: a terrace's step stays a step however small the triangles over it. */
const SMALLEST = 1

/** The point of the base's top at map (x, y). */
const topAt = (x: number, y: number): Point => [x, terrainY(x, y) + BASE, -y]

/** The point of the base's top over the middle of a–b. */
const between = (a: Point, b: Point): Point => topAt((a[0] + b[0]) / 2, -(a[2] + b[2]) / 2)

/** The triangle a-b-c of the base's top, split at the middle of the edge the ground bulges most over, if it does. */
const drape = (tris: Triangles, a: Point, b: Point, c: Point): void => {
  const area = Math.abs((b[0] - a[0]) * (c[2] - a[2]) - (c[0] - a[0]) * (b[2] - a[2])) / 2,
    sides = [
      [a, b, c],
      [b, c, a],
      [c, a, b],
    ] as const
  const [most] = sides
    .map(([p, q, far]) => {
      const mid = between(p, q)
      return { p, q, far, mid, bump: mid[1] - (p[1] + q[1]) / 2 }
    })
    .sort((one, other) => other.bump - one.bump)
  if (area < SMALLEST || most!.bump <= BUMP) return upward(tris, a, b, c, PALETTE.baseConcrete)
  const { p, q, far, mid } = most!
  drape(tris, p, mid, far)
  drape(tris, mid, q, far)
}

/** Draws the top of `b`'s base, BASE m over the ground at its walls' corners and over what bulges between them. */
export const drawBase = (tris: Triangles, b: Building): void => {
  for (const [p, q, r] of footprintOf(b))
    drape(tris, topAt(p.x, p.y), topAt(q.x, q.y), topAt(r.x, r.y))
}
