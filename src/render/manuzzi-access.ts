import { MANUZZI_ACCESS, manuzziFencePoint, manuzziFenceRuns } from "../sim/map/cesena-access.ts"
import { MAP } from "../sim/map/index.ts"
import { drape } from "./drape.ts"
import { boxOver, type Piece } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { prism } from "./ribbons.ts"

const STEEL = 0x707b7f,
  MESH = 0x687275,
  CONCRETE = 0xaaa79c,
  PAVING = 0x858480,
  GATE = 0x4e5e62

/** Street-side spectator fences, gate frames and hardstanding, without a fence round the pitch. */
export const manuzziAccessPieces = (): Array<Piece> => {
  if (!MAP.pois.some((p) => p.id === -124108183 && p.kind === "landmark=site")) return []
  const pieces: Array<Piece> = []
  for (const side of MANUZZI_ACCESS) {
    const p = (s: number, t = 0) => manuzziFencePoint(side, s, t)
    for (const [from, to] of manuzziFenceRuns(side)) {
      const count = Math.ceil((to - from) / 2.7)
      for (let i = 0; i < count; i++) {
        const a = from + ((to - from) * i) / count,
          b = from + ((to - from) * (i + 1)) / count,
          [x, y] = p((a + b) / 2)
        pieces.push({
          pts: [x, y],
          draw: (at) => {
            const { solid } = at(x, y)
            const rail = (
              s: number,
              t: number,
              width: number,
              bottom: number,
              top: number,
              hex: number,
            ) => {
              const [ax, ay] = p(s),
                [bx, by] = p(t)
              prism(
                solid,
                ax,
                ay,
                terrainY(ax, ay),
                bx,
                by,
                terrainY(bx, by),
                0,
                width,
                bottom,
                top,
                hex,
              )
            }
            const post = (s: number) => {
              rail(s - 0.15, s + 0.15, 0.31, -0.12, 0.12, CONCRETE)
              rail(s - 0.057, s + 0.057, 0.114, 0.04, 2.35, STEEL)
            }
            post(a)
            if (i === count - 1) post(b)
            for (const h of [0.15, 1.15, 2.22]) rail(a, b, 0.054, h, h + 0.06, STEEL)
            for (let wire = 1; wire <= 12; wire++) {
              const s = a + ((b - a) * wire) / 13
              rail(s - 0.014, s + 0.014, 0.023, 0.16, 2.24, MESH)
            }
            for (const h of [0.36, 0.63, 0.9, 1.4, 1.67, 1.94])
              rail(a, b, 0.028, h, h + 0.024, MESH)
          },
        })
      }
    }

    const a = side.gate - side.width / 2,
      b = side.gate + side.width / 2
    const center = p(side.gate)
    const paving = (from: number, to: number, outside: number, inside: number, hex: number) => {
      const ring = [p(from, outside), p(to, outside), p(to, inside), p(from, inside)]
      const [x, y] = p((from + to) / 2, (outside + inside) / 2)
      pieces.push({
        pts: [x, y],
        reads: boxOver(ring.flat()),
        draw: (at) => {
          const { decal } = at(x, y)
          const corners = ring.map(([x, y]) => [x, y, 0] as const)
          const [a, b, c, d] = side.end === side.cross < 0 ? corners : corners.toReversed()
          const on = (x: number, y: number) => terrainY(x, y) + 0.021
          drape(decal, a!, b!, c!, on, hex)
          drape(decal, a!, c!, d!, on, hex)
        },
      })
    }
    // The frontage strip joins each gate to the side's circulation path without spanning a road.
    const concourse = side.end ? 8.3 : side.cross < 0 ? 11.6 : 6.4
    for (let start: number = side.from; start < side.to; start += 8)
      paving(start, Math.min(start + 8, side.to), 0.35, concourse, PAVING)
    paving(a, b, side.end && side.cross < 0 ? -25 : -8, 0.35, CONCRETE)

    pieces.push({
      pts: center,
      draw: (at) => {
        const { solid } = at(...center)
        const [ax, ay] = p(a),
          [bx, by] = p(b)
        const ground = Math.max(terrainY(ax, ay), terrainY(bx, by))
        const canopy = !side.end && side.cross < 0
        prism(solid, ax, ay, ground, bx, by, ground, 0, canopy ? 2.25 : 0.15, 3.05, 3.23, GATE)
        if (canopy) prism(solid, ax, ay, ground, bx, by, ground, 0, 2.33, 3.23, 3.35, 0xb9ae60)
        for (const [s, x, y] of [
          [a, ax, ay],
          [b, bx, by],
        ] as const) {
          const [u, v] = p(s - 0.085),
            [w, z] = p(s + 0.085)
          prism(
            solid,
            u,
            v,
            terrainY(x, y),
            w,
            z,
            terrainY(x, y),
            0,
            0.17,
            -0.1,
            ground - terrainY(x, y) + 3.05,
            GATE,
          )
        }
      },
    })
  }
  return pieces
}
