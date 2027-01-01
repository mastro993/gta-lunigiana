/**
 * The city walls (a town's walls, a fortress's ring) as pieces the streamed world draws chunk by
 * chunk: a wall of stone along its line, its top `height` over the terrain there, its foot sunk
 * under it. And whether one stands across a sight line, for the see-through cut (render/sightline).
 *
 * @module render/city-walls
 */
import { type Barrier } from "../sim/map/index.ts"
import { ENCLOSURE_HEIGHTS } from "../sim/map/kinds.ts"
import { derived, eachTile, type Tile } from "../sim/map/tiles.ts"
import { PERSON_RADIUS } from "../sim/tuning.ts"
import type { Piece } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { CODE, made } from "./material-code.ts"
import { PALETTE } from "./palette.ts"
import { wallLinePiece } from "./wall-line.ts"

/** Half a wall's thickness, m: a person's radius, so someone against the collision wall on its line stands against its face. */
const HALF = PERSON_RADIUS
const STONE = made(CODE.stone, PALETTE.stoneMid)
/** How far the wall's foot goes under the terrain on its line, m: a face stands over a slope of 70° yet. */
const SUNK = 1
/** The longest stretch drawn with a straight top, m: the terrain's cells are 4 m. */
const STEP = 2

/** City wall `wall`'s piece, in the solid layer. */
export const cityWallPiece = ({ pts, height = 0 }: Barrier): Piece =>
  wallLinePiece(pts, {
    bands: [{ half: HALF, low: -SUNK, high: height, side: STONE, top: STONE }],
    step: STEP,
  })

/** A line in the map's frame: at `t` along, (x + dx t, y + dy t) at render height h + dh t. */
interface Line {
  readonly x: number
  readonly y: number
  readonly h: number
  readonly dx: number
  readonly dy: number
  readonly dh: number
}

/** A wall this high or lower leaves the player's head in view over it, m: the tallest enclosure of its kind's height, the hedge. */
const SEEN_OVER = ENCLOSURE_HEIGHTS.hedge

/** The walls of the tile that can hide the player: its city walls, and the garden walls and hedges OSM tags taller than a hedge; a fence is seen through. */
const tallWalls = derived(({ vectors }: Tile): ReadonlyArray<Barrier> =>
  vectors.barriers.items.filter(({ kind, height = 0 }) => kind !== "fence" && height > SEEN_OVER),
)

/** Whether `line` crosses a city wall or an enclosure as tall, between its foot and its top, short of `reach` along; it reads the tiles under that stretch. */
export const crossesWall = ({ x, y, h, dx, dy, dh }: Line, reach: number): boolean => {
  const ex = x + dx * reach,
    ey = y + dy * reach
  let crossed = false
  eachTile(Math.min(x, ex), Math.min(y, ey), Math.max(x, ex), Math.max(y, ey), (tile) => {
    if (crossed) return
    for (const { height = 0, pts } of tallWalls(tile))
      for (let k = 0; k + 3 < pts.length; k += 2) {
        const ax = pts[k]! - x,
          ay = pts[k + 1]! - y,
          sx = pts[k + 2]! - pts[k]!,
          sy = pts[k + 3]! - pts[k + 1]!,
          across = dx * sy - dy * sx,
          t = (ax * sy - ay * sx) / across,
          u = (ax * dy - ay * dx) / across
        // Parallel to the wall, `t` and `u` are no numbers and nothing is met.
        if (!(t > 0 && t <= reach && u >= 0 && u <= 1)) continue
        const over = h + dh * t - terrainY(x + dx * t, y + dy * t)
        if (over > -SUNK && over < height) crossed = true
      }
  })
  return crossed
}
