import { MANUZZI_DUGOUTS, manuzziNet, manuzziPoint } from "../sim/map/cesena-access.ts"
import type { Triangles } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { prism } from "./ribbons.ts"

const WHITE = 0xe9ebe0,
  MESH = 0xc3cbc2

/** Goal frames and four net panels per end (back, sides and top), open at the mouth. */
export const manuzziGoals = (solid: Triangles): void => {
  for (const sign of [-1, 1]) {
    const [left, rearLeft, rearRight, right] = manuzziNet(sign).map(([u, v]) => {
      const [x, y] = manuzziPoint(u, v)
      return [x, y, terrainY(x, y)] as const
    })
    type Post = NonNullable<typeof left>
    const bar = (
      [ax, ay, az]: Post,
      [bx, by, bz]: Post,
      a: number,
      b: number,
      width: number,
      color: number,
    ) => prism(solid, ax, ay, az + a, bx, by, bz + b, 0, width, -width / 2, width / 2, color)
    const between = (a: Post, b: Post, t: number): Post => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ]
    const upright = ([x, y, z]: Post, high: number, width: number, color: number) =>
      prism(solid, x - width / 2, y, z, x + width / 2, y, z, 0, width, 0, high, color)
    const front = 2.44,
      rear = 1.77
    for (const p of [left!, right!]) upright(p, front, 0.12, WHITE)
    for (const p of [rearLeft!, rearRight!]) upright(p, rear, 0.07, WHITE)
    bar(left!, right!, front, front, 0.12, WHITE)
    bar(rearLeft!, rearRight!, rear, rear, 0.07, WHITE)
    for (const [a, b, low, high, count] of [
      [left!, rearLeft!, front, rear, 7],
      [rearRight!, right!, rear, front, 7],
      [rearLeft!, rearRight!, rear, rear, 24],
    ] as const) {
      bar(a, b, low, high, 0.055, WHITE)
      for (let j = 0; j < 8; j++) bar(a, b, (low * j) / 8, (high * j) / 8, 0.026, MESH)
      for (let k = 1; k < count; k++)
        upright(between(a, b, k / count), low + ((high - low) * k) / count, 0.026, MESH)
    }
    for (let i = 1; i < 24; i++)
      bar(
        between(left!, right!, i / 24),
        between(rearLeft!, rearRight!, i / 24),
        front,
        rear,
        0.026,
        MESH,
      )
    for (let i = 1; i < 7; i++) {
      const t = i / 7,
        h = front + (rear - front) * t
      bar(between(left!, rearLeft!, t), between(right!, rearRight!, t), h, h, 0.026, MESH)
    }
  }
}

/** The two roofed team benches on the tribuna touchline. */
export const manuzziBenches = (solid: Triangles): void => {
  for (const { u, v, half, wide } of MANUZZI_DUGOUTS) {
    const box = (
      cross: number,
      a: number,
      b: number,
      width: number,
      low: number,
      high: number,
      color: number,
    ) => {
      const [x, y] = manuzziPoint(u + cross, v + a),
        [bx, by] = manuzziPoint(u + cross, v + b)
      prism(solid, x, y, terrainY(x, y), bx, by, terrainY(bx, by), 0, width, low, high, color)
    }
    box(0, -half, half, wide, 0, 0.16, 0x7d8383)
    box(0, -half, half, wide, 1.98, 2.13, 0x42565b)
    box(-wide / 2, -half, half, 0.09, 0.15, 2, 0x61797e)
    for (const end of [-half, half]) {
      box(0, end - 0.055, end + 0.055, wide, 0.15, 1.98, 0x61797e)
      box(wide / 2, end - 0.045, end + 0.045, 0.1, 0.15, 2.04, 0x42565b)
    }
    for (let i = -6; i <= 6; i++) {
      const a = i * 0.64 - 0.24,
        b = a + 0.48
      box(-0.2, a, b, 0.48, 0.47, 0.55, 0x323839)
      box(-0.43, a, b, 0.12, 0.55, 0.99, 0x262b2d)
    }
  }
}
