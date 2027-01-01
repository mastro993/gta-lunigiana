/**
 * The details a recipe asks for beyond its walls, its openings and its roof (`Details` in
 * `materials.ts`), each a few faces of the chunk's solid mesh: they stand on the surveyed footprint
 * and height and move no opening, so a change to one is a reload.
 *
 * @module render/buildings/details
 */
import type { Building } from "../../sim/map/index.ts"
import type { Sink, Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { type Balcony, balconiesOf, drawBalconies } from "./balconies.ts"
import { type Club, clubOf, drawClub } from "./beach-club.ts"
import { CHIMNEY, type Chimney, chimneysOf } from "./chimneys.ts"
import { drawChurchFront } from "./church-front.ts"
import { drawCorbels, drawCornices, drawHoops } from "./courses.ts"
import { doorEdge } from "./facades.ts"
import { drawFrontage, type Frontage, frontageOf } from "./frontage.ts"
import { drawBars, drawSkylights } from "./glass.ts"
import type { Look } from "./materials.ts"
import { drawOpenFront, type OpenFront, openFrontOf } from "./open-front.ts"
import { drawOverDoor } from "./over-door.ts"
import { drawStairs, type Stairs, stairsOf } from "./stairs.ts"
import { drawTerrace } from "./terrace.ts"
import { drawBattlements, drawBelfry } from "./towers.ts"
import { block, pointOn, type Wall, wallsOf } from "./walls.ts"

/** Draws `chimney` in the colour of its house's walls, `hex`, under a cap of dark stone. */
const drawChimney = (
  tris: Triangles,
  { x, y, ux, uy, foot, cap, top }: Chimney,
  hex: number,
): void => {
  // A line along the ridge through its middle.
  const line: Wall = { ax: x, ay: y, dx: ux, dy: uy, len: 1 },
    stack = [-CHIMNEY.stack, CHIMNEY.stack] as const,
    lid = [-CHIMNEY.cap, CHIMNEY.cap] as const
  block(tris, line, stack, stack, foot, cap, hex)
  block(tris, line, lid, lid, cap, top, PALETTE.stoneDark)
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
    { details } = look,
    main = b.annexOf === undefined
  if (open !== undefined) drawOpenFront(tris, b, open)
  if (frontage !== undefined) {
    drawFrontage(sink, b, frontage)
    drawOverDoor(tris, b, look, frontage)
  }
  drawBalconies(tris, look, balconies)
  if (club !== undefined) drawClub(tris, b, look, club)
  if (look.terrace) drawTerrace(tris, b, look)
  for (const chimney of chimneysOf(b, look)) drawChimney(tris, chimney, look.wallHex)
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
