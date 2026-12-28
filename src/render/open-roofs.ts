import { ShapeUtils, Vector2 } from "three"

import type { Area } from "../sim/map/index.ts"
import { boxOver, type Piece } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { PALETTE } from "./palette.ts"
import { prism } from "./ribbons.ts"

/** An open roof at its surveyed elevation: its top and underside, with no walls. */
export const openRoofPiece = ({ name, level, rings }: Area): Piece => {
  const [outer, ...holes] = rings.map((ring) =>
    Array.from({ length: ring.length / 2 }, (_, k) => new Vector2(ring[2 * k], ring[2 * k + 1])),
  )
  if (outer === undefined || level === undefined || !Number.isFinite(level))
    throw new Error(`open roof ${name ?? "(unnamed)"} needs an outline and survey elevation`)
  const points = [outer, ...holes].flat(),
    faces = ShapeUtils.triangulateShape(outer, holes),
    height = yOf(level),
    manuzzi = name === "Orogel Stadium Dino Manuzzi",
    roofColor = manuzzi ? 0xb0b3b0 : PALETTE.canopyGrey
  return {
    pts: boxOver(rings[0]!),
    draw: (at) => {
      for (const [i, j, k] of faces) {
        const a = points[i!]!,
          b = points[j!]!,
          c = points[k!]!,
          { solid } = at((a.x + b.x + c.x) / 3, (a.y + b.y + c.y) / 3)
        solid.tri(a.x, height, -a.y, b.x, height, -b.y, c.x, height, -c.y, roofColor)
        solid.tri(a.x, height, -a.y, c.x, height, -c.y, b.x, height, -b.y, PALETTE.canopyGrey)
      }
      if (manuzzi) {
        for (const [k, a] of outer.entries()) {
          const b = outer[(k + 1) % outer.length]!
          const { solid } = at((a.x + b.x) / 2, (a.y + b.y) / 2)
          prism(solid, a.x, a.y, height, b.x, b.y, height, 0, 0.18, -0.46, 0, 0x9ca5a5)
        }
      }
    },
  }
}
