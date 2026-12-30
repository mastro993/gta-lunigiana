import type { Road } from "../sim/map/index.ts"
import type { Piece } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { prism } from "./ribbons.ts"

const STONE = 0xb6a48a,
  BRICK = 0x8c5841,
  CAP = 0xcbbda7

// Published dimensions of Ponte Clemente (Il Romagnolo). The OSM way also carries
// the short runouts at both ends; only the 111.2 m masonry body gets arches.
const BODY = 111.2,
  WIDTH = 8.1,
  SPANS = [22.6, 24.8, 22.6] as const
const PIER = 7.5,
  SPRING_BELOW_DECK = 8.3,
  LOWERED_ARCH_RISE = 5.7,
  FOUNDATION_BELOW_DECK = 15.5

/** Cesena's Ponte Vecchio, on the mapped road profile without changing its traffic or collision. */
export const ponteVecchio = (road: Road, lift: number): Piece => {
  const { pts, z } = road
  const distance = [0]
  for (let i = 2; i < pts.length; i += 2)
    distance.push(distance.at(-1)! + Math.hypot(pts[i]! - pts[i - 2]!, pts[i + 1]! - pts[i - 1]!))
  const end = distance.at(-1)!
  if (end < BODY) throw new Error("Ponte Vecchio's mapped deck is shorter than its masonry body")
  const start = (end - BODY) / 2
  let left = start + (BODY - SPANS.reduce((sum, span) => sum + span, 0) - 2 * PIER) / 2
  const arches = SPANS.map((span) => {
    const arc = { from: left, to: left + span, span }
    left = arc.to + PIER
    return arc
  })
  const breaks = [
    ...new Set([
      ...distance,
      start,
      end - start,
      ...arches.flatMap(({ from, span }) =>
        Array.from({ length: 13 }, (_, i) => from + (span * i) / 12),
      ),
    ]),
  ].sort((a, b) => a - b)
  const line = breaks.map((s) => {
    const i = distance.findIndex((d, k) => k > 0 && s <= d),
      fraction = (s - distance[i - 1]!) / (distance[i]! - distance[i - 1]!),
      mix = (a: number, b: number) => a + (b - a) * fraction
    return {
      x: mix(pts[2 * i - 2]!, pts[2 * i]!),
      y: mix(pts[2 * i - 1]!, pts[2 * i + 1]!),
      h: yOf(mix(z[i - 1]!, z[i]!) + lift),
    }
  })
  return {
    pts: line.flatMap(({ x, y }) => [x, y]),
    draw: (at, k0, k1) => {
      for (let k = k0; k <= k1 && k + 1 < line.length; k++) {
        const a = line[k]!,
          b = line[k + 1]!,
          s0 = breaks[k]!,
          s1 = breaks[k + 1]!,
          middle = (s0 + s1) / 2,
          body = middle >= start && middle <= end - start,
          arc = arches.find(({ from, to }) => middle > from && middle < to),
          sink = at((a.x + b.x) / 2, (a.y + b.y) / 2).solid
        const bottom = (s: number) => {
          if (!body) return -0.9
          if (arc === undefined) return -FOUNDATION_BELOW_DECK
          const half = arc.span / 2,
            rise = LOWERED_ARCH_RISE,
            radius = (half * half + rise * rise) / (2 * rise),
            offset = s - arc.from - half
          return -SPRING_BELOW_DECK + Math.sqrt(radius * radius - offset * offset) - (radius - rise)
        }
        const lowerA = bottom(s0),
          lowerB = bottom(s1)
        if (arc === undefined) {
          prism(sink, a.x, a.y, a.h, b.x, b.y, b.h, 0, WIDTH, lowerA, -0.05, STONE)
        } else {
          prism(sink, a.x, a.y, a.h + lowerA, b.x, b.y, b.h + lowerB, 0, WIDTH, 0, 0.53, BRICK)
          const side = (sign: number) => {
            const length = Math.hypot(b.x - a.x, b.y - a.y),
              dx = (-sign * (b.y - a.y) * WIDTH) / (2 * length),
              dy = (sign * (b.x - a.x) * WIDTH) / (2 * length)
            const face = (p: typeof a, h: number) => [p.x + dx, p.h + h, -(p.y + dy)] as const
            sink.face(
              face(a, lowerA + 0.53),
              face(b, lowerB + 0.53),
              face(b, -0.05),
              face(a, -0.05),
              [dx, 0, -dy],
              STONE,
            )
          }
          side(-1)
          side(1)
          prism(sink, a.x, a.y, a.h, b.x, b.y, b.h, 0, WIDTH, -0.85, -0.05, STONE)
        }
        for (const sign of [-1, 1]) {
          const offset = sign * (WIDTH / 2 - 0.22)
          prism(sink, a.x, a.y, a.h, b.x, b.y, b.h, offset, 0.44, -0.05, 0.84, STONE)
          prism(sink, a.x, a.y, a.h, b.x, b.y, b.h, offset, 0.48, 0.84, 0.98, CAP)
        }
      }
    },
  }
}
