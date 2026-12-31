/**
 * The details a recipe asks for beyond its walls, its openings and its roof (`Details` in
 * `materials.ts`), each a few faces of the chunk's solid mesh: they stand on the surveyed footprint
 * and height and move no opening, so a change to one is a reload.
 *
 * @module render/buildings/details
 */
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import type { Sink, Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { type Balcony, balconiesOf, drawBalconies } from "./balconies.ts"
import { type Club, clubOf, drawClub } from "./beach-club.ts"
import { drawChurchFront } from "./church-front.ts"
import { drawCorbels, drawCornices, drawHoops } from "./courses.ts"
import { doorEdge } from "./facades.ts"
import { drawFrontage, type Frontage, frontageOf } from "./frontage.ts"
import { drawBars, drawSkylights } from "./glass.ts"
import type { Look } from "./materials.ts"
import { drawOpenFront, type OpenFront, openFrontOf } from "./open-front.ts"
import { drawOverDoor } from "./over-door.ts"
import type { Wing } from "./roofs.ts"
import { drawStairs, type Stairs, stairsOf } from "./stairs.ts"
import { drawTerrace } from "./terrace.ts"
import { drawBattlements, drawBelfry } from "./towers.ts"
import { block, pointOn, type Wall, wallsOf } from "./walls.ts"

/** What a building's id draws of its details, apart from its look's (`recipes.ts`). */
const DRAW = { place: 41, side: 42 } as const

/** A chimney: half its stack's and its cap's width, its height over the ridge, its cap's, and how far off the ridge it stands, m. */
const CHIMNEY = { stack: 0.35, cap: 0.5, over: 0.7, lid: 0.25, off: 0.8 } as const
/** Ridge kept from a gable to a chimney's middle, m. */
const GABLE = 0.9

/** A ridge chimneys stand beside: from `from` m along (ux, uy) from (cx, cy), `run` m long, `rise` m over the eaves between slopes `pitch` m a metre, which stand `w` m in from their walls. */
interface Ridge {
  readonly cx: number
  readonly cy: number
  readonly ux: number
  readonly uy: number
  readonly from: number
  readonly run: number
  readonly pitch: number
  readonly w: number
}

/** The ridge of `wing`, kept from its ends: by its depth from a hip, by GABLE from a gable. */
const wingRidge = ({ cx, cy, ux, uy, l, w, pitch, ends }: Wing): Ridge => {
  const kept = ends.map((end) => (end === "hip" ? w : GABLE)) as [number, number],
    run = 2 * l - kept[0] - kept[1]
  return { cx, cy, ux, uy, from: run > 0 ? -l + kept[0] : (kept[0] - kept[1]) / 2, run, pitch, w }
}

/** The chimneys of `b`, `count` of them, beside its `ridge`, at places its id draws. */
const drawChimneys = (
  tris: Triangles,
  b: Building,
  { cx, cy, ux, uy, from, run, pitch, w }: Ridge,
  { eave, wallHex }: Look,
  count: number,
): void => {
  const off = Math.min(CHIMNEY.off, w / 3),
    ridge = eave + pitch * w
  for (let k = 0; k < count; k++) {
    const at = (k + 0.15 + 0.7 * hash01(b.id, k, DRAW.place)) / count,
      u = run > 0 ? from + run * at : from,
      v = hash01(b.id, k, DRAW.side) < 0.5 ? off : -off,
      // A line along the ridge through the chimney's middle.
      line: Wall = { ax: cx + ux * u - uy * v, ay: cy + uy * u + ux * v, dx: ux, dy: uy, len: 1 },
      stack = [-CHIMNEY.stack, CHIMNEY.stack] as const,
      cap = [-CHIMNEY.cap, CHIMNEY.cap] as const,
      high = ridge + CHIMNEY.over
    // Its foot lies under the lowest slope round it.
    block(tris, line, stack, stack, ridge - pitch * 2 * (off + CHIMNEY.cap), high, wallHex)
    block(tris, line, cap, cap, high, high + CHIMNEY.lid, PALETTE.stoneDark)
  }
}

/** A woodpile: its height, how far out it stands, its most length and the wall it keeps from the corners, m. */
const PILE = { height: 1.2, out: 0.8, length: 3.5, corner: 0.4 } as const

/** The chestnut wood stacked against the longest wall of a metato but its door's, for its slow fire. */
const drawWoodpile = (tris: Triangles, b: Building): void => {
  const front = doorEdge(b)
  let wall: Wall | undefined
  for (const [k, w] of wallsOf(b.outer).entries())
    if (k !== front && b.shared?.includes(k) !== true && w.len > (wall?.len ?? 2)) wall = w
  if (wall === undefined) return
  const middle = wall.len / 2,
    half = Math.min(PILE.length / 2, middle - PILE.corner),
    ground = [-half, half].map((s) => terrainY(...pointOn(wall, middle + s, 1)))
  block(
    tris,
    wall,
    [middle - half, middle + half],
    [0, PILE.out],
    Math.min(...ground) - 0.3,
    Math.max(...ground) + PILE.height,
    PALETTE.shutterBrown,
  )
}

/** The details of one building that take windows' places: worked out once, before its openings are drawn. */
export interface Fittings {
  readonly stairs: Stairs | undefined
  /** A hay barn's open front, which leaves nothing else on it. */
  readonly open: OpenFront | undefined
  readonly frontage: Frontage | undefined
  readonly balconies: ReadonlyArray<Balcony>
  readonly club: Club | undefined
}

/** The fittings of `b`, drawn as `look`. */
export const fittingsOf = (b: Building, look: Look): Fittings => {
  const open = look.details.openFront === true ? openFrontOf(b, look.eave) : undefined,
    frontage = open === undefined ? frontageOf(b, look) : undefined
  return {
    stairs: look.stairs ? stairsOf(b, look.eave) : undefined,
    open,
    frontage,
    balconies: balconiesOf(b, look, frontage),
    club: look.details.club === true ? clubOf(b) : undefined,
  }
}

/** Draws the details of `b`: its `fittings`, and what else its look carries. An annex has no chimney or front of its own. */
export const drawDetails = (
  sink: Sink,
  b: Building,
  look: Look,
  { stairs, open, frontage, balconies, club }: Fittings,
): void => {
  const tris = sink.solid,
    { details, roof, chimneys } = look,
    main = b.annexOf === undefined
  if (open !== undefined) drawOpenFront(tris, b, open)
  if (frontage !== undefined) {
    drawFrontage(sink, b, frontage)
    drawOverDoor(tris, b, look, frontage)
  }
  drawBalconies(tris, look, balconies)
  if (club !== undefined) drawClub(tris, b, look, club)
  if (look.terrace) drawTerrace(tris, b, look)
  if (main && chimneys > 0 && (roof.form === "hip" || roof.form === "gable"))
    drawChimneys(tris, b, wingRidge(roof.wings[0]!), look, chimneys)
  else if (main && chimneys > 0 && roof.form === "skeleton") {
    const { ax, ay, ux, uy, len } = roof.peak
    drawChimneys(
      tris,
      b,
      { cx: ax, cy: ay, ux, uy, from: 0, run: len, pitch: roof.pitch, w: roof.rise / roof.pitch },
      look,
      chimneys,
    )
  }
  if (stairs !== undefined) drawStairs(tris, stairs, wallsOf(b.outer)[stairs.edge]!, look)
  if (main && details.rose !== undefined) drawChurchFront(tris, b, look, details.rose)
  if (look.belfry) drawBelfry(tris, b, look)
  if (details.corbels === true) drawCorbels(tris, b, look)
  if (details.cornice === true) drawCornices(tris, b, look)
  if (details.battlements === true) drawBattlements(tris, b, look)
  if (details.skylights === true) drawSkylights(tris, b, look)
  if (details.bars === true) drawBars(tris, b, look)
  if (details.hoops === true) drawHoops(tris, b, look)
  if (details.woodpile === true) drawWoodpile(tris, b)
}
