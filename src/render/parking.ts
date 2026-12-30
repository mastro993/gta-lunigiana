import type { Area } from "../sim/map/index.ts"
import { drape } from "./drape.ts"
import { boxOver, type Piece } from "./geometry.ts"
import { terrainY } from "./ground.ts"

/** Whether the map names this as one of the Piazza Aguselli parking areas. */
export const hasParkingMarkings = (area: Area): boolean =>
  area.kind === "parking" && area.name === "Piazza Aguselli"

/** Parking markings for Piazza Aguselli's two surveyed envelopes. The bay divisions are estimates. */
export const parkingPiece = (area: Area): Piece => {
  const ring = area.rings[0]!
  const [x0, y0, x1, y1] = boxOver(ring)
  const strip = x1 - x0 > y1 - y0
  const point = (u: number, v: number) => {
    const [ax, ay, bx, by, cx, cy, dx, dy] = ring
    const blend = (a: number, b: number, c: number, d: number) =>
      (a * (1 - u) + b * u) * (1 - v) + (d * (1 - u) + c * u) * v
    return [blend(ax!, bx!, cx!, dx!), blend(ay!, by!, cy!, dy!), 0] as const
  }
  const center = [(x0 + x1) / 2, (y0 + y1) / 2] as const
  return {
    pts: center,
    reads: [x0, y0, x1, y1],
    draw: (at) => {
      const { decal } = at(...center)
      const on = (x: number, y: number) => terrainY(x, y) + 0.024
      const paint = (u0: number, v0: number, u1: number, v1: number) => {
        const a = point(u0, v0),
          b = point(u1, v0),
          c = point(u1, v1),
          d = point(u0, v1)
        const hex = 0xe9e6d9
        drape(decal, a, b, c, on, hex)
        drape(decal, a, c, d, on, hex)
      }
      if (strip) {
        for (let i = 0; i <= 14; i++) {
          const v = 0.05 + (0.9 * i) / 14
          paint(0.13, v - 0.001, 0.91, v + 0.001)
        }
      } else {
        for (let i = 0; i <= 11; i++) {
          const v = 0.07 + (0.86 * i) / 11
          paint(0.07, v - 0.0017, 0.31, v + 0.0017)
          paint(0.69, v - 0.0017, 0.93, v + 0.0017)
        }
      }
    },
  }
}
