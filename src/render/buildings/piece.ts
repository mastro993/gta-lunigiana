/**
 * A building drawn: its walls up to its roof, the windows and doors on them, and the roof, each as
 * its look says (`recipes.ts`) and its openings stand (`facades.ts`). Half the windows of a building
 * in use are lit at night, by a pane in the glow layer, which is not drawn by day: the shutters or
 * the dark glass behind it show then.
 *
 * @module render/buildings/piece
 */
import type { BuildingType } from "../../sim/map/building-types.ts"
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import { boxOver, type Piece, type Sink, type Triangles } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import {
  cesenaWallBase,
  customCesenaFacade,
  drawCesenaLandmark,
  STATION_FORECOURT_READS,
} from "./cesena-landmarks.ts"
import {
  cesenaTheater,
  drawCesenaTheater,
  theaterGroundReads,
  theaterWallBase,
} from "./cesena-theaters.ts"
import { columnsOf, rhythmOf, storeysOf, type Windows } from "./facades.ts"
import { type Look, lookOf } from "./recipes.ts"
import { drawRoof } from "./roof-mesh.ts"
import { wallTop } from "./roofs.ts"

/** Share of windows lit at night. */
const LIT = 0.5
/** Share of the lit windows in amber light rather than warm white. */
const AMBER = 0.3
/** Types nobody lives or works in: no window of theirs lights up at night, nor one of a building out of use. */
const DARK: ReadonlySet<BuildingType> = new Set<BuildingType>([
  "barn",
  "metato",
  "ruin",
  "construction",
  "bell-tower",
  "tower",
  "castle",
])

/** How far a building's walls reach under its lowest ground, m. */
const FOOTING = 0.5
/** The least height a door is drawn at, m: where the ground outside climbs nearer the eaves it has none. */
const DOOR = 1.7
/** Wall kept between a window and the ground, the eaves, the floor over it or a door under it, m. */
const MARGIN = 0.2
/** How far an opening stands out from its wall, and what covers it (a lit pane, a roller shutter), m. */
const OUT = { wall: 0.05, over: 0.08 } as const

/** A wall of a building's outline, `len` m long from (ax, ay) along the unit (dx, dy); its outside is to the right. */
interface Wall {
  readonly ax: number
  readonly ay: number
  readonly dx: number
  readonly dy: number
  readonly len: number
}

/** The walls of the flat ring `ring`, by edge. */
const wallsOf = (ring: ReadonlyArray<number>): Array<Wall> => {
  const walls: Array<Wall> = []
  for (let k = 0; k < ring.length; k += 2) {
    const ax = ring[k]!,
      ay = ring[k + 1]!,
      ex = ring[(k + 2) % ring.length]! - ax,
      ey = ring[(k + 3) % ring.length]! - ay,
      len = Math.hypot(ex, ey) || 1
    walls.push({ ax, ay, dx: ex / len, dy: ey / len, len })
  }
  return walls
}

/** A stretch of `wall` from `s0` to `s1` m along it, `out` m outside it, between render y `low` and the tops `high0` and `high1` at its ends. */
const panel = (
  tris: Triangles,
  { ax, ay, dx, dy }: Wall,
  [s0, s1]: readonly [number, number],
  low: number,
  [high0, high1]: readonly [number, number],
  hex: number,
  out = 0,
  inside = false,
): void => {
  const x = (s: number) => ax + dx * s + dy * out,
    z = (s: number) => -(ay + dy * s - dx * out),
    way = inside ? -1 : 1
  tris.face(
    [x(s0), low, z(s0)],
    [x(s1), low, z(s1)],
    [x(s1), high1, z(s1)],
    [x(s0), high0, z(s0)],
    [dy * way, 0, dx * way],
    hex,
  )
}

/** The walls of `b` from under the ground to its roof: up its gables, and round a flat roof both faces of its parapet. */
const drawWalls = (tris: Triangles, b: Building, { eave, roof, wallHex }: Look): void => {
  const base = yOf(b.z0) - FOOTING
  for (const ring of [b.outer, ...(b.holes ?? [])])
    for (const [edge, wall] of wallsOf(ring).entries()) {
      const { ax, ay, dx, dy, len } = wall
      const foot =
        ring === b.outer ? theaterWallBase(b, ax, ay, cesenaWallBase(b, edge, eave, base)) : base
      if (roof.form === "flat") {
        const top = eave + roof.rise,
          whole = [0, len] as const
        panel(tris, wall, whole, foot, [top, top], wallHex)
        if (top > eave + roof.floor)
          panel(tris, wall, whole, eave + roof.floor, [top, top], wallHex, 0, true)
        continue
      }
      const shared = ring === b.outer && b.shared?.includes(edge) === true,
        tops = wallTop(roof, ax, ay, ax + dx * len, ay + dy * len, shared)
      for (let k = 1; k < tops.length; k++) {
        const [t0, rise0] = tops[k - 1]!,
          [t1, rise1] = tops[k]!
        panel(tris, wall, [t0 * len, t1 * len], foot, [eave + rise0, eave + rise1], wallHex)
      }
    }
}

/** Render y of the sills of `b`'s windows, the lowest storey's first: a row to a storey, or one under the eaves. */
const sillsOf = (b: Building, windows: Windows, eave: number): Array<number> => {
  if (windows.under !== undefined) return [eave - windows.under - windows.h]
  const { count, height } = storeysOf(b, eave),
    sill = Math.min(windows.sill, height - windows.h - MARGIN)
  return Array.from({ length: count }, (_, k) => eave - (count - k) * height + sill)
}

/** Draws a quad on a wall, `half` m each way from an opening's middle, between render y `low` and `high`, `out` m out. */
type Quad = (
  tris: Triangles,
  half: number,
  low: number,
  high: number,
  hex: number,
  out: number,
) => void

/** One window of `b`, `half` m each way and from render y `sill` up; `draw` gives it what its place on the building draws by its id. */
const drawWindow = (
  sink: Sink,
  quad: Quad,
  b: Building,
  { kind, h }: Windows,
  half: number,
  sill: number,
  shutterHex: number,
  draw: (salt: number) => number,
): void => {
  const head = sill + h,
    light = DARK.has(b.type) || b.disused === true ? 1 : draw(0),
    glow = light < LIT * AMBER ? PALETTE.windowAmber : PALETTE.windowLit
  if (kind === "shutters") {
    quad(sink.solid, half, sill, head, shutterHex, OUT.wall)
    // Lit, it shows between the leaves of its open shutters.
    if (light < LIT) quad(sink.glow, half * 0.62, sill + h * 0.12, head - h * 0.12, glow, OUT.over)
    return
  }
  // A roller shutter hangs part-way over its pane, and is down on a building out of use.
  const drop = kind === "glass" ? 0 : b.disused === true ? 1 : 0.2 + 0.6 * draw(2),
    foot = head - h * drop
  if (drop < 1) quad(sink.solid, half, sill, foot, PALETTE.windowGlass, OUT.wall)
  if (drop > 0) quad(sink.solid, half, foot, head, shutterHex, OUT.over)
  if (light < LIT) quad(sink.glow, half, sill, foot, glow, OUT.over)
}

/** The windows and doors of `b`: its columns storey by storey, over the ground outside each wall. */
const drawOpenings = (sink: Sink, b: Building, { eave, shutterHex, doorHex }: Look): void => {
  const { windows, door } = rhythmOf(b),
    sills = windows === undefined ? [] : sillsOf(b, windows, eave)
  for (const [edge, wall] of wallsOf(b.outer).entries())
    for (const [k, { s, half, door: isDoor }] of columnsOf(b, edge, wall.len).entries()) {
      const quad: Quad = (tris, w, low, high, hex, out) =>
        panel(tris, wall, [s - w, s + w], low, [high, high], hex, out)
      const ground = terrainY(wall.ax + wall.dx * s + wall.dy, wall.ay + wall.dy * s - wall.dx)
      // The lowest a window's sill may stand: clear of the ground, and of a door under it.
      let clear = ground + MARGIN
      if (isDoor && door !== undefined) {
        const head = Math.min(ground + door.h, eave - MARGIN)
        if (head - ground >= DOOR) {
          quad(sink.solid, Math.min(half, door.w / 2), ground, head, doorHex, OUT.wall)
          clear = head + MARGIN
        }
      }
      if (windows === undefined) continue
      for (const [storey, sill] of sills.entries()) {
        const draw = (salt: number) => hash01(b.id, edge, k, storey, salt)
        // A sill lowered to fit a low storey puts the head at the margin, give or take a rounding.
        const fits = sill >= clear && sill + windows.h <= eave - MARGIN + 1e-6
        if (!fits || draw(1) < (windows.blind ?? 0)) continue
        drawWindow(sink, quad, b, windows, Math.min(half, windows.w / 2), sill, shutterHex, draw)
      }
    }
}

/** Building `b` as a piece anchored at its first vertex (it goes whole into that chunk), reading the ground round its footprint. */
export const buildingPiece = (b: Building): Piece => ({
  pts: [b.outer[0]!, b.outer[1]!],
  reads: b.id === 185180766 ? STATION_FORECOURT_READS : theaterGroundReads(b, boxOver(b.outer)),
  draw: (at) => {
    const sink = at(b.outer[0]!, b.outer[1]!),
      look = lookOf(b)
    drawWalls(sink.solid, b, look)
    if (!customCesenaFacade(b) && !cesenaTheater(b)) drawOpenings(sink, b, look)
    drawRoof(sink.solid, b, look.roof, look.eave, look.roofHex, look.wallHex)
    drawCesenaLandmark(sink, b, look)
    drawCesenaTheater(sink, b, look)
  },
})
