import type { Building } from "../../sim/map/index.ts"
import { VERDI_STEPS, verdiStepPoint } from "../../sim/map/verdi-steps.ts"
import { drape } from "../drape.ts"
import type { Box, Sink, Triangles } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { prism } from "../ribbons.ts"
import { facade } from "./cesena-landmarks.ts"
import type { Look } from "./materials.ts"
import { flatRoof } from "./roofs.ts"

const BONCI = 153197925,
  VERDI = 153201156,
  BONCI_A = [449.4, -337.9] as const,
  BONCI_B = [411.7, -331.4] as const,
  PORTICO = 6.8,
  PEDIMENT = 2.85,
  VERDI_CAP = 1.65,
  STONE = 0xe9ddc7,
  BRICK = 0xac7963,
  RUSTICATION = 0x89695b,
  WOOD = 0x47312b,
  IRON = 0x333b3d

/** Whether the theater's street-facing openings are drawn by its own recipe. */
export const cesenaTheater = ({ id }: Building): boolean => id === BONCI || id === VERDI

/** Ground needed beyond the Verdi's footprint for its garden-side entrance apron. */
export const theaterGroundReads = (b: Building, box: Box): Box =>
  b.id === VERDI
    ? [box[0], box[1], box[2] + 4.5, box[3]]
    : b.id === BONCI
      ? [box[0] - 1.5, box[1], box[2], box[3] + 8]
      : box

/** The theaters' exterior volumes, using visual elevations where there is no matched survey. */
export const theaterLook = (b: Building, look: Look): Look => {
  if (!cesenaTheater(b)) return look
  const bonci = b.id === BONCI,
    h = bonci ? 15.6 : 8.6
  return {
    ...look,
    eave: yOf(b.z0) + h,
    roof: bonci ? flatRoof(h) : look.roof,
    roofHex: bonci ? 0x815e50 : 0x806253,
    wallHex: bonci ? 0xd7c6a9 : 0xb9a696,
  }
}

/** The maximum of the theater's roof and the top of its pediment or stepped parapet. */
export const theaterTop = (b: Building, look: Look, top: number): number =>
  cesenaTheater(b) ? Math.max(top, look.eave + (b.id === BONCI ? PEDIMENT : VERDI_CAP)) : top

/** The Bonci's front wall starts over the open portico, not at street level. */
export const theaterWallBase = (b: Building, ax: number, ay: number, foot: number): number =>
  b.id === BONCI && ax === BONCI_A[0] && ay === BONCI_A[1] ? yOf(b.z0) + PORTICO : foot

const pavedApron = (
  decal: Triangles,
  p: ReturnType<typeof facade>["point"],
  length: number,
  from: number,
  to: number,
  hex: number,
) => {
  const on = (x: number, y: number) => terrainY(x, y) + 0.021
  const ground = (s: number, out: number) => {
    const [x, , z] = p(s, 0, out)
    return [x, -z, 0] as const
  }
  const a = ground(0, from),
    b = ground(length, from),
    c = ground(length, to),
    d = ground(0, to)
  drape(decal, a, c, b, on, hex)
  drape(decal, a, d, c, on, hex)
}

const bonci = ({ solid: tris, decal }: Sink, base: number, eave: number) => {
  const { point: p, length, quad, triangle, window } = facade(tris, BONCI_A, BONCI_B, base),
    bay = length / 9,
    depth = -2.6,
    spring = 3.75,
    half = 1.48,
    h = eave - base
  pavedApron(decal, p, length, depth, 7.8, 0xaaa59a)
  const block = (
    a: number,
    b: number,
    low: number,
    high: number,
    back: number,
    front: number,
    hex: number,
  ) => {
    quad(a, b, low, high, hex, front)
    if (b > a)
      tris.quad(p(a, high, back), p(a, high, front), p(b, high, front), p(b, high, back), hex)
    tris.quad(p(a, low, back), p(a, low, front), p(a, high, front), p(a, high, back), hex)
    tris.quad(p(b, low, front), p(b, low, back), p(b, high, back), p(b, high, front), hex)
  }
  quad(0, length, -0.5, PORTICO, 0x998473, depth)
  tris.quad(
    p(0, PORTICO, depth),
    p(length, PORTICO, depth),
    p(length, PORTICO, 0.1),
    p(0, PORTICO, 0.1),
    RUSTICATION,
  )
  quad(0, length, spring + half + 0.32, PORTICO, BRICK, 0.09)
  for (let k = 0; k < 9; k++) {
    const s = (k + 0.5) * bay,
      a = k * bay,
      edge = s - half
    block(a, edge, -0.5, spring + half + 0.32, depth, 0.11, BRICK)
    block(s + half, a + bay, -0.5, spring + half + 0.32, depth, 0.11, BRICK)
    for (let row = 1; row < 10; row++) {
      const y = row * 0.48
      quad(a, edge, y, y + 0.045, RUSTICATION, 0.13)
      quad(s + half, a + bay, y, y + 0.045, RUSTICATION, 0.13)
    }
    quad(edge, s + half, 0, spring + 0.1, WOOD, depth + 0.03)
    for (let j = 0; j < 12; j++) {
      const x = (n: number) => s - Math.cos((n * Math.PI) / 12) * half,
        y = (n: number) => spring + Math.sin((n * Math.PI) / 12) * half
      tris.quad(
        p(x(j + 1), y(j + 1), depth),
        p(x(j), y(j), depth),
        p(x(j), y(j), 0.11),
        p(x(j + 1), y(j + 1), 0.11),
        RUSTICATION,
      )
      tris.quad(
        p(x(j), y(j), 0.11),
        p(x(j + 1), y(j + 1), 0.11),
        p(x(j + 1), spring + half + 0.32, 0.11),
        p(x(j), spring + half + 0.32, 0.11),
        j % 2 ? BRICK : 0xb7866b,
      )
    }
  }
  quad(0, length, PORTICO - 0.38, PORTICO, STONE, 0.19)
  quad(0, length, PORTICO + 0.8, PORTICO + 1.02, STONE, 0.24)
  for (let i = 1; i < 76; i++) {
    const s = (length * i) / 76
    block(s - 0.058, s + 0.058, PORTICO, PORTICO + 0.8, 0.02, 0.23, STONE)
  }
  for (let k = 0; k <= 7; k++) {
    const s = bay + (k * (length - 2 * bay)) / 7
    block(s - 0.24, s + 0.24, PORTICO + 1, h - 0.55, 0, 0.32, BRICK)
    for (const y of [PORTICO + 1, h - 0.82]) block(s - 0.4, s + 0.4, y, y + 0.26, 0, 0.4, STONE)
    if (k === 7) continue
    const mid = s + (length - 2 * bay) / 14
    window(mid, PORTICO + 1.06, 11.35, 0.75)
    quad(mid - 1.2, mid + 1.2, 11.55, 11.82, BRICK, 0.25)
    quad(mid - 1.16, mid + 1.16, 13.05, 14.11, STONE, 0.12)
    quad(mid - 0.98, mid + 0.98, 13.18, 13.98, 0xb89c7f, 0.16)
  }
  quad(0, length, h - 0.45, h, STONE, 0.34)
  const s = length / 2,
    rise = PEDIMENT
  triangle(p(s - 8.7, h, 0.3), p(s + 8.7, h, 0.3), p(s, h + rise, 0.3), STONE)
  triangle(
    p(s - 7.3, h + 0.16, 0.34),
    p(s + 7.3, h + 0.16, 0.34),
    p(s, h + rise - 0.4, 0.34),
    0xb89c7f,
  )
  tris.quad(
    p(s - 8.7, h, 0.3),
    p(s, h + rise, 0.3),
    p(s, h + rise, -0.8),
    p(s - 8.7, h, -0.8),
    STONE,
  )
  tris.quad(
    p(s, h + rise, 0.3),
    p(s + 8.7, h, 0.3),
    p(s + 8.7, h, -0.8),
    p(s, h + rise, -0.8),
    STONE,
  )
}

const verdi = ({ solid: tris, decal }: Sink, base: number, h: number) => {
  // The garden frontage uses the photo's stepped stucco wall and exposed iron stair.
  const { a, b, foot, run: step, count: n, rise, end, inner, outer } = VERDI_STEPS
  const { point: p, length, quad, window } = facade(tris, a, b, base)
  const m = 9.4
  quad(0, length, 0, h + 0.91, 0xb9a696, 0.08)
  quad(m - 2.05, m + 2.05, h + 0.9, h + VERDI_CAP, 0xb9a696, 0.08)
  for (const [a, b, y] of [
    [0, m - 2.05, h + 0.91],
    [m - 2.05, m + 2.05, h + VERDI_CAP],
    [m + 2.05, length, h + 0.91],
  ] as const) {
    quad(a, b, y - 0.12, y, 0x7d695b, 0.19)
    tris.quad(p(a, y, 0.19), p(b, y, 0.19), p(b, y, -0.38), p(a, y, -0.38), 0x7d695b)
  }
  quad(0.1, length - 0.1, 5.38, 5.49, 0x9d8b7b, 0.12)
  for (const s of [7.6, 11.7]) {
    quad(s - 0.64, s + 0.64, 4.12, 6.17, 0xa99889, 0.15)
    quad(s - 0.76, s + 0.76, 4.08, 4.22, 0x817165, 0.19)
  }
  const beam = (
    a: number,
    b: number,
    out: number,
    z0: number,
    z1: number,
    width: number,
    low: number,
    high: number,
    hex: number,
  ) => {
    const [x, , z] = p(a, 0, out),
      [tx, , tz] = p(b, 0, out)
    prism(tris, x, -z, base + z0, tx, -tz, base + z1, 0, width, low, high, hex)
  }
  const landing = foot + step * n,
    top = n * rise,
    center = (outer + inner) / 2,
    width = outer - inner
  quad(4.9, 6.4, top, top + 2.35, WOOD, 0.12)
  quad(4.72, 6.58, top + 2.35, top + 2.57, IRON, 0.17)
  quad(8.15, 9.75, 0, 2.28, WOOD, 0.12)
  beam(7.7, 10.2, 0.83, 0, 0, 1.6, 2.4, 2.64, IRON)
  window(2.5, 4.05, 5.55, 0.48)
  for (let i = 0; i < n; i++)
    beam(
      foot + i * step,
      foot + (i + 1) * step,
      center,
      0,
      0,
      width,
      -0.22,
      (i + 1) * rise,
      0x95877d,
    )
  beam(landing, end, center, 0, 0, width, top - 0.27, top, 0x95877d)
  for (const out of [inner, outer]) {
    beam(foot, landing, out, 0, top, 0.07, 0.83, 0.92, IRON)
    if (out === outer) beam(landing, end, out, top, top, 0.07, 0.83, 0.92, IRON)
    for (let i = 0; i <= n; i += 2) {
      const a = foot + i * step,
        h = (i * top) / n
      beam(a - 0.028, a + 0.028, out, h, h, 0.056, 0, 0.85, IRON)
    }
    beam(end - 0.05, end, out, top, top, 0.056, 0, 0.85, IRON)
  }
  const [ix, iy] = verdiStepPoint(end, inner),
    [ox, oy] = verdiStepPoint(end, outer)
  prism(tris, ix, iy, base, ox, oy, base, 0, 0.07, top + 0.83, top + 0.92, IRON)
  pavedApron(decal, p, 13, 0, 4.5, 0xa39c90)
}

/** Draw the Bonci's nine-arch portico and Ionic front, or the Verdi's garden frontage. */
export const drawCesenaTheater = (sink: Sink, b: Building, { eave }: Look): void => {
  if (b.id === BONCI) bonci(sink, yOf(b.z0), eave)
  else if (b.id === VERDI) verdi(sink, yOf(VERDI_STEPS.base), eave - yOf(VERDI_STEPS.base))
}
