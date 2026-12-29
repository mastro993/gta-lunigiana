import type { Building } from "../../sim/map/index.ts"
import { type Corner, drape } from "../drape.ts"
import type { Sink, Triangles } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { prism } from "../ribbons.ts"
import type { Look } from "./materials.ts"

const BRICK = 0xa26448,
  TILE = 0x874c39,
  PLASTER = 0xd6b695,
  TRIM = 0xe7d5b6,
  DARK = 0x383c3b

/** Ground read for the station square between the main entrance and its mapped street. */
export const STATION_FORECOURT_READS = [487, 641, 555, 707] as const

type Point = readonly [number, number]
type Vertex = readonly [number, number, number]

/** Whether the building has a dedicated Cesena façade rather than generated windows and doors. */
export const customCesenaFacade = ({ id }: Building): boolean =>
  id === 1083815 || id === 185180766 || id === 153198387 || id === 153199080

/** Landmark-specific colours and details for the named Cesena buildings. */
export const cesenaLook = (b: Building, look: Look): Look => {
  switch (b.id) {
    case 1083815: {
      const { battlements: _, ...details } = look.details
      return {
        ...look,
        details,
        eave: b.holes?.length ? yOf(85.2) : look.eave,
        wallHex: BRICK,
        roofHex: 0x967964,
      }
    }
    case 2468872:
      return { ...look, wallHex: PLASTER, roofHex: TILE }
    case 185180766:
      return { ...look, wallHex: BRICK, roofHex: TILE }
    case 153198387:
      return { ...look, wallHex: 0xcaa88b, roofHex: TILE }
    case 153199080:
      return { ...look, wallHex: 0xd6a980, roofHex: TILE }
    default:
      return look
  }
}

/** The station survey sample describes a partial volume, not the two-storey main frontage. */
export const stationEnvelope = (b: Building): Building =>
  b.id === 185180766 ? { ...b, h: 9.2 } : b

/** Highest architectural detail above the main roof profile used by the sightline. */
export const cesenaTop = (b: Building, { eave, roof }: Look): number => {
  if (b.id === 2468872) return eave + 14.4
  if (b.id === 185180766) return eave + Math.max(roof.rise, 2.85)
  return eave + roof.rise + (b.id === 1083815 && b.z0 >= 65 ? 1.26 : 0)
}

/** Coordinates on a façade, in metres along it, above its base, and out from its face. */
export const facade = (tris: Triangles, a: Point, b: Point, base: number) => {
  const length = Math.hypot(b[0] - a[0], b[1] - a[1]),
    dx = (b[0] - a[0]) / length,
    dy = (b[1] - a[1]) / length,
    nx = dy,
    ny = -dx,
    normal = [nx, 0, -ny] as const
  const point = (s: number, h: number, out: number): Vertex => [
    a[0] + s * dx + out * nx,
    base + h,
    -(a[1] + s * dy + out * ny),
  ]
  const quad = (l: number, r: number, foot: number, head: number, color: number, out = 0.06) =>
    tris.face(
      point(l, foot, out),
      point(r, foot, out),
      point(r, head, out),
      point(l, head, out),
      normal,
      color,
    )
  const triangle = (a: Vertex, b: Vertex, c: Vertex, color: number) => {
    tris.tri(...a, ...b, ...c, color)
  }
  const arch = (s: number, foot: number, spring: number, half: number, edging: number) => {
    quad(s - half - edging, s + half + edging, foot, spring, TRIM, 0.1)
    quad(s - half, s + half, foot, spring, DARK, 0.13)
    for (let k = 0; k < 10; k++) {
      const arc = (i: number, r: number, out: number) => {
        const angle = (Math.PI * i) / 10
        return point(s + Math.cos(angle) * r, spring + Math.sin(angle) * r, out)
      }
      triangle(
        point(s, spring, 0.1),
        arc(k, half + edging, 0.1),
        arc(k + 1, half + edging, 0.1),
        TRIM,
      )
      triangle(point(s, spring, 0.13), arc(k, half, 0.13), arc(k + 1, half, 0.13), DARK)
    }
  }
  const disc = (s: number, h: number, radius: number, color: number, out: number) => {
    for (let k = 0; k < 12; k++) {
      const edge = (i: number) =>
        point(
          s + radius * Math.cos((i * Math.PI) / 6),
          h + radius * Math.sin((i * Math.PI) / 6),
          out,
        )
      triangle(point(s, h, out), edge(k), edge(k + 1), color)
    }
  }
  const window = (
    s: number,
    foot: number,
    head: number,
    half: number,
    pediment = false,
    offset = 0,
  ) => {
    quad(s - half - 0.13, s + half + 0.13, foot - 0.12, head + 0.12, TRIM, offset + 0.13)
    quad(s - half, s + half, foot, head, DARK, offset + 0.16)
    quad(s - half - 0.34, s - half, foot, head, 0x795248, offset + 0.16)
    quad(s + half, s + half + 0.34, foot, head, 0x795248, offset + 0.16)
    quad(s - 0.04, s + 0.04, foot, head, TRIM, offset + 0.18)
    for (const t of [0.33, 0.66]) {
      const bar = foot + (head - foot) * t
      quad(s - half, s + half, bar - 0.035, bar + 0.035, TRIM, offset + 0.18)
    }
    if (pediment)
      triangle(
        point(s - half - 0.25, head + 0.19, offset + 0.16),
        point(s + half + 0.25, head + 0.19, offset + 0.16),
        point(s, head + 0.52, offset + 0.16),
        TRIM,
      )
  }
  return { length, quad, arch, disc, point, triangle, window }
}

const rocca = (tris: Triangles, b: Building, top: number): void => {
  // The spur below the fortress is a retaining wall; the upper enceinte and keeps carry the crenels.
  if (b.z0 < 65) return
  const { outer } = b
  for (let i = 0; i < outer.length; i += 2) {
    const ax = outer[i]!,
      ay = outer[i + 1]!,
      bx = outer[(i + 2) % outer.length]!,
      by = outer[(i + 3) % outer.length]!,
      length = Math.hypot(bx - ax, by - ay),
      count = Math.floor(length / 1.65)
    for (let n = 0; n < count; n++) {
      const t = (n + 0.5) / count,
        run = Math.min(0.65, (length / count) * 0.58) / (2 * length)
      const x = (s: number) => ax + (bx - ax) * s,
        y = (s: number) => ay + (by - ay) * s
      prism(
        tris,
        x(t - run),
        y(t - run),
        top,
        x(t + run),
        y(t + run),
        top,
        0.24,
        0.48,
        -0.08,
        0.94,
        BRICK,
      )
      const crown = facade(tris, [x(t - run), y(t - run)], [x(t + run), y(t + run)], top)
      const { length: w, point: p, triangle } = crown
      for (const [a, b, peak] of [
        [0, w / 2, 0],
        [w / 2, w, w],
      ] as const) {
        triangle(p(a, 0.94, 0), p(b, 0.94, 0), p(peak, 1.26, 0), BRICK)
        triangle(p(b, 0.94, -0.48), p(a, 0.94, -0.48), p(peak, 1.26, -0.48), BRICK)
        tris.face(
          p(a, a === peak ? 1.26 : 0.94, 0),
          p(a, a === peak ? 1.26 : 0.94, -0.48),
          p(b, b === peak ? 1.26 : 0.94, -0.48),
          p(b, b === peak ? 1.26 : 0.94, 0),
          [0, 1, 0],
          BRICK,
        )
        const x = peak
        tris.face(
          p(x, 0.94, 0),
          p(x, 0.94, -0.48),
          p(x, 1.26, -0.48),
          p(x, 1.26, 0),
          [(a === peak ? -1 : 1) * (bx - ax), 0, (a === peak ? 1 : -1) * (by - ay)],
          BRICK,
        )
      }
    }
  }
}

const station = ({ solid: tris, decal }: Sink, b: Building, eave: number): void => {
  // OSM 185180766: the two consecutive edges along Piazza Sanguinetti.
  const base = yOf(b.z0),
    h = eave - base
  const front = facade(tris, [497, 695.3], [548.8, 675.3], base)
  const { length, quad, arch, disc, point, triangle } = front
  quad(0, length, 0, 0.48 * h, PLASTER)
  quad(0, length, h * 0.47, h * 0.51, TRIM, 0.16)
  quad(0, length, h * 0.95, h * 0.99, BRICK, 0.19)
  for (const s of [0.35, length * 0.27, length * 0.73, length - 0.35]) {
    quad(s - 0.17, s + 0.17, 0, h * 0.48, TRIM, 0.19)
    quad(s - 0.13, s + 0.13, h * 0.51, h * 0.95, 0x92563d, 0.19)
  }
  for (let i = 0; i < 11; i++) {
    const s = ((i + 0.5) * length) / 11
    arch(s, 0.13, h * 0.33, 0.93, 0.2)
    if (i >= 3 && i <= 7) arch(s, h * 0.63, h * 0.77, 0.63, 0.13)
    else {
      quad(s - 0.73, s + 0.73, h * 0.63, h * 0.87, PLASTER, 0.12)
      quad(s - 0.57, s + 0.57, h * 0.65, h * 0.85, DARK, 0.16)
    }
  }
  const mid = length / 2
  for (const s of [mid - 1, mid + 6, mid + 13, mid + 20]) {
    const [x, , z] = point(s, 0, 3.2)
    prism(tris, x - 0.125, -z, base, x + 0.125, -z, base, 0, 0.25, 0, 3.38, 0x686b63)
  }
  const [ax, , az] = point(mid - 1.6, 0, 1.78),
    [bx, , bz] = point(mid + 21, 0, 1.78)
  prism(tris, ax, -az, base, bx, -bz, base, 0, 3.55, 3.32, 3.72, 0x787e74)
  quad(mid - 12, mid + 12, h * 0.97, h + 0.95, TRIM, 0.2)
  triangle(
    point(mid - 4.2, h + 0.95, 0.23),
    point(mid + 4.2, h + 0.95, 0.23),
    point(mid, h + 2.85, 0.23),
    TRIM,
  )
  disc(mid, h + 0.9, 0.73, BRICK, 0.26)
  disc(mid, h + 0.9, 0.59, 0xf3eddb, 0.29)
  quad(mid - 0.045, mid + 0.045, h + 0.89, h + 1.3, DARK, 0.32)
  quad(mid, mid + 0.29, h + 0.86, h + 0.94, DARK, 0.32)

  // The hardstanding in the street photo runs from the station to Piazza Giorgio Sanguinetti.
  const outer = [
    [490.7, 668],
    [514.7, 663],
    [551.8, 649],
  ] as const
  const inner = [
    [497, 695.3],
    [519.5, 686.6],
    [548.8, 675.3],
  ] as const
  const onGround = (x: number, y: number) => terrainY(x, y) + 0.014
  for (let i = 0; i < 2; i++) {
    const a: Corner = [...inner[i]!, 0],
      c: Corner = [...outer[i + 1]!, 0]
    drape(decal, a, [...outer[i]!, 0], c, onGround, PALETTE.asphaltWorn)
    drape(decal, a, c, [...inner[i + 1]!, 0], onGround, PALETTE.asphaltWorn)
  }
}

const library = (tris: Triangles, eave: number): void => {
  // Piazza Bufalini frontage, with the entrance at OSM node 2323155474.
  const base = terrainY(67.4, -30),
    h = eave - base
  const { length, quad, window } = facade(tris, [54.7, -24.9], [80.7, -35.2], base)
  const middle = Math.hypot(67.4 - 54.7, -30 + 24.9)
  quad(0, length, h - 0.34, h, TRIM, 0.14)
  quad(0, length, 0, h * 0.48, 0xaf886f)
  quad(0, length, h * 0.48, h * 0.51, TRIM, 0.12)
  for (let course = 1; course <= 7; course++) {
    const level = (h * 0.48 * course) / 8
    quad(0, length, level, level + 0.045, 0x9b7964, 0.08)
    const block = course % 2 === 0 ? 0.5 : 0.7
    quad(0, block, level, level + 0.31, TRIM, 0.13)
    quad(length - block, length, level, level + 0.31, TRIM, 0.13)
  }
  quad(middle - 1.35, middle + 1.35, 0.03, h * 0.43, TRIM, 0.14)
  quad(middle - 1.09, middle + 1.09, 0.03, h * 0.38, 0x543a31, 0.17)
  quad(middle - 0.035, middle + 0.035, 0.03, h * 0.38, 0x332c28, 0.2)
  for (let bay = -2; bay <= 2; bay++) {
    const s = middle + bay * 4.65
    window(s, h * 0.61, h * 0.83, 0.61, bay === 0)
    if (bay !== 0) window(s, h * 0.15, h * 0.3, 0.37)
  }
}

const LOGGIA_START = [-10.6, -258.2] as const
const LOGGIA_END = [-71.3, -235.8] as const
const LOGGIA = 0.46

/** Floor of the façade over the town hall's open loggia, for the matching footprint edges only. */
export const cesenaWallBase = (
  b: Building,
  edge: number,
  eave: number,
  fallback: number,
): number => {
  if (b.id !== 153199080) return fallback
  const start =
    b.outer.findIndex(
      (x, i) => i % 2 === 0 && x === LOGGIA_START[0] && b.outer[i + 1] === LOGGIA_START[1],
    ) / 2
  const end =
    b.outer.findIndex(
      (x, i) => i % 2 === 0 && x === LOGGIA_END[0] && b.outer[i + 1] === LOGGIA_END[1],
    ) / 2
  if (start < 0 || edge < start || edge >= end) return fallback
  const base = yOf(b.z0)
  return base + (eave - base) * LOGGIA
}

const palazzo = (tris: Triangles, b: Building, eave: number): void => {
  const base = yOf(b.z0),
    h = eave - base
  const { length, quad, disc, point, window } = facade(tris, LOGGIA_START, LOGGIA_END, base)
  const crown = LOGGIA * h,
    spring = crown - 2.95,
    depth = -2.25
  quad(0, length, -0.5, crown, PLASTER, depth)
  quad(0, length, crown, h - 0.36, 0xd6a980, 0.22)
  quad(0, length, crown, 0.49 * h, TRIM, 0.26)
  quad(0, length, h - 0.34, h, TRIM, 0.26)
  for (const s of [0, length]) {
    tris.face(
      point(s, -0.5, depth),
      point(s, -0.5, 0.22),
      point(s, crown, 0.22),
      point(s, crown, depth),
      [s === 0 ? 1 : -1, 0, 0],
      PLASTER,
    )
  }
  for (let i = 0; i < 10; i++) {
    const bay = length / 10,
      s = (i + 0.5) * bay,
      r = bay / 2 - 0.46
    for (let k = 0; k < 12; k++) {
      const end = (j: number) => {
        const angle = Math.PI * (1 - j / 12)
        return [s + r * Math.cos(angle), spring + r * Math.sin(angle)] as const
      }
      const [a, y] = end(k),
        [c, z] = end(k + 1)
      tris.quad(
        point(a, y, 0.22),
        point(c, z, 0.22),
        point(c, crown, 0.22),
        point(a, crown, 0.22),
        PLASTER,
      )
      tris.quad(point(a, y, depth), point(c, z, depth), point(c, z, 0.22), point(a, y, 0.22), TRIM)
    }
    for (const [a, c] of [
      [s - bay / 2, s - r],
      [s + r, s + bay / 2],
    ] as const) {
      quad(a, c, -0.5, crown, TRIM, 0.22)
      const pier = a < s ? c : a
      tris.face(
        point(pier, -0.5, depth),
        point(pier, -0.5, 0.22),
        point(pier, spring, 0.22),
        point(pier, spring, depth),
        [a < s ? -1 : 1, 0, 0],
        TRIM,
      )
    }
    quad(s - 0.78, s + 0.78, 0.02, spring - 0.13, DARK, depth + 0.04)
    window(s, h * 0.56, h * 0.7, 0.59, false, 0.22)
    if (i !== 5) window(s, h * 0.8, h * 0.91, 0.53, false, 0.22)
  }
  disc(length * 0.55, h * 0.87, 0.73, BRICK, 0.27)
  disc(length * 0.55, h * 0.87, 0.63, TRIM, 0.29)
  quad(length * 0.55 - 0.035, length * 0.55 + 0.035, h * 0.87, h * 0.87 + 0.41, DARK, 0.32)
}

const squareBusiness = (tris: Triangles, id: number): void => {
  const cafe = id === 153198438
  const a: Point = cafe ? [-43.3, -207.4] : [-58.4, -199.3]
  const b: Point = cafe ? [-36.1, -213.6] : [-49.5, -205.8]
  const center = cafe ? 6.05 : 1.65
  const { quad, point } = facade(tris, a, b, terrainY(...a))
  const width = cafe ? 1.25 : 1.45
  quad(center - width - 0.15, center + width + 0.15, -0.3, 2.85, TRIM, 0.24)
  quad(center - width, center + width, -0.3, 2.61, 0x455657, 0.27)
  for (const mullion of [-0.48, 0.48])
    quad(center + mullion - 0.045, center + mullion + 0.045, -0.3, 2.61, DARK, 0.3)
  quad(center - width, center + width, 2.61, 2.96, cafe ? 0x765040 : 0x67423b, 0.31)
  for (const s of [center - 1.1, center + 0.85]) {
    const [x, , z] = point(s, 0, 1.75)
    const base = terrainY(x, -z)
    prism(tris, x - 0.055, -z, base, x + 0.055, -z, base, 0, 0.11, 0, 0.72, DARK)
    prism(tris, x - 0.38, -z, base, x + 0.38, -z, base, 0, 0.68, 0.72, 0.81, 0xa58164)
    for (const d of [-0.61, 0.61])
      prism(tris, x - 0.18, -z + d, base, x + 0.18, -z + d, base, 0, 0.34, 0.32, 0.48, DARK)
  }
}

const abbey = (tris: Triangles, eave: number): void => {
  const nave = facade(tris, [964.4, -815.5], [1001.5, -827.7], eave)
  const { length, point: p, quad, disc, triangle } = nave
  quad(0, length, -0.2, 5.3, 0xb48468)
  tris.quad(p(length, -0.2, -11), p(0, -0.2, -11), p(0, 5.3, -11), p(length, 5.3, -11), 0xb48468)
  for (const s of [0, length]) {
    tris.face(
      p(s, -0.2, 0),
      p(s, -0.2, -11),
      p(s, 5.3, -11),
      p(s, 5.3, 0),
      [s === 0 ? -1 : 1, 0, 0],
      BRICK,
    )
    const gable = [p(s, 5.3, 0), p(s, 5.3, -11), p(s, 7.7, -5.5)] as const
    if (s === 0) triangle(gable[1], gable[0], gable[2], BRICK)
    else triangle(...gable, BRICK)
  }
  tris.face(p(0, 5.3, 0), p(length, 5.3, 0), p(length, 7.7, -5.5), p(0, 7.7, -5.5), [0, 1, 0], TILE)
  tris.face(
    p(0, 7.7, -5.5),
    p(length, 7.7, -5.5),
    p(length, 5.3, -11),
    p(0, 5.3, -11),
    [0, 1, 0],
    TILE,
  )
  for (const s of [7, 17, 27, 35]) disc(s, 2.6, 0.99, TRIM, 0.13)

  // The dome is enclosed in the windowed octagonal drum over the presbytery.
  const point = (n: number, radius: number, h: number): Vertex => {
    const a = Math.PI / 8 + (n * Math.PI) / 4
    return [1006 + radius * Math.cos(a), eave + h, -(-818 + radius * Math.sin(a))]
  }
  const rings = [
    [-0.8, 5.6],
    [6.8, 5.6],
    [7, 5.15],
    [12.1, 5.15],
    [12.25, 5.55],
    [14.1, 0.46],
    [14.4, 0.06],
  ] as const
  for (let row = 1; row < rings.length; row++) {
    const [a, r] = rings[row - 1]!,
      [b, s] = rings[row]!
    for (let k = 0; k < 8; k++)
      tris.quad(
        point(k, r, a),
        point(k + 1, r, a),
        point(k + 1, s, b),
        point(k, s, b),
        row < 5 ? 0xb48468 : TILE,
      )
  }
  for (let k = 0; k < 8; k++) {
    const [x, , z] = point(k, 5.15, 0),
      [a, , b] = point(k + 1, 5.15, 0)
    const front = facade(tris, [x, -z], [a, -b], eave)
    front.window(front.length / 2, 8.6, 10.85, 0.79)
  }
}

/** Street-facing masonry and roofline details of the buildings whose real geometry is identifiable. */
export const drawCesenaLandmark = (sink: Sink, b: Building, { eave, roof }: Look): void => {
  const tris = sink.solid
  switch (b.id) {
    case 1083815:
      rocca(tris, b, eave + roof.rise)
      break
    case 185180766:
      station(sink, b, eave)
      break
    case 153198387:
      library(tris, eave)
      break
    case 153199080:
      palazzo(tris, b, eave)
      break
    case 153198438:
    case 153200766:
      squareBusiness(tris, b.id)
      break
    case 2468872:
      abbey(tris, eave)
      break
  }
}
