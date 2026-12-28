import {
  MANUZZI_AXIS,
  MANUZZI_JOINS,
  MANUZZI_PITCH,
  MANUZZI_RECESS,
  MANUZZI_STANDS,
  manuzziBays,
  manuzziCorner,
  manuzziPoint as site,
  manuzziSideDepth,
  manuzziStandPoint,
  manuzziTiers,
} from "../sim/map/cesena-access.ts"
import { MAP } from "../sim/map/index.ts"
import type { Piece } from "./geometry.ts"
import { terrainY, yOf } from "./ground.ts"
import { manuzziBenches, manuzziGoals } from "./manuzzi-pitch.ts"
import { manuzziStructurePieces } from "./manuzzi-structure.ts"

const CONCRETE = 0xa39d92,
  RISER = 0x7d7a74,
  IVORY = 0xd7d8d0,
  DARK = 0x383c3c

// The four corners of the pinned OSM pitch establish this frame, in metres across and along.
const [X, Y] = site(0, 0)
const [EAST, NORTH] = MANUZZI_AXIS
const { base: PITCH_Z, halfWidth: HALF_WIDTH, halfLength: HALF_LENGTH } = MANUZZI_PITCH

const FOUNDATION = -1.3,
  STAIR = 0xd8b42f

const lettering = [
  ".### #... .### #... #..# .##.   #... .###",
  "#... #... #... #... ##.# #..#   #... #...",
  "#... ###. .##. ###. #.## ####   ###. #...",
  "#... #... ...# #... #..# #..#   #... #...",
  ".### #### ###. #### #..# #..#   #... .###",
] as const

const seatsOf = (
  across: number,
  row: number,
  column: number,
  tribuna: boolean,
  doubleLower: boolean,
) => {
  if (doubleLower) {
    // The Distinti's black lettering, read from the west grandstand.
    const section = Math.floor((41 - across) / 2)
    return lettering[6 - row]?.[section] === "#" ? DARK : IVORY
  }
  if (tribuna && row < 3) return 0x73949e
  return (row * 11 + column * 7) % 17 < 3 ? DARK : IVORY
}

/**
 * The terraces and floodlight towers below the Manuzzi's surveyed roof outlines. The east stand
 * and both curves have two levels; the older, lower west tribuna is a single stand.
 */
export const manuzziPieces = (): Array<Piece> => {
  if (!MAP.pois.some((p) => p.id === -124108183 && p.kind === "landmark=site")) return []
  const stands: Array<Piece> = []
  const base = yOf(PITCH_Z)
  for (const stand of MANUZZI_STANDS) {
    const { end, sign, first, from, to, back } = stand,
      tribuna = sign === -1 && !end,
      tiers = manuzziTiers(stand)
    const p = (s: number, t: number, h: number) => {
      const [x, y] = manuzziStandPoint(stand, s, t)
      return [x, base + h, -y] as const
    }
    const outward = end
      ? ([-sign * NORTH, 0, -sign * EAST] as const)
      : ([sign * EAST, 0, -sign * NORTH] as const)
    const center = end ? site(0, sign * first) : site(sign * first, 0)
    stands.push({
      pts: center,
      draw: (at) => {
        const { solid } = at(...center)
        let front = first
        let lower = FOUNDATION
        const aisleWidth = 1.35,
          bays = tribuna ? 7 : 9,
          bayWidth = (to - from) / bays
        for (const [tierIndex, tier] of tiers.entries()) {
          if (tier.low > lower)
            solid.face(
              p(from, front, lower),
              p(to, front, lower),
              p(to, front, tier.low),
              p(from, front, tier.low),
              [-outward[0], 0, -outward[2]],
              CONCRETE,
            )
          for (let row = 0; row < tier.rows; row++) {
            const a = front + (tier.run * row) / tier.rows,
              b = front + (tier.run * (row + 1)) / tier.rows,
              h = tier.low + (tier.rise * (row + 1)) / tier.rows,
              low = h - tier.rise / tier.rows
            solid.face(
              p(from, a, low),
              p(to, a, low),
              p(to, a, h),
              p(from, a, h),
              [-outward[0], 0, -outward[2]],
              RISER,
            )
            for (const side of [-1, 1]) {
              const s = side < 0 ? from : to
              const edge = Math.min(b, manuzziSideDepth(stand, side))
              if (edge <= a) continue
              solid.face(
                p(s, a, FOUNDATION),
                p(s, edge, FOUNDATION),
                p(s, edge, h),
                p(s, a, h),
                end ? [side * EAST, 0, -side * NORTH] : [-side * NORTH, 0, -side * EAST],
                CONCRETE,
              )
            }
            for (let bay = 0; bay < bays; bay++) {
              const s = from + bay * bayWidth,
                limit = s + bayWidth,
                aisle = limit - aisleWidth
              solid.face(
                p(s, a, h),
                p(aisle, a, h),
                p(aisle, b, h),
                p(s, b, h),
                [0, 1, 0],
                CONCRETE,
              )
              solid.face(
                p(aisle, a, h),
                p(limit, a, h),
                p(limit, a + 0.16, h),
                p(aisle, a + 0.16, h),
                [0, 1, 0],
                STAIR,
              )
              solid.face(
                p(aisle, a + 0.16, h),
                p(limit, a + 0.16, h),
                p(limit, b, h),
                p(aisle, b, h),
                [0, 1, 0],
                CONCRETE,
              )
              if (tierIndex === tiers.length - 1 && row === tier.rows - 1) continue
              const seats = Math.floor((aisle - s) / 0.51),
                width = (aisle - s) / seats
              for (let k = 0; k < seats; k++) {
                const left = s + width * k + 0.035,
                  right = left + width - 0.07,
                  middle = a + (b - a) * 0.52,
                  rear = b - 0.09,
                  color = seatsOf(
                    (left + right) / 2,
                    row,
                    bay * seats + k,
                    tribuna,
                    !end && !tribuna && tierIndex === 0,
                  )
                solid.face(
                  p(left, middle, h + 0.12),
                  p(right, middle, h + 0.12),
                  p(right, rear, h + 0.12),
                  p(left, rear, h + 0.12),
                  [0, 1, 0],
                  color,
                )
                solid.face(
                  p(left, rear, h),
                  p(right, rear, h),
                  p(right, rear, h + 0.42),
                  p(left, rear, h + 0.42),
                  [-outward[0], 0, -outward[2]],
                  color,
                )
              }
            }
          }
          front += tier.run
          lower = tier.low + tier.rise
        }
        const highest = tiers.at(-1)!
        const height = highest.low + highest.rise
        for (const [bay, { a, b, entrance }] of manuzziBays(stand).entries()) {
          const wall = (
            s: number,
            t: number,
            low: number,
            high: number,
            offset: number,
            color: number,
          ) =>
            solid.face(
              p(s, back + offset, low),
              p(t, back + offset, low),
              p(t, back + offset, high),
              p(s, back + offset, high),
              outward,
              color,
            )
          const color = bay % 2 === 0 ? CONCRETE : RISER
          const { height: lintel, jamb, depth } = MANUZZI_RECESS
          if (entrance) {
            wall(a, b, lintel, height, 0, color)
            wall(a, a + jamb, FOUNDATION, lintel, 0, color)
            wall(b - jamb, b, FOUNDATION, lintel, 0, color)
            wall(a + jamb, b - jamb, FOUNDATION, lintel, -depth, DARK)
            for (const [s, n] of [
              [a + jamb, -1],
              [b - jamb, 1],
            ] as const)
              solid.face(
                p(s, back - depth, FOUNDATION),
                p(s, back, FOUNDATION),
                p(s, back, lintel),
                p(s, back - depth, lintel),
                end ? [n * EAST, 0, -n * NORTH] : [-n * NORTH, 0, -n * EAST],
                color,
              )
          } else wall(a, b, FOUNDATION, height, 0, color)
          if (!tribuna) {
            const mid = (a + b) / 2
            wall(a, b, 3.15, 3.6, 0.06, IVORY)
            wall(a, b, height - 2.45, height - 2.13, 0.06, 0x8c999d)
            solid.quad(
              p(mid - 0.32, back, 3.61),
              p(mid + 0.28, back, 3.61),
              p(b - 0.25, back + 0.34, height),
              p(b - 0.9, back + 0.34, height),
              IVORY,
            )
          }
        }
      },
    })
  }
  for (const join of MANUZZI_JOINS) {
    const [center] = manuzziCorner(join, join.first)
    const { sign } = join.end
    stands.push({
      pts: center,
      draw: (at) => {
        const { solid } = at(...center)
        const line = (depth: number, h: number) => {
          const [a, b, c] = manuzziCorner(join, depth)
          const atHeight = ([x, y]: readonly [number, number]) => [x, base + h, -y] as const
          return [atHeight(a), atHeight(b), atHeight(c)] as const
        }
        const wall = (d: number, low: number, high: number, outside = false) => {
          const a = line(d, low),
            b = line(d, high),
            n = outside ? -1 : 1
          solid.face(a[0], a[1], b[1], b[0], [-n * EAST, 0, n * NORTH], RISER)
          if (d > join.first)
            solid.face(a[1], a[2], b[2], b[1], [n * sign * NORTH, 0, n * sign * EAST], RISER)
        }
        let front = 0
        let low = FOUNDATION
        for (const tier of manuzziTiers(MANUZZI_STANDS[1])) {
          for (let row = 0; row < tier.rows; row++) {
            const a = front + (tier.run * row) / tier.rows,
              b = front + (tier.run * (row + 1)) / tier.rows,
              h = tier.low + (tier.rise * (row + 1)) / tier.rows
            if (b <= join.first) continue
            const start = Math.max(a, join.first)
            wall(start, low, h)
            const inner = line(start, h),
              outer = line(b, h),
              color = row % 3 === 0 ? CONCRETE : IVORY
            solid.face(inner[0], inner[1], outer[1], outer[0], [0, 1, 0], color)
            solid.face(outer[1], outer[2], inner[2], inner[1], [0, 1, 0], color)
            low = h
          }
          front += tier.run
        }
        wall(join.back, FOUNDATION, low, true)
      },
    })
  }
  stands.push(...manuzziStructurePieces())
  const corners = [
    site(-HALF_WIDTH, -HALF_LENGTH),
    site(HALF_WIDTH, -HALF_LENGTH),
    site(HALF_WIDTH, HALF_LENGTH),
    site(-HALF_WIDTH, HALF_LENGTH),
  ]
  stands.push({
    pts: [X, Y],
    reads: [
      Math.min(...corners.map(([x]) => x)) - 2,
      Math.min(...corners.map(([, y]) => y)) - 2,
      Math.max(...corners.map(([x]) => x)) + 2,
      Math.max(...corners.map(([, y]) => y)) + 2,
    ],
    draw: (at) => {
      const { decal, solid } = at(X, Y)
      const on = (u: number, v: number) => {
        const [x, y] = site(u, v)
        return [x, terrainY(x, y) + 0.045, -y] as const
      }
      const line = (a: number, b: number, c: number, d: number) => {
        const length = Math.hypot(c - a, d - b),
          count = Math.ceil(length / 2),
          u = (-(d - b) * 0.105) / length,
          v = ((c - a) * 0.105) / length
        for (let i = 0; i < count; i++) {
          const x = a + ((c - a) * i) / count,
            y = b + ((d - b) * i) / count,
            w = a + ((c - a) * (i + 1)) / count,
            z = b + ((d - b) * (i + 1)) / count
          decal.face(
            on(x - u, y - v),
            on(w - u, z - v),
            on(w + u, z + v),
            on(x + u, y + v),
            [0, 1, 0],
            IVORY,
          )
        }
      }
      const box = (half: number, a: number, b: number) => {
        line(-half, a, half, a)
        line(half, a, half, b)
        line(half, b, -half, b)
        line(-half, b, -half, a)
      }
      box(HALF_WIDTH, -HALF_LENGTH, HALF_LENGTH)
      box(20.16, HALF_LENGTH - 16.5, HALF_LENGTH)
      box(20.16, -HALF_LENGTH, -HALF_LENGTH + 16.5)
      box(9.16, HALF_LENGTH - 5.5, HALF_LENGTH)
      box(9.16, -HALF_LENGTH, -HALF_LENGTH + 5.5)
      line(-HALF_WIDTH, 0, HALF_WIDTH, 0)
      for (let i = 0; i < 32; i++) {
        const a = (Math.PI * i) / 16,
          b = (Math.PI * (i + 1)) / 16
        line(9.15 * Math.cos(a), 9.15 * Math.sin(a), 9.15 * Math.cos(b), 9.15 * Math.sin(b))
      }
      manuzziBenches(solid)
      manuzziGoals(solid)
    },
  })
  return stands
}
