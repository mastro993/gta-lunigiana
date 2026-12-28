import {
  MANUZZI_AXIS,
  MANUZZI_RECESS,
  MANUZZI_STANDS,
  manuzziBays,
  manuzziCorner,
  manuzziPoint as site,
  manuzziStandPoint,
} from "../sim/map/cesena-access.ts"
import { MAP } from "../sim/map/index.ts"
import type { Piece } from "./geometry.ts"
import { terrainY, yOf } from "./ground.ts"
import { prism } from "./ribbons.ts"

const CONCRETE = 0xa39d92,
  RISER = 0x7d7a74,
  IVORY = 0xd7d8d0,
  DARK = 0x383c3c,
  FRAME = 0x757b78

// The four corners of the pinned OSM pitch establish this frame, in metres across and along.
const [X, Y] = site(0, 0)
const [EAST, NORTH] = MANUZZI_AXIS
const HALF_WIDTH = 32.83,
  HALF_LENGTH = 52.44

const FOUNDATION = -1.3,
  DOUBLE = [
    { run: 11.6, rows: 10, low: 0.85, rise: 4.8 },
    { run: 11.6, rows: 12, low: 6.8, rise: 6.8 },
  ],
  SINGLE = [{ run: 16, rows: 13, low: 0.85, rise: 5.55 }],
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
  const base = yOf(31.3)
  for (const stand of MANUZZI_STANDS) {
    const { end, sign, first, from, to, back } = stand,
      tribuna = sign === -1 && !end,
      tiers = tribuna ? SINGLE : DOUBLE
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
              solid.face(
                p(s, a, FOUNDATION),
                p(s, b, FOUNDATION),
                p(s, b, h),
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
  for (const sign of [-1, 1] as const) {
    const [center] = manuzziCorner(sign, 9)
    stands.push({
      pts: center,
      draw: (at) => {
        const { solid } = at(...center)
        const p = (depth: number, h: number, k: 0 | 1) => {
          const [x, y] = manuzziCorner(sign, depth)[k]
          return [x, base + h, -y] as const
        }
        const wall = (d: number, low: number, high: number, outside: boolean) =>
          solid.face(
            p(d, low, 0),
            p(d, low, 1),
            p(d, high, 1),
            p(d, high, 0),
            [outside ? 1 : -1, 0, outside ? -sign : sign],
            RISER,
          )
        let front = 0,
          low = FOUNDATION
        for (const tier of DOUBLE) {
          wall(front, low, tier.low, false)
          for (let row = 0; row < tier.rows; row++) {
            const a = front + (tier.run * row) / tier.rows,
              b = front + (tier.run * (row + 1)) / tier.rows,
              h = tier.low + (tier.rise * (row + 1)) / tier.rows
            wall(a, h - tier.rise / tier.rows, h, false)
            solid.face(
              p(a, h, 0),
              p(a, h, 1),
              p(b, h, 1),
              p(b, h, 0),
              [0, 1, 0],
              row % 3 === 0 ? CONCRETE : IVORY,
            )
          }
          front += tier.run
          low = tier.low + tier.rise
        }
        wall(front, FOUNDATION, low, true)
      },
    })
  }
  for (const u of [-53, 56])
    for (const v of [-71, 72]) {
      const [x, y] = site(u, v)
      stands.push({
        pts: [x, y],
        draw: (at) => {
          const { solid } = at(x, y)
          const height = 28.5
          prism(solid, x - 0.36, y, base, x + 0.36, y, base, 0, 0.73, 0, height, FRAME)
          prism(
            solid,
            x - 2.4,
            y,
            base,
            x + 2.4,
            y,
            base,
            0,
            0.79,
            height - 0.1,
            height + 1.65,
            FRAME,
          )
          for (let k = -2; k <= 2; k++)
            prism(
              solid,
              x + k * 0.87 - 0.32,
              y,
              base,
              x + k * 0.87 + 0.32,
              y,
              base,
              0,
              0.91,
              height + 0.15,
              height + 1.37,
              IVORY,
            )
        },
      })
    }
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
      for (const end of [-HALF_LENGTH, HALF_LENGTH]) {
        const [ax, ay] = site(-3.66, end),
          [bx, by] = site(3.66, end)
        const a = terrainY(ax, ay),
          b = terrainY(bx, by)
        prism(solid, ax, ay, a, bx, by, b, 0, 0.12, 2.44, 2.56, IVORY)
        for (const [x, y, z] of [
          [ax, ay, a],
          [bx, by, b],
        ] as const)
          prism(solid, x - 0.06, y, z, x + 0.06, y, z, 0, 0.12, 0, 2.5, IVORY)
      }
    },
  })
  return stands
}
