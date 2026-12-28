import {
  MANUZZI_PITCH,
  MANUZZI_STANDS,
  MANUZZI_TOWERS,
  type ManuzziStand,
  manuzziRoofZ,
  manuzziStair,
  manuzziStandPoint,
} from "../sim/map/cesena-access.ts"
import type { Piece } from "./geometry.ts"
import { terrainY, yOf } from "./ground.ts"
import { prism } from "./ribbons.ts"

const STEEL = 0x929e9d,
  CONCRETE = 0xa39d92,
  ROOF = 0xb0b3b0

const structure = (stand: ManuzziStand): Piece => {
  const { from, to, first, back } = stand
  const stair = manuzziStair(stand)
  const point = (s: number, t: number) => manuzziStandPoint(stand, s, t)
  const center = point(stair.center, back)
  return {
    pts: center,
    draw: (at) => {
      const { solid } = at(...center)
      const outer = back + stair.width
      const p = (s: number, t: number, z: number) => {
        const [x, y] = point(s, t)
        return [x, yOf(z), -y] as const
      }
      const rail = (
        a: number,
        t: number,
        z: number,
        b: number,
        u: number,
        w: number,
        width: number,
        height: number,
      ) => {
        const [x, y] = point(a, t),
          [bx, by] = point(b, u)
        prism(solid, x, y, yOf(z), bx, by, yOf(w), 0, width, 0, height, STEEL)
      }
      const top = (a: number, b: number, z: number, color: number) =>
        solid.face(p(a, back, z), p(b, back, z), p(b, outer, z), p(a, outer, z), [0, 1, 0], color)
      const stepZ = (i: number) => stair.base + ((stair.top - stair.base) * i) / stair.rows
      const stepS = (i: number) => stair.start + ((stair.a - stair.start) * i) / stair.rows
      const outward = (s: number, t: number) => {
        const [x, y] = point(0, back)
        const [tx, ty] = point(s, t)
        return [tx - x, 0, y - ty] as const
      }
      const down = outward(-1, back),
        side = outward(0, back + 1)
      for (let i = 0; i < stair.rows; i++) {
        const a = stepS(i),
          b = stepS(i + 1),
          low = stepZ(i),
          high = stepZ(i + 1)
        top(a, b, high, CONCRETE)
        solid.face(
          p(a, outer, low),
          p(a, back, low),
          p(a, back, high),
          p(a, outer, high),
          down,
          CONCRETE,
        )
        solid.face(
          p(a, outer, MANUZZI_PITCH.base - 0.7),
          p(b, outer, MANUZZI_PITCH.base - 0.7),
          p(b, outer, high),
          p(a, outer, high),
          side,
          CONCRETE,
        )
      }
      top(stair.a, stair.b, stair.top, CONCRETE)
      rail(stair.start, outer, stair.base + 1, stair.a, outer, stair.top + 1, 0.08, 0.08)
      rail(stair.a, outer, stair.top + 1, stair.b, outer, stair.top + 1, 0.08, 0.08)
      rail(stair.b, outer, stair.top + 1, stair.b, back, stair.top + 1, 0.08, 0.08)
      rail(from, back, stair.top + 1, stair.a, back, stair.top + 1, 0.08, 0.08)
      rail(stair.b, back, stair.top + 1, to, back, stair.top + 1, 0.08, 0.08)
      for (let i = 0; i <= stair.rows; i += 4) {
        const s = stepS(i),
          z = stepZ(i)
        rail(s - 0.045, outer, z - 0.1, s + 0.045, outer, z - 0.1, 0.09, 1.18)
      }
      for (const s of [stair.a, stair.b])
        rail(
          s - 0.08,
          outer,
          stair.base,
          s + 0.08,
          outer,
          stair.base,
          0.18,
          stair.top + 1.05 - stair.base,
        )
      for (let s = from + 0.1; s < to; s += 2.4)
        if (s < stair.a || s > stair.b)
          rail(s - 0.04, back, stair.top, s + 0.04, back, stair.top, 0.08, 1.05)
      const roof = manuzziRoofZ(stand)
      // Pull back the inner apron without moving the surveyed canopy or its rear supports.
      const reach = first + 4.1
      solid.face(
        p(from, reach, roof - 0.14),
        p(to, reach, roof - 0.14),
        p(to, back, roof - 0.14),
        p(from, back, roof - 0.14),
        [0, 1, 0],
        ROOF,
      )
      solid.face(
        p(from, back, roof - 0.25),
        p(to, back, roof - 0.25),
        p(to, reach, roof - 0.25),
        p(from, reach, roof - 0.25),
        [0, -1, 0],
        ROOF,
      )
      rail(from, reach, roof - 0.59, to, reach, roof - 0.59, 0.22, 0.45)
      for (let s = from + 2.5; s <= to - 2; s += 7.8) {
        if (s > stair.a - 0.4 && s < stair.b + 0.4) continue
        rail(
          s - 0.13,
          back - 0.18,
          stair.top,
          s + 0.13,
          back - 0.18,
          stair.top,
          0.29,
          roof - stair.top,
        )
        rail(s, back - 0.18, roof - 0.68, s, reach, roof - 0.59, 0.2, 0.42)
        rail(s, back - 0.19, stair.top + 0.5, s, back - 4.1, roof - 0.62, 0.15, 0.17)
      }
    },
  }
}

const tower = ({ xy: [x, y], head, aim: [ax, ay] }: (typeof MANUZZI_TOWERS)[number]): Piece => ({
  pts: [x, y],
  draw: (at) => {
    const { solid, glow } = at(x, y)
    const base = terrainY(x, y),
      z = yOf(head)
    prism(solid, x - 0.6, y, base, x + 0.6, y, base, 0, 1.2, -0.22, 0.45, CONCRETE)
    prism(solid, x - 0.35, y, base, x + 0.35, y, base, 0, 0.7, 0.45, z - base, STEEL)
    const length = Math.hypot(ax - x, ay - y)
    const ux = (ax - x) / length,
      uy = (ay - y) / length
    const panel = (
      sink: typeof solid,
      a: number,
      b: number,
      lo: number,
      hi: number,
      depth: number,
      color: number,
    ) =>
      prism(
        sink,
        x - uy * a + ux * depth,
        y + ux * a + uy * depth,
        z,
        x - uy * b + ux * depth,
        y + ux * b + uy * depth,
        z,
        0,
        0.36,
        lo,
        hi,
        color,
      )
    panel(solid, -2.35, 2.35, -0.32, 1.15, 0, 0x454e51)
    for (let j = 0; j < 2; j++)
      for (let i = -2; i <= 2; i++) {
        const a = i * 0.88 - 0.31,
          b = a + 0.62,
          lo = j * 0.59 - 0.15
        panel(solid, a, b, lo, lo + 0.45, 0.23, 0xc2cbd0)
        panel(glow, a, b, lo + 0.04, lo + 0.41, 0.29, 0xe9f3ff)
      }
  },
})

/** Exterior access, canopy framing and ground-founded floodlights. */
export const manuzziStructurePieces = (): Array<Piece> => [
  ...MANUZZI_STANDS.map(structure),
  ...MANUZZI_TOWERS.map(tower),
]
