/**
 * What a building's sign looks like (`Sign`): a board of one colour with a stripe of another over the
 * door, no text, a pharmacy's green cross on it, and by the Poste's door a red letter box. Each lit
 * part is a solid, which shows by day, under a pane of its own colour in the glow layer, which is
 * drawn at night alone.
 *
 * @module render/buildings/signs
 */
import type { Sign } from "../../sim/map/building-types.ts"
import type { Sink } from "../geometry.ts"
import { PALETTE } from "../palette.ts"
import type { Board, Choice } from "./materials.ts"
import { block, panel, type Span, type Wall } from "./walls.ts"

/** What a tenant shows on the front. */
interface Trade {
  /** Its board over the door; shops with no trade of their own have none. */
  readonly board?: Board
  /** Whether a green cross stands on the board. */
  readonly cross?: true
  /** Whether a letter box stands by the door. */
  readonly letterBox?: true
  /** How far its shop windows reach each way from the door, m: none on an office's or a hotel's front, which keeps its own. */
  readonly windows?: number
  /** The canvas over its shop windows, by the building's id. */
  readonly awnings?: Choice
}

const { marbleWhite: white } = PALETTE
/** How far one shop reaches each way from its door, m. */
const SHOP = 5
const AWNINGS: Choice = [
  PALETTE.awningRed,
  PALETTE.awningGreen,
  PALETTE.awningCream,
  PALETTE.awningBlue,
]

/** What each sign shows: the trades' own colours in Italy where they have one, else design values. */
export const TRADES: Record<Sign, Trade> = {
  post: { board: { hex: PALETTE.signYellow, stripe: PALETTE.posteBlue }, letterBox: true },
  pharmacy: { board: { hex: white, stripe: PALETTE.pharmacyGreen }, cross: true, windows: SHOP },
  bank: { board: { hex: PALETTE.bankGreen, stripe: white }, windows: SHOP },
  bar: {
    board: { hex: PALETTE.signalRed, stripe: white },
    windows: SHOP,
    awnings: [PALETTE.awningRed],
  },
  shop: { board: { hex: white, stripe: PALETTE.awningBlue }, windows: SHOP, awnings: AWNINGS },
  hotel: { board: { hex: PALETTE.hotelRed, stripe: white } },
  tobacco: { board: { hex: PALETTE.tobaccoBlue, stripe: white }, windows: SHOP },
  // A row of shops, all along the front.
  shopfront: { windows: Number.POSITIVE_INFINITY, awnings: AWNINGS },
}

/** How far a board and the cross on it stand out from the wall, and a pane before what it lights, m. */
const OUT = { board: 0.2, cross: 0.3, pane: 0.03 } as const
/** A stripe: its share of the board's height, and the board left bare at each end, m. */
const STRIPE = { share: 0.4, end: 0.6 } as const
/** The cross: half its arms' length and half their width at the most, m. */
export const CROSS = { arm: 0.7, half: 0.25 } as const
/** The letter box: how far from the door and how wide, how far out and how tall, m. */
const BOX = { off: 0.3, wide: 0.5, out: 0.4, tall: 1.3 } as const

/** Draws a flat sign `out` m off `wall`, over `span` and from render y `low` to `high`, with the pane that lights it at night where it is `lit`. */
const lightBox = (
  sink: Sink,
  wall: Wall,
  span: Span,
  out: number,
  [low, high]: Span,
  hex: number,
  lit: boolean,
): void => {
  block(sink.solid, wall, span, [0, out], low, high, hex)
  if (lit) panel(sink.glow, wall, span, low, [high, high], hex, out + OUT.pane)
}

/** Draws the board `board` on `wall`, over `span` and from render y `low` to `high`, with a cross on it whose arms are `cross` m long from its middle where given; `lit` at night unless its building is out of use. */
export const drawBoard = (
  sink: Sink,
  wall: Wall,
  span: Span,
  heights: Span,
  { hex, stripe }: Board,
  cross: number | undefined,
  lit: boolean,
): void => {
  const [low, high] = heights,
    middle = (low + high) / 2,
    s = (span[0] + span[1]) / 2,
    half = ((high - low) * STRIPE.share) / 2,
    along = [span[0] + STRIPE.end, span[1] - STRIPE.end] as const,
    tops = [middle + half, middle + half] as const
  lightBox(sink, wall, span, OUT.board, heights, hex, lit)
  panel(sink.solid, wall, along, middle - half, tops, stripe, OUT.board + OUT.pane)
  if (lit) panel(sink.glow, wall, along, middle - half, tops, stripe, OUT.board + 2 * OUT.pane)
  if (cross === undefined) return
  const wide = (CROSS.half * cross) / CROSS.arm
  for (const [across, up] of [
    [wide, cross],
    [cross, wide],
  ] as const)
    lightBox(
      sink,
      wall,
      [s - across, s + across],
      OUT.cross,
      [middle - up, middle + up],
      PALETTE.pharmacyGreen,
      lit,
    )
}

/** Draws the Poste's letter box on `wall`, past the door's side `s` m along it, on the ground at render y `ground`. */
export const drawLetterBox = (sink: Sink, wall: Wall, s: number, ground: number): void =>
  block(
    sink.solid,
    wall,
    [s + BOX.off, s + BOX.off + BOX.wide],
    [0, BOX.out],
    ground - 0.2,
    ground + BOX.tall,
    PALETTE.signalRed,
  )
