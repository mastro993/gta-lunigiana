import { MASINI_STEP, masiniPoint } from "../sim/map/cesena-access.ts"
import { MAP } from "../sim/map/index.ts"
import type { Piece } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { PALETTE } from "./palette.ts"

type PlanPoint = readonly [number, number]
type Profile = readonly [height: number, scale: number, color: number]

const STONE = 0xe0d4b8,
  SHADOW = 0x9e8d70,
  MARBLE = 0x85584e
const circle = (count: number, phase = 0): Array<PlanPoint> =>
  Array.from({ length: count }, (_, i) => {
    const angle = phase + (i * 2 * Math.PI) / count
    return [Math.cos(angle), Math.sin(angle)]
  })

const ROUND = circle(12),
  SQUARE = circle(4, Math.PI / 4),
  OCTAGON = circle(8, Math.PI / 8)

/** Cesena's Mannerist fountain: three steps, a water-filled basin, and a carved central body. */
export const fontanaMasini = (): Array<Piece> => {
  const site = MAP.pois.find((p) => p.id === -354608075 && p.kind === "landmark=site")
  if (site === undefined) return []
  const { x, y } = site
  return [
    {
      pts: [x, y],
      draw: (at) => {
        const { solid } = at(x, y),
          ground = terrainY(x, y)
        const p = (u: number, v: number, h: number) => {
          const [a, b] = masiniPoint(x, y, u, v)
          return [a, ground + h, -b] as const
        }
        const profile = (
          ring: ReadonlyArray<PlanPoint>,
          layers: ReadonlyArray<Profile>,
          u = 0,
          v = 0,
          cap = true,
        ) => {
          const point = ([a, b]: PlanPoint, [h, r]: Profile) => p(u + a * r, v + b * r, h)
          for (let k = 1; k < layers.length; k++) {
            const low = layers[k - 1]!,
              high = layers[k]!
            for (let i = 0; i < ring.length; i++) {
              const a = ring[i]!,
                b = ring[(i + 1) % ring.length]!
              solid.quad(point(a, low), point(b, low), point(b, high), point(a, high), high[2])
            }
          }
          if (!cap) return
          const last = layers.at(-1)!
          const center = p(u, v, last[0])
          for (let i = 0; i < ring.length; i++) {
            const a = point(ring[i]!, last),
              b = point(ring[(i + 1) % ring.length]!, last)
            solid.tri(...center, ...a, ...b, last[2])
          }
        }

        profile(
          MASINI_STEP,
          [
            [-0.28, 1, SHADOW],
            [0.14, 1, SHADOW],
            [0.14, 0.96, STONE],
            [0.28, 0.96, SHADOW],
            [0.28, 0.92, STONE],
            [0.42, 0.92, SHADOW],
            [0.42, 0.87, STONE],
            [0.52, 0.87, SHADOW],
            [0.76, 0.85, MARBLE],
            [0.87, 0.88, STONE],
            [1.01, 0.88, STONE],
            [1.01, 0.81, STONE],
            [0.72, 0.81, SHADOW],
            [0.72, 0.01, PALETTE.waterShallow],
          ],
          0,
          0,
          false,
        )

        profile(SQUARE, [
          [0.64, 1.53, SHADOW],
          [0.88, 1.53, STONE],
          [1.04, 1.37, STONE],
          [2.41, 1.21, STONE],
          [2.55, 1.43, SHADOW],
          [2.71, 1.38, STONE],
          [2.92, 0.9, STONE],
          [3.09, 0.78, SHADOW],
        ])
        for (let side = 0; side < 4; side++) {
          const turn = (side * Math.PI) / 2,
            a = Math.cos(turn),
            b = Math.sin(turn)
          // Paired pilasters and a projecting shield on each face.
          for (const offset of [-0.55, 0.55])
            profile(
              SQUARE,
              [
                [1.03, 0.19, STONE],
                [2.57, 0.16, STONE],
              ],
              a * 0.91 - b * offset,
              b * 0.91 + a * offset,
            )
          profile(
            SQUARE,
            [
              [1.64, 0.07, MARBLE],
              [1.89, 0.39, MARBLE],
              [2.19, 0.39, MARBLE],
            ],
            a * 0.9,
            b * 0.9,
          )

          // The four corner volutes carry tritons, picked out as small silhouettes with horns.
          const u = (a - b) * 0.99,
            v = (a + b) * 0.99
          profile(
            OCTAGON,
            [
              [0.69, 0.39, SHADOW],
              [1.24, 0.37, STONE],
              [2.27, 0.21, STONE],
              [2.4, 0.38, STONE],
            ],
            u,
            v,
          )
          profile(
            OCTAGON,
            [
              [2.34, 0.26, SHADOW],
              [2.61, 0.29, STONE],
              [2.94, 0.22, STONE],
              [3.01, 0.12, STONE],
            ],
            u,
            v,
          )
          profile(
            OCTAGON,
            [
              [2.91, 0.15, SHADOW],
              [3.15, 0.18, STONE],
              [3.26, 0.1, STONE],
            ],
            u,
            v,
          )
          profile(
            OCTAGON,
            [
              [2.85, 0.12, SHADOW],
              [3.09, 0.17, STONE],
            ],
            u * 1.23,
            v * 1.23,
          )
        }
        // Two superposed bowls and the pinecone finial.
        profile(
          ROUND,
          [
            [2.94, 0.35, SHADOW],
            [3.13, 0.34, STONE],
            [3.29, 0.79, STONE],
            [3.41, 0.87, STONE],
            [3.41, 0.74, STONE],
            [3.31, 0.62, SHADOW],
            [3.31, 0.01, PALETTE.waterShallow],
          ],
          0,
          0,
          false,
        )
        profile(
          ROUND,
          [
            [3.3, 0.27, SHADOW],
            [3.59, 0.23, STONE],
            [3.72, 0.53, STONE],
            [3.82, 0.57, STONE],
            [3.82, 0.46, STONE],
            [3.75, 0.4, SHADOW],
            [3.75, 0.01, PALETTE.waterShallow],
          ],
          0,
          0,
          false,
        )
        profile(OCTAGON, [
          [3.74, 0.16, STONE],
          [3.92, 0.22, STONE],
          [4.16, 0.14, SHADOW],
          [4.27, 0.03, STONE],
        ])
      },
    },
  ]
}
