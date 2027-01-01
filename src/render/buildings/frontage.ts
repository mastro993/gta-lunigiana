/**
 * What a public building or a tenant puts on the front's ground storey: shop windows under awnings,
 * or a portico's arches, either side of the door, and the sign's board over it; on a house, the door
 * of its garage; and a farmhouse's loggia, on the top storey. It is worked out once, before the
 * openings are drawn, as it takes the places of the windows behind it; no column of openings moves
 * (`facades.ts`), so a change here is a reload.
 *
 * @module render/buildings/frontage
 */
import type { Building } from "../../sim/map/index.ts"
import { PERSON_HEIGHT } from "../../sim/tuning.ts"
import { hash01 } from "../../tools/geometry.ts"
import type { Sink, Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { MARGIN, OUT, doorOf } from "./doors.ts"
import { columnsOf, doorEdge, storeysOf } from "./facades.ts"
import type { Board, Choice, Look } from "./materials.ts"
import { overRoad, stripOf } from "./room.ts"
import { CROSS, drawBoard, drawLetterBox, TRADES } from "./signs.ts"
import { arch, panel, pointOn, shape, slope, type Span, type Wall, wallsOf } from "./walls.ts"

/** Wall kept between a bay and the front's corners, the door and the next bay, m. */
const PIER = 0.4
/** A shop window: the widest and the narrowest, its sill over the ground, its head over the door's foot and the least it is tall, m. */
const GLASS = { widest: 3, narrowest: 0.8, sill: 0.4, head: 2.4, least: 1 } as const
/** A portico's arch, likewise, its foot on the ground, and the stone round it, m. */
const ARCH = { widest: 2.6, narrowest: 1.4, sill: 0, head: 3, least: 2, rim: 0.2 } as const
/** A garage's door beside the house's: half its most and least width, its height, the wall kept from the corners and the door, and the most the ground may climb along it, m. */
const GARAGE = { half: 1.25, narrowest: 0.95, height: 2.2, pier: 0.35, climb: 0.5 } as const
/** A loggia's arch: the widest and the narrowest, its foot over its storey's floor, its height and the least it is tall, the least its foot stands over the ground, a door's head under it, how many a loggia has at most and the front left beside it, m. */
const LOGGIA = {
  widest: 2.2,
  narrowest: 1.4,
  sill: 0.3,
  height: 2.2,
  least: 1.6,
  over: 2.6,
  most: 3,
  beside: 2,
} as const
/** The shortest front with a public building's own board, a portico or a garage, m. */
const PUBLIC = 5
/** The least a board, a cross or an awning hangs over the ground, m: no walker's head meets it. */
const CLEAR = PERSON_HEIGHT + 0.1
/** A board: its most and least width and height, and the wall kept over what is under it and under the eaves, m. */
const BOARD = {
  wide: 4.2,
  narrow: 1.4,
  tall: 1,
  low: 0.45,
  gap: 0.1,
  eaves: 0.2,
} as const
/** An awning: how far it stands out, how far it falls to its edge, and the most and the least of the valance hung from it, m. */
const AWNING = { out: 1.1, fall: 0.3, valance: 0.25, least: 0.1 } as const
/** The awnings' and the loggia's end's hashes, apart from every other a building's id draws. */
const CANVAS = 51
const END = 52

/** One bay of a storey: the wall it takes, m along it, and the render y of its foot and head. */
interface Bay {
  readonly span: Span
  readonly foot: number
  readonly head: number
}

/** What stands on a front. */
export interface Frontage {
  readonly edge: number
  readonly wall: Wall
  /** The door's middle, m along the wall, its half width, and the render y of the ground there and of its head. */
  readonly door: {
    readonly s: number
    readonly half: number
    readonly ground: number
    readonly head: number
  }
  readonly fill: "glass" | "arches" | "garage"
  readonly bays: ReadonlyArray<Bay>
  /** The arches of a loggia, on the top storey. */
  readonly loggia: ReadonlyArray<Bay>
  readonly awnings?: Choice
  readonly letterBox: boolean
  readonly board?: Board & { readonly span: Span; readonly heights: Span; readonly cross?: number }
}

/** The wall `from` to `to` cut into bays of `widest` m at most, PIER apart; none narrower than `narrowest`. */
const cut = (from: number, to: number, widest: number, narrowest: number): Array<Span> => {
  const room = to - from
  if (room < narrowest) return []
  const count = Math.ceil((room + PIER) / (widest + PIER)),
    width = (room - (count - 1) * PIER) / count
  return Array.from({ length: count }, (_, k): Span => {
    const s = from + k * (width + PIER)
    return [s, s + width]
  })
}

/** Render y of the ceiling of the storey the street is on: the one of `b`'s whose floor is nearest the ground at the door, render y `ground`. */
const ceilingOf = (b: Building, eave: number, ground: number): number => {
  const { count, height } = storeysOf(b, eave),
    over = Math.round((eave - ground) / height) - 1
  return eave - Math.min(count - 1, Math.max(0, over)) * height
}

/** The front's bays within `reach` m of its door, each between the ground outside it and `head`. */
const baysOf = (
  wall: Wall,
  { s, half }: Frontage["door"],
  reach: number,
  head: number,
  {
    widest,
    narrowest,
    sill,
    least,
  }: { readonly [K in "widest" | "narrowest" | "sill" | "least"]: number },
): Array<Bay> => {
  const from = Math.max(PIER, s - reach),
    to = Math.min(wall.len - PIER, s + reach)
  return [
    ...cut(from, s - half - PIER, widest, narrowest),
    ...cut(s + half + PIER, to, widest, narrowest),
  ].flatMap((span) => {
    const grounds = [span[0], (span[0] + span[1]) / 2, span[1]].map((at) =>
        terrainY(...pointOn(wall, at, 1)),
      ),
      // Glass stands clear of the highest ground outside it; an arch goes down to the lowest.
      foot = sill > 0 ? Math.max(...grounds) + sill : Math.min(...grounds)
    return head - Math.max(foot, ...grounds) < least ? [] : [{ span, foot, head }]
  })
}

/** Where the board over a door hangs: over render y `over`, under `under`, and out of reach of the ground, with how long the arms of a cross on it may be there, m; undefined where that leaves it no room. */
const boardOn = (
  wall: Wall,
  s: number,
  over: number,
  under: number,
): { readonly span: Span; readonly heights: Span; readonly arm: number } | undefined => {
  const half = Math.min(BOARD.wide / 2, wall.len / 2 - 0.2)
  if (2 * half < BOARD.narrow) return undefined
  const middle = Math.min(wall.len - 0.2 - half, Math.max(0.2 + half, s)),
    span = [middle - half, middle + half] as const,
    ground = Math.max(...span.map((at) => terrainY(...pointOn(wall, at, 1)))),
    high = Math.min(Math.max(over, ground + CLEAR) + BOARD.tall, under),
    // Under low eaves it hangs before the door's head.
    low = Math.max(high - BOARD.tall, ground + CLEAR),
    at = (low + high) / 2,
    arm = Math.min(CROSS.arm, under - at, at - ground - CLEAR)
  return high - low < BOARD.low ? undefined : { span, heights: [low, high], arm }
}

/** The garage door on the wider side of a house's `door`, under render y `under`; none where that side is too narrow or the ground before it too steep. */
const garageOf = (wall: Wall, { s, half }: Frontage["door"], under: number): Array<Bay> => {
  const { half: most, narrowest, height, pier, climb } = GARAGE,
    [from, to] = s > wall.len / 2 ? [pier, s - half - pier] : [s + half + pier, wall.len - pier],
    wide = Math.min(most, (to - from) / 2),
    middle = (from + to) / 2,
    span = [middle - wide, middle + wide] as const,
    grounds = [...span, middle].map((at) => terrainY(...pointOn(wall, at, 1))),
    foot = Math.min(...grounds),
    head = Math.max(...grounds) + height
  return wide < narrowest || head - foot > height + climb || head > under
    ? []
    : [{ span, foot, head }]
}

/** The arches of a loggia at an end of the front `wall` of `b`, on its top storey: none on a house of one, nor where the ground outside climbs near them. */
const loggiaOf = (b: Building, wall: Wall, eave: number): Array<Bay> => {
  const storeys = storeysOf(b, eave),
    foot = eave - storeys.height + LOGGIA.sill,
    head = Math.min(foot + LOGGIA.height, eave - BOARD.eaves - ARCH.rim),
    room = wall.len - 2 * PIER - LOGGIA.beside,
    width = Math.min(LOGGIA.widest, room),
    step = LOGGIA.widest + PIER,
    count = Math.min(LOGGIA.most, Math.max(1, Math.floor((room + PIER) / step))),
    from = hash01(b.id, END) < 0.5 ? PIER : wall.len - PIER - (count - 1) * step - width
  if (storeys.count < 2 || head - foot < LOGGIA.least || width < LOGGIA.narrowest) return []
  const spans = Array.from({ length: count }, (_, k): Span => {
      const s = from + k * step
      return [s, s + width]
    }),
    low = spans.flat().some((s) => terrainY(...pointOn(wall, s, 1)) > foot - LOGGIA.over)
  return low ? [] : spans.map((span) => ({ span, foot, head }))
}

/** What stands on the front of `b`, drawn as `look`: its tenant's, or what its own recipe gives it; undefined where it has neither, or no front. */
export const frontageOf = (
  b: Building,
  { eave, details, portico, garage, loggia }: Look,
): Frontage | undefined => {
  const main = b.annexOf === undefined,
    trade = b.sign === undefined || details.board !== undefined ? undefined : TRADES[b.sign]
  if (b.type === "ruin" || b.type === "construction") return undefined
  const asked =
    portico || garage || loggia || details.board !== undefined || details.canopy !== undefined
  if (trade === undefined && !(main && asked)) return undefined
  const edge = doorEdge(b),
    wall = wallsOf(b.outer)[edge]
  // A canopy with no board over it, a works' or a cowshed's, needs no more front than its door.
  const least = details.canopy !== undefined && details.board === undefined ? 0 : PUBLIC
  if (wall === undefined || (trade === undefined && wall.len < least)) return undefined
  const column = columnsOf(b, edge, wall.len).find(({ door }) => door)
  if (column === undefined) return undefined
  const { s } = column,
    ground = terrainY(...pointOn(wall, s, 1)),
    drawn = doorOf(b, wall, column, eave),
    door = { s, half: drawn?.half ?? 0, ground, head: drawn?.head ?? ground },
    under = eave - BOARD.eaves,
    board = trade === undefined ? details.board : trade.board,
    glass = trade?.windows !== undefined,
    // Glass leaves the board its room under low eaves; both leave the next storey's windows alone.
    head = Math.min(
      ground + (glass ? GLASS.head : ARCH.head),
      under - (glass && board !== undefined ? BOARD.low + BOARD.gap : 0),
      ceilingOf(b, eave, ground),
    ),
    own = trade === undefined,
    bays = glass
      ? baysOf(wall, door, trade.windows, head, GLASS)
      : own && portico
        ? baysOf(wall, door, Number.POSITIVE_INFINITY, head, ARCH)
        : // A garage opens onto a road.
          own && garage && b.front !== undefined
          ? garageOf(wall, door, eave - MARGIN)
          : [],
    over =
      Math.max(
        door.head,
        glass ? head : ground,
        details.canopy === undefined ? ground : door.head + 0.4,
      ) + BOARD.gap,
    hung = board === undefined ? undefined : boardOn(wall, s, over, under)
  return {
    edge,
    wall,
    door,
    fill: glass ? "glass" : garage ? "garage" : "arches",
    bays,
    loggia: trade === undefined && loggia ? loggiaOf(b, wall, eave) : [],
    letterBox: trade?.letterBox === true && drawn !== undefined,
    ...(trade?.awnings === undefined || b.disused === true ? {} : { awnings: trade.awnings }),
    ...(board === undefined || hung === undefined
      ? {}
      : {
          board: {
            ...board,
            span: hung.span,
            heights: hung.heights,
            ...(trade?.cross === true ? { cross: hung.arm } : {}),
          },
        }),
  }
}

/** Whether `frontage` stands before an opening of its wall, `half` m each way from `s`, from render y `sill` to `head`: a shop window or an arch takes its place, or a loggia's, or the board covers it. */
export const covers = (
  { bays, loggia, board }: Frontage,
  s: number,
  half: number,
  sill: number,
  head: number,
): boolean => {
  const meets = ([s0, s1]: Span) => s + half > s0 && s - half < s1
  return (
    bays.some((bay) => sill < bay.head + MARGIN && meets(bay.span)) ||
    loggia.some((bay) => head > bay.foot - MARGIN && meets(bay.span)) ||
    (board !== undefined && sill < board.heights[1] && head > board.heights[0] && meets(board.span))
  )
}

/** Draws the arch in `bay`, dark in its stone rim. */
const drawArch = (tris: Triangles, wall: Wall, { span, foot, head }: Bay): void => {
  const s = (span[0] + span[1]) / 2,
    half = (span[1] - span[0]) / 2
  shape(tris, wall, arch(s, half, foot, head + ARCH.rim), PALETTE.limestone, OUT.wall)
  shape(tris, wall, arch(s, half - ARCH.rim, foot, head), PALETTE.archDark, OUT.over)
}

/** Draws the awning of `hex` over `bay`, but where it would hang over a road or a walker's head would meet it. */
const drawAwning = (tris: Triangles, wall: Wall, { span, head }: Bay, hex: number): void => {
  const { out, fall, valance, least } = AWNING,
    along = [span[0] - 0.1, span[1] + 0.1] as const,
    high = head + 0.1,
    edge = high - fall,
    strip = stripOf(wall, along, [0, out / 2, out]),
    drop = Math.min(valance, edge - CLEAR - Math.max(...strip.map((at) => terrainY(...at))))
  if (drop < least || overRoad(strip)) return
  slope(tris, wall, along, [0, out], [high, edge], hex)
  panel(tris, wall, along, edge - drop, [edge, edge], hex, out)
}

/** Draws what stands on the front of `b`: lit at night unless it is out of use, when its shop windows' shutters are down. */
export const drawFrontage = (
  sink: Sink,
  b: Building,
  { wall, door, fill, bays, loggia, awnings, letterBox, board }: Frontage,
): void => {
  const lit = b.disused !== true
  for (const [k, bay] of bays.entries()) {
    const { span, foot, head } = bay,
      heads = [head, head] as const
    if (fill === "arches") {
      drawArch(sink.solid, wall, bay)
      continue
    }
    if (fill === "garage") {
      panel(sink.solid, wall, span, foot, heads, PALETTE.garageDoor, OUT.wall)
      continue
    }
    panel(
      sink.solid,
      wall,
      span,
      foot,
      heads,
      lit ? made(CODE.pane, PALETTE.windowGlass) : made(CODE.inset, PALETTE.rollerShutter),
      OUT.wall,
    )
    if (lit) panel(sink.glow, wall, span, foot, heads, PALETTE.windowLit, OUT.over)
    if (awnings !== undefined) {
      // One shop's canvas is of one colour; a row of shops' each its own.
      const draw = hash01(b.id, board === undefined ? k : 0, CANVAS)
      drawAwning(sink.solid, wall, bay, awnings[Math.floor(draw * awnings.length)]!)
    }
  }
  for (const bay of loggia) drawArch(sink.solid, wall, bay)
  if (letterBox) drawLetterBox(sink, wall, door.s + door.half, door.ground)
  if (board !== undefined) drawBoard(sink, wall, board.span, board.heights, board, board.cross, lit)
}
