/**
 * The map's street lamps as the renderer finds and draws them: where each hangs is baked by the build
 * (render/sky/lamp-places). A lamp is drawn into its chunk like any static piece: bracket, cap, body and
 * foot solid, the glass in the glow layer (lit at night, not drawn by day, when the dark body inside
 * it shows). `lampsIn` finds those of the tiles in memory for the night lights.
 *
 * @module render/sky/lamps
 */
import { ANCHOR, type Lamp } from "../../sim/map/index.ts"
import { cellGrid, queryCells } from "../../sim/map/lattice.ts"
import { derived, residentTile, type Tile, tilesOver } from "../../sim/map/tiles.ts"
import type { Piece, Sink } from "../geometry.ts"
import { groundY, yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { block } from "../ribbons.ts"
import { ARM, HANG, type StreetLamp } from "./lamp-places.ts"

/** How far over the lantern's centre its bracket reaches, m. */
export const BRACKET_TOP = HANG + 0.12

/** The lamp as the renderer holds it (`StreetLamp`): its height in render y in place of its z. */
export const streetLampOf = ({ z, ...lamp }: Lamp): StreetLamp => ({ ...lamp, h: yOf(z) })

/** Cell side of the lamps' broad phase, m. */
const LAMP_CELL = 32

/** One tile's lamps, each with its id, and their grid on the lattice of `LAMP_CELL` m cells from `ANCHOR`. */
interface TileLamps {
  readonly ids: ReadonlyArray<number>
  readonly lamps: ReadonlyArray<StreetLamp>
  readonly grid: ReturnType<typeof cellGrid>
}

/** A tile's lamps as street lamps and their grid, made on first use. */
const lampsOfTile = derived((tile: Tile): TileLamps => {
  const { ids, items } = tile.data.lamps,
    lamps = items.map(streetLampOf)
  return {
    ids,
    lamps,
    grid: cellGrid(
      lamps.length,
      (k) => [lamps[k]!.x, lamps[k]!.y, lamps[k]!.x, lamps[k]!.y],
      ids,
      ANCHOR,
      LAMP_CELL,
    ),
  }
})

/**
 * Lamp broad phase over the tiles in memory (`LAMP_CELL` m cells): calls `visit` with the id (its
 * index in the whole map's list) and the lamp of every lamp in a cell the box overlaps; run the
 * exact test. `visit` must not query again.
 */
export const lampsIn = (
  minX: number,
  minY: number,
  maxX: number,
  maxY: number,
  visit: (id: number, lamp: StreetLamp) => void,
): void => {
  const held: Array<TileLamps> = []
  for (const key of tilesOver(minX, minY, maxX, maxY)) {
    const tile = residentTile(key)
    if (tile !== undefined) held.push(lampsOfTile(tile))
  }
  queryCells(
    held.map((h) => h.grid),
    ANCHOR,
    LAMP_CELL,
    minX,
    minY,
    maxX,
    maxY,
    (g, k) => visit(held[g]!.ids[k]!, held[g]!.lamps[k]!),
  )
}

/** Half sizes of the lantern's glass, m (out, up, across); its solid body stands 2 cm inside it. */
const GLASS = { out: 0.14, up: 0.18, side: 0.14 } as const

/**
 * One lamp into a chunk: the iron bracket from the wall, or the grey steel pole (standing on the ground under it, a
 * platform's top) and the bracket from its top, the lantern's cap, body and foot (solid), its glass (glow). By day the glass is not drawn and the dark body
 * keeps the lantern whole; at night the glass covers it.
 */
const drawLamp = (sink: Sink, lamp: StreetLamp): void => {
  const x = lamp.x,
    z = -lamp.y,
    ux = lamp.nx,
    uz = -lamp.ny,
    bracket = lamp.h + HANG,
    top = lamp.h + BRACKET_TOP,
    iron = PALETTE.lanternIron,
    holder = lamp.kind === "pole" ? PALETTE.signalPole : iron
  if (lamp.kind === "pole") {
    const px = x - ux * ARM,
      pz = z - uz * ARM,
      foot = groundY(px, -pz)
    block(sink.solid, px, (foot + top) / 2, pz, ux, uz, 0.06, (top - foot) / 2, 0.06, holder)
  }
  block(
    sink.solid,
    x - ux * (ARM / 2),
    bracket + 0.06,
    z - uz * (ARM / 2),
    ux,
    uz,
    ARM / 2 + 0.06,
    0.06,
    0.06,
    holder,
  )
  block(sink.solid, x, lamp.h + 0.23, z, ux, uz, 0.19, 0.05, 0.19, iron)
  block(
    sink.solid,
    x,
    lamp.h,
    z,
    ux,
    uz,
    GLASS.out - 0.02,
    GLASS.up,
    GLASS.side - 0.02,
    PALETTE.windowGlass,
  )
  block(sink.solid, x, lamp.h - 0.22, z, ux, uz, 0.1, 0.04, 0.1, iron)
  block(sink.glow, x, lamp.h, z, ux, uz, GLASS.out, GLASS.up, GLASS.side, PALETTE.lampLight)
}

/** The lamp as a piece anchored at its lantern (it goes whole into that chunk, its pole too). */
export const lampPiece = (lamp: StreetLamp): Piece => ({
  pts: [lamp.x, lamp.y],
  draw: (at) => drawLamp(at(lamp.x, lamp.y), lamp),
})
