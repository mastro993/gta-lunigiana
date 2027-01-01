/**
 * The garden walls, the fences and the hedges (`isEnclosure`) as pieces the streamed world draws
 * chunk by chunk: a plastered or stone wall under a cap, a low kerb with iron posts and two rails, a
 * clipped hedge. A line's colours come from its place, so they are the same in every chunk and
 * session.
 *
 * @module render/enclosures
 */
import { hash01 } from "../sim/hash.ts"
import type { Barrier } from "../sim/map/index.ts"
import { ENCLOSURE_HEIGHTS, type EnclosureKind } from "../sim/map/kinds.ts"
import type { Piece, Triangles } from "./geometry.ts"
import { terrainY } from "./ground.ts"
import { CODE, made } from "./material-code.ts"
import { PALETTE } from "./palette.ts"
import { type Spans, wallLinePiece, type WallLook } from "./wall-line.ts"

/** How far a foot goes under the terrain on its line, m. */
const SUNK = 0.5
/** The longest stretch drawn straight, m: a terrain cell; a fence's, from post to post. */
const STEP = 4
const POSTS = 2
/** Half a wall's, its cap's, a kerb's, a rail's and a hedge's thickness, m. */
const HALF = { wall: 0.125, cap: 0.19, kerb: 0.1, rail: 0.03, hedge: 0.3 } as const
/** A cap's thickness, a kerb's height, a rail's height and a post's half side, m. */
const CAP = 0.12
const KERB = 0.3
const RAIL = 0.12
const POST = 0.06

/** What a garden wall is made of: its faces' colours, a draw each. */
const WALLS = [
  made(CODE.plaster, PALETTE.plasterCream),
  made(CODE.plaster, PALETTE.plasterSand),
  made(CODE.plaster, PALETTE.plasterFaded),
  made(CODE.plaster, PALETTE.plasterGrey),
  made(CODE.plaster, PALETTE.concreteLight),
  made(CODE.stone, PALETTE.stoneLight),
  made(CODE.stone, PALETTE.stoneMid),
] as const
/** The hedges' greens: laurel, privet, cypress. */
const HEDGES = [
  { side: made(CODE.leaves, PALETTE.forest), top: made(CODE.leaves, PALETTE.forestLight) },
  { side: made(CODE.leaves, PALETTE.forestDark), top: made(CODE.leaves, PALETTE.forest) },
  { side: made(CODE.leaves, PALETTE.conifer), top: made(CODE.leaves, PALETTE.forest) },
] as const

const pick = <T>(of: ReadonlyArray<T>, x: number, y: number): T =>
  of[Math.floor(hash01(Math.round(x * 10), Math.round(y * 10)) * of.length)]!

/** The colour of the faces of a garden wall or the sides of a hedge (`kind`) on the line `pts`, as its start picks it (`LOOKS`). */
export const enclosureHex = (kind: "wall" | "hedge", pts: ReadonlyArray<number>): number =>
  kind === "wall" ? pick(WALLS, pts[0]!, pts[1]!) : pick(HEDGES, pts[0]!, pts[1]!).side

/** A post `height` m over the terrain at map (x, y), its four sides. */
const post =
  (height: number) =>
  (tris: Triangles, x: number, y: number): void => {
    const g = terrainY(x, y),
      hex = PALETTE.railingIron
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const cx = x + dx * POST,
        cy = y + dy * POST,
        [ex, ey] = [-dy * POST, dx * POST]
      tris.face(
        [cx - ex, g, -(cy - ey)],
        [cx + ex, g, -(cy + ey)],
        [cx + ex, g + height, -(cy + ey)],
        [cx - ex, g + height, -(cy - ey)],
        [dx, 0, -dy],
        hex,
      )
    }
  }

/** How each kind looks at `height` m, its line starting at map (x, y). */
const LOOKS = {
  wall: (height, x, y) => {
    const side = pick(WALLS, x, y)
    return {
      bands: [
        { half: HALF.wall, low: -SUNK, high: height - CAP, side },
        {
          half: HALF.cap,
          low: height - CAP,
          high: height,
          side: PALETTE.stoneLight,
          top: PALETTE.stoneLight,
        },
      ],
      step: STEP,
    }
  },
  fence: (height) => {
    const rail = (high: number) => ({
      half: HALF.rail,
      low: high - RAIL,
      high,
      side: PALETTE.railingIron,
    })
    return {
      bands: [
        { half: HALF.kerb, low: -SUNK, high: KERB, side: PALETTE.concrete, top: PALETTE.concrete },
        rail(KERB + (height - KERB) * 0.55),
        rail(height),
      ],
      step: POSTS,
      post: post(height),
    }
  },
  hedge: (height, x, y) => ({
    bands: [{ half: HALF.hedge, low: -SUNK, high: height, ...pick(HEDGES, x, y) }],
    step: STEP,
  }),
} satisfies Record<EnclosureKind, (height: number, x: number, y: number) => WallLook>

/** Enclosure `barrier`'s piece, in the solid layer: a fence or a hedge with the gaps `spans` leaves in it, a garden wall whole. */
export const enclosurePiece = (
  { kind, height, pts }: Barrier & { readonly kind: EnclosureKind },
  spans?: Spans,
): Piece =>
  wallLinePiece(
    pts,
    LOOKS[kind](height ?? ENCLOSURE_HEIGHTS[kind], pts[0]!, pts[1]!),
    kind === "wall" ? undefined : spans,
  )
