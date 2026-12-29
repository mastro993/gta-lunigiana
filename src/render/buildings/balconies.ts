/**
 * The balconies of the modern homes, up their front and, on the blocks, their back: each hangs before
 * the windows of an upper storey, which open onto it down to its floor. They are worked out before the
 * openings are drawn and move no column of them (`facades.ts`), so a change here is a reload. Nothing
 * in the sim meets them, so each hangs as high as a door's head, over any walker's, and only where no
 * other building, road or street lantern is in its way.
 *
 * @module render/buildings/balconies
 */
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { columnsOf, doorEdge, rhythmOf, storeysOf } from "./facades.ts"
import type { Frontage } from "./frontage.ts"
import type { Balconies, Look } from "./materials.ts"
import { builtOver, lanternOver, overRoad, stripOf } from "./room.ts"
import { across, block, panel, type Span, type Wall, wallsOf } from "./walls.ts"

/** How far out one stands, m. */
const OUT = 1.1
/** Its slab's thickness and its railing's height, m. */
const SLAB = 0.25
const RAIL = 1
/** Floor past the windows it spans, each way, and wall kept from the corners, m. */
const PAST = 0.6
const CORNER = 0.25
/** Room kept clear of other buildings past it, m. */
const ROOM = 0.5
/** The back faces away from the front, to 45°, as a cosine. */
const AWAY = -Math.SQRT1_2

/** One balcony of a building. */
export interface Balcony {
  /** The edge of the outline it hangs on, and the wall it takes, m along it. */
  readonly edge: number
  readonly wall: Wall
  readonly span: Span
  /** The storey it is on, from the ground's 0, and the render y of its floor. */
  readonly storey: number
  readonly floor: number
}

/** The longest wall of `b` that faces away from its `front`, no other building against it; undefined where it has none. */
const backOf = (b: Building, walls: ReadonlyArray<Wall>, front: number): number | undefined => {
  const { dx, dy } = walls[front]!
  let back: number | undefined
  for (const [k, w] of walls.entries())
    if (
      b.shared?.includes(k) !== true &&
      w.dx * dx + w.dy * dy < AWAY &&
      w.len > (back === undefined ? 0 : walls[back]!.len)
    )
      back = k
  return back
}

/** The first and the last of the `count` columns each balcony spans: `gap` left between two, or one alone in the middle, over the door. */
const groups = (count: number, { span, gap }: Balconies): Array<readonly [number, number]> => {
  const wide = Math.min(span, count),
    many = gap === undefined ? 1 : Math.floor((count + gap) / (wide + gap)),
    step = wide + (gap ?? 0),
    from = Math.ceil((count - many * step + (gap ?? 0)) / 2)
  return Array.from({ length: many }, (_, k) => [from + k * step, from + k * step + wide - 1])
}

/** The balconies of `b`, drawn as `look`, clear of the board of its `frontage`: none on an annex. */
export const balconiesOf = (
  b: Building,
  { eave, balconies: style }: Look,
  frontage: Frontage | undefined,
): ReadonlyArray<Balcony> => {
  const { count, height } = storeysOf(b, eave),
    front = doorEdge(b),
    { windows, door } = rhythmOf(b)
  if (style === undefined || b.annexOf !== undefined || count < 2 || front < 0) return []
  const walls = wallsOf(b.outer),
    back = style.back === true ? backOf(b, walls, front) : undefined,
    found: Array<Balcony> = []
  for (const edge of back === undefined ? [front] : [front, back]) {
    const wall = walls[edge]!,
      columns = columnsOf(b, edge, wall.len),
      board = frontage?.edge === edge ? frontage.board : undefined
    if (columns.length === 0) continue
    for (const [first, last] of groups(columns.length, style)) {
      const half = windows!.w / 2 + PAST,
        span = [
          Math.max(CORNER, columns[first]!.s - half),
          Math.min(wall.len - CORNER, columns[last]!.s + half),
        ] as const,
        under = stripOf(wall, span, [0.4, OUT])
      if (builtOver(stripOf(wall, span, [0.4, OUT, OUT + ROOM]))) continue
      // At the wall too: a building may stand on a road's edge.
      if (overRoad(stripOf(wall, span, [0, 0.4, OUT]))) continue
      const least = Math.max(...under.map((at) => terrainY(...at))) + door!.h
      for (let storey = 1; storey < count; storey++) {
        const floor = eave - (count - storey) * height,
          behindBoard =
            board !== undefined &&
            floor - SLAB < board.heights[1] &&
            span[0] < board.span[1] &&
            span[1] > board.span[0]
        if (floor - SLAB < least || behindBoard) continue
        if (lanternOver(wall, span, OUT, [floor - SLAB, floor + RAIL])) continue
        found.push({ edge, wall, span, storey, floor })
      }
    }
  }
  return found
}

/** Draws a balcony `out` m deep along `span` of `wall`, its floor at render y `floor`: a slab, and a railing seen from both sides, as thin as a panel. */
export const drawBalcony = (
  tris: Triangles,
  wall: Wall,
  span: Span,
  floor: number,
  out: number,
  slab: number,
  rail: number,
): void => {
  const high = floor + RAIL
  block(tris, wall, span, [0, out], floor - SLAB, floor, slab)
  for (const inside of [false, true])
    panel(tris, wall, span, floor, [high, high], rail, out, inside)
  for (const s of span)
    for (const way of [1, -1] as const) across(tris, wall, s, [0, out], floor, high, rail, way)
}

/** Draws the `balconies` of a building of `look`. */
export const drawBalconies = (
  tris: Triangles,
  { balconies: style }: Look,
  balconies: ReadonlyArray<Balcony>,
): void => {
  for (const { wall, span, floor } of balconies)
    drawBalcony(tris, wall, span, floor, OUT, PALETTE.canopySlab, style!.rail)
}
