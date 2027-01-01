/**
 * The stairheads on the platforms (sim/rail/stairheads), drawn: a flat roof over a concrete parapet with dark glass on it along
 * both sides and the far end, open at the mouth, and the stairs under it as treads that darken away from the mouth. The platform's
 * top has no opening, so the stairs are only coloured; the roof hides where they would be deep.
 *
 * @module render/stairheads
 */
import { inHead, STAIRHEAD, type Stairhead, stairheads } from "../sim/rail/stairheads.ts"
import { boxOver, type Piece, type Point3, type Triangles } from "./geometry.ts"
import { groundY } from "./ground.ts"
import { PALETTE } from "./palette.ts"
import { block } from "./ribbons.ts"

/** The shelter's parapet and its roof's underside over the platform, the thickness of its walls and its roof, and the roof's eaves past the walls, m. */
const SHELTER = { parapet: 0.9, under: 2.3, wall: 0.1, roof: 0.14, eaves: 0.15 } as const
/** The treads from the mouth in, each this deep, m, and how far they lie over the platform's top; past the last it is dark. */
const TREADS = {
  deep: 0.5,
  over: 0.02,
  hexes: [PALETTE.kerb, PALETTE.crossingPanel, PALETTE.ballast, PALETTE.railSteel],
} as const

/** The footprint of `head`'s roof, a map ring. */
const roofOf = (head: Stairhead): ReadonlyArray<number> => {
  const { eaves } = SHELTER,
    half = STAIRHEAD.half + eaves
  return [
    [-eaves, -half],
    [STAIRHEAD.long + eaves, -half],
    [STAIRHEAD.long + eaves, half],
    [-eaves, half],
  ].flatMap(([along, aside]) => {
    const p = inHead(head, along!, aside!)
    return [p.x, p.y]
  })
}

/** Draws `head` into `tris`. */
const draw = (tris: Triangles, head: Stairhead): void => {
  const top = groundY(head.x, head.y),
    { long, half } = STAIRHEAD,
    { parapet, under, wall, roof, eaves } = SHELTER
  /** A box centred `along` m in and `aside` m right, from `y0` to `y1` over the platform, `l` long and `w` across. */
  const box = (
    along: number,
    aside: number,
    y0: number,
    y1: number,
    l: number,
    w: number,
    hex: number,
  ) => {
    const p = inHead(head, along, aside)
    block(tris, p.x, top + (y0 + y1) / 2, -p.y, head.dx, -head.dy, l / 2, (y1 - y0) / 2, w / 2, hex)
  }
  for (const [y0, y1, hex] of [
    [-0.1, parapet, PALETTE.kerb],
    [parapet, under, PALETTE.signalBlack],
  ] as const) {
    for (const side of [-1, 1]) box(long / 2, side * (half - wall / 2), y0, y1, long, wall, hex)
    box(long - wall / 2, 0, y0, y1, wall, 2 * (half - wall), hex)
  }
  box(long / 2, 0, under, under + roof, long + 2 * eaves, 2 * (half + eaves), PALETTE.signalPole)
  const floor = (from: number, to: number, hex: number) => {
    const corner = (along: number, aside: number): Point3 => {
      const p = inHead(head, along, aside)
      return [p.x, top + TREADS.over, -p.y]
    }
    const inner = half - wall
    tris.face(
      corner(from, -inner),
      corner(to, -inner),
      corner(to, inner),
      corner(from, inner),
      [0, 1, 0],
      hex,
    )
  }
  TREADS.hexes.forEach((hex, k) => floor(k * TREADS.deep, (k + 1) * TREADS.deep, hex))
  floor(TREADS.hexes.length * TREADS.deep, long - wall, PALETTE.tunnelDark)
}

/** Every stairhead of the map, each whole in the chunk of its mouth. */
export const stairheadPieces = (): Array<Piece> =>
  stairheads().map((head) => ({
    pts: [head.x, head.y],
    reads: boxOver(roofOf(head)),
    draw: (at) => draw(at(head.x, head.y).solid, head),
  }))
