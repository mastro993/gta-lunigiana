/**
 * A building drawn: its walls up to its roof, the windows and doors on them, the roof and the details
 * (`details.ts`), each as its look says (`recipes.ts`) and its openings stand (`facades.ts`). Half
 * the windows of a building in use are lit at night, by a pane in the glow layer, which is not drawn
 * by day: the shutters or the dark glass behind it show then.
 *
 * @module render/buildings/piece
 */
import type { BuildingType } from "../../sim/map/building-types.ts"
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import { boxOver, type Piece, type Sink, type Triangles } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { drawBase } from "./base.ts"
import { drawDetails, type Fittings, fittingsOf } from "./details.ts"
import { doorOf, MARGIN, OUT } from "./doors.ts"
import { columnsOf, rhythmOf, storeysOf, type Windows } from "./facades.ts"
import { covers } from "./frontage.ts"
import type { Look } from "./materials.ts"
import type { OpenFront } from "./open-front.ts"
import { lookOf } from "./recipes.ts"
import { drawRoof } from "./roof-mesh.ts"
import { wallTop } from "./roofs.ts"
import { hides } from "./stairs.ts"
import { belfryFoot } from "./towers.ts"
import { arch, FOOTING, panel, pointOn, shape, wallsOf } from "./walls.ts"

/** The number building `b` and its annexes share on their vertices (`Triangles.owner`), by which the see-through cut takes them whole: its map id, a whole number a float tells exactly. */
export const ownerOf = (b: Building): number => 1 + (Math.abs(b.annexOf ?? b.id) % 16777213)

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

/** Types whose windows are holes: a ruin has lost its glass, a building site has none yet. */
const UNGLAZED: ReadonlySet<BuildingType> = new Set<BuildingType>(["ruin", "construction"])

/** A French window's step over its balcony's floor, m. */
const STEP = 0.1

/** The walls of `b` from under the ground to its roof, but over its `open` front from the piers' heads: up its gables, and round a flat roof both faces of its parapet. */
const drawWalls = (
  tris: Triangles,
  b: Building,
  { eave, roof, wallHex }: Look,
  open: OpenFront | undefined,
): void => {
  for (const ring of [b.outer, ...(b.holes ?? [])])
    for (const [edge, wall] of wallsOf(ring).entries()) {
      const { ax, ay, dx, dy, len } = wall,
        base =
          open !== undefined && ring === b.outer && edge === open.edge
            ? open.head
            : yOf(b.z0) - FOOTING
      if (roof.form === "flat") {
        const top = eave + roof.rise,
          whole = [0, len] as const
        panel(tris, wall, whole, base, [top, top], wallHex)
        if (top > eave + roof.floor)
          panel(tris, wall, whole, eave + roof.floor, [top, top], wallHex, 0, true)
        continue
      }
      const shared = ring === b.outer && b.shared?.includes(edge) === true,
        tops = wallTop(roof, ax, ay, ax + dx * len, ay + dy * len, shared)
      for (let k = 1; k < tops.length; k++) {
        const [t0, rise0] = tops[k - 1]!,
          [t1, rise1] = tops[k]!
        panel(tris, wall, [t0 * len, t1 * len], base, [eave + rise0, eave + rise1], wallHex)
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
    glow = light < LIT * AMBER ? PALETTE.windowAmber : PALETTE.windowLit,
    leaf = made(CODE.inset, shutterHex)
  if (kind === "shutters") {
    quad(sink.solid, half, sill, head, leaf, OUT.wall)
    // Lit, it shows between the leaves of its open shutters.
    if (light < LIT) quad(sink.glow, half * 0.62, sill + h * 0.12, head - h * 0.12, glow, OUT.over)
    return
  }
  // A roller shutter hangs part-way over its pane, and is down on a building out of use.
  const drop = kind === "glass" ? 0 : b.disused === true ? 1 : 0.2 + 0.6 * draw(2),
    foot = head - h * drop
  if (drop < 1) {
    const code = UNGLAZED.has(b.type) ? CODE.inset : drop > 0 ? CODE.shaded : CODE.pane
    quad(sink.solid, half, sill, foot, made(code, PALETTE.windowGlass), OUT.wall)
  }
  if (drop > 0) quad(sink.solid, half, foot, head, leaf, OUT.over)
  if (light < LIT) quad(sink.glow, half, sill, foot, glow, OUT.over)
}

/** The windows and doors of `b`: its columns storey by storey, over the ground outside each wall, but where its outside stairs, its frontage or a beach club's cabins stand before them or the stairs' door takes a window's place, and none in a belfry; one on a balcony opens down to its floor. */
const drawOpenings = (
  sink: Sink,
  b: Building,
  { eave, shutterHex, doorHex, arched, belfry, rollers }: Look,
  { stairs, frontage, balconies, club }: Fittings,
): void => {
  const { windows: usual } = rhythmOf(b),
    windows: Windows | undefined = usual && rollers ? { ...usual, kind: "roller" } : usual,
    under = belfry ? belfryFoot(b, eave) : eave,
    sills = windows === undefined ? [] : sillsOf(b, windows, eave)
  for (const [edge, wall] of wallsOf(b.outer).entries())
    for (const [k, column] of columnsOf(b, edge, wall.len).entries()) {
      const { s, half } = column,
        quad: Quad = (tris, w, low, high, hex, out) =>
          panel(tris, wall, [s - w, s + w], low, [high, high], hex, out),
        door = doorOf(b, wall, column, eave)
      if (door !== undefined) {
        const { half: w, ground, head } = door
        if (arched) shape(sink.solid, wall, arch(s, w, ground, head), doorHex, OUT.wall)
        else quad(sink.solid, w, ground, head, doorHex, OUT.wall)
      }
      // The lowest a window's sill may stand: clear of the ground, and of a door under it.
      const clear = (door?.head ?? terrainY(...pointOn(wall, s, 1))) + MARGIN
      if (windows === undefined || club?.cabins.includes(edge) === true) continue
      for (const [storey, usualSill] of sills.entries()) {
        const balcony = balconies.find(
            (at) => at.edge === edge && at.storey === storey && s > at.span[0] && s < at.span[1],
          ),
          head = usualSill + windows.h,
          sill = balcony === undefined ? usualSill : balcony.floor + STEP
        const draw = (salt: number) => hash01(b.id, edge, k, storey, salt)
        // A sill lowered to fit a low storey puts the head at the margin, give or take a rounding.
        const fits = sill >= clear && head <= under - MARGIN + 1e-6
        if (!fits || draw(1) < (windows.blind ?? 0)) continue
        if (
          stairs?.edge === edge &&
          ((stairs.column === k && stairs.storey === storey) || hides(stairs, s, half, sill))
        )
          continue
        const wide = Math.min(half, windows.w / 2)
        if (frontage?.edge === edge && covers(frontage, s, wide, sill, head)) continue
        drawWindow(sink, quad, b, { ...windows, h: head - sill }, wide, sill, shutterHex, draw)
      }
    }
}

/** Building `b` as a piece anchored at its first vertex (it goes whole into that chunk), reading the ground round its footprint. */
export const buildingPiece = (b: Building): Piece => ({
  pts: [b.outer[0]!, b.outer[1]!],
  reads: boxOver(b.outer),
  draw: (at) => {
    const sink = at(b.outer[0]!, b.outer[1]!),
      look = lookOf(b),
      fittings = fittingsOf(b, look)
    sink.solid.owner = sink.glow.owner = ownerOf(b)
    drawWalls(sink.solid, b, look, fittings.open)
    // A barn open to its yard has no other opening, and no base: its floor is in sight.
    if (fittings.open === undefined) drawOpenings(sink, b, look, fittings)
    drawRoof(sink.solid, b, look.roof, look.eave, look.roofHex, look.wallHex)
    drawDetails(sink, b, look, fittings)
    if (fittings.open === undefined) drawBase(sink.solid, b)
    sink.solid.owner = sink.glow.owner = 0
  },
})
