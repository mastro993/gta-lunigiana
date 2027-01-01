/**
 * Tunnel portals, drawn chunk by chunk, each whole in its chunk: a face wall and its cornice round
 * an open mouth, and a lined throat into the hill round it, or an underpass's head wall in the same
 * pieces round a flat-lintelled opening, wherever render/mouths stands one (at the railway's tunnel
 * mouths, in old stone round a single track or two, and at the road tunnels' mouths the build
 * baked one at), coloured like the road's bridges (`bridgeHex`). Through the mouth the road or the
 * track is seen running in under the throat's lining, and a car or a train going in with it, as
 * far as the dark at the throat's far end: across the whole mouth on the railway, whose tunnels
 * have only their track's first metres drawn (render/rail), and on a road only over the bore's
 * walls, between which its road runs on. The terrain inside the throat, where the hill over the
 * tunnel is lower than the throat's top, is not drawn (render/throats).
 *
 * @module render/portals
 */
import { Ops } from "@typeonce/ritmo-math"

import { MAP, type RoadInfo } from "../sim/map/index.ts"
import type { Piece } from "./geometry.ts"
import { yOf } from "./ground.ts"
import { bridgeHex } from "./lines.ts"
import { CODE, codeOf, made } from "./material-code.ts"
import { measured, type Standing, standing } from "./mouths/index.ts"
import { PALETTE } from "./palette.ts"
import { block } from "./ribbons.ts"
import { holdThroat } from "./throats.ts"

/** What a portal is built of: its face wall, cornice and throat. */
interface Stone {
  readonly face: number
  readonly cornice: number
  readonly throat: number
}
/** The railway's portals, and the small roads', tracks' and paths': old stone. */
const OLD_STONE: Stone = {
  face: made(CODE.stone, PALETTE.stoneMid),
  cornice: PALETTE.stoneLight,
  throat: made(CODE.stone, PALETTE.stoneDark),
}
/** The main, provincial and unclassified roads' portals: concrete. */
const CONCRETE: Stone = {
  face: made(CODE.plaster, PALETTE.plasterGrey),
  cornice: PALETTE.limestone,
  throat: made(CODE.stone, PALETTE.stoneDark),
}

/** How far under the floor the mouth's sill lies, m: the road's or the track's surface runs in over it, and the throat's falls with it. */
const SILL = 0.3
/**
 * How far inside its arch's steps the mouth's sides stand, m: in front of a road tunnel's bore
 * walls (render/bores), which stand on its first step's plane and would flicker through the lining.
 */
const INSET = 0.03

/** A three-space point. */
type Point3 = readonly [number, number, number]

/** The portal or head wall standing at `standing` in `stone`, its face wall's foot and its throat as it reads them of the ground on its first draw (`measured`). */
const portalPiece = (standing: Standing, stone: Stone): Piece => ({
  pts: [standing.x, standing.y],
  draw: (at) => {
    const { x, y, angle, portal } = standing,
      { low, throat: deep, fall } = measured(standing),
      { thick, cornice } = portal,
      floor = yOf(standing.z),
      tris = at(x, y).solid,
      ux = Ops.cos(angle),
      uy = Ops.sin(angle),
      top = floor + portal.high
    // A point `a` m out of the hill along the line and `b` m to its left, three space.
    const p = (a: number, b: number, h: number): Point3 => [
      x + ux * a - uy * b,
      h,
      -(y + uy * a + ux * b),
    ]
    const foot = Math.min(yOf(low), floor) - 0.5,
      sill = floor - SILL
    // The box `a0`–`a1` m out of the hill along the line, `b0`–`b1` m to its left and `h0`–`h1` high (render y), in `hex`.
    const box = (
      a0: number,
      a1: number,
      b0: number,
      b1: number,
      h0: number,
      h1: number,
      hex: number,
    ) => {
      if (a1 - a0 < 1e-6 || b1 - b0 < 1e-6 || h1 - h0 < 1e-6) return
      const [cx, , cz] = p((a0 + a1) / 2, (b0 + b1) / 2, 0)
      block(tris, cx, (h0 + h1) / 2, cz, ux, -uy, (a1 - a0) / 2, (h1 - h0) / 2, (b1 - b0) / 2, hex)
    }
    // A wall `a0`–`a1` m out of the hill round the open mouth, `half` m either side of the line and
    // up to `over` (render y): under its sill `under`, beside each step of its arch, and over its crown.
    const round = (
      a0: number,
      a1: number,
      half: number,
      under: number,
      over: number,
      hex: number,
    ) => {
      box(a0, a1, -half, half, Math.min(foot, under - SILL), under, hex)
      let bottom = under
      for (const [w, step] of portal.mouth) {
        box(a0, a1, w - INSET, half, bottom, floor + step, hex)
        box(a0, a1, -half, INSET - w, bottom, floor + step, hex)
        bottom = floor + step
      }
      box(a0, a1, -half, half, bottom, over, hex)
    }
    round(-thick, 0, portal.half, sill, top, stone.face)
    const { proud } = cornice
    box(
      -thick - proud,
      proud,
      -portal.half - proud,
      portal.half + proud,
      top,
      top + cornice.high,
      stone.cornice,
    )
    // The throat runs into the hill until the hill stands over it (a lined cut and cover where the
    // map's ground is low), lined round the mouth as the face wall is, over a sill that falls with
    // its floor.
    const { half, high } = portal.throat,
      end = -thick - deep,
      lowest = sill + fall * end
    round(end, -thick, half, lowest, floor + high, stone.throat)
    if (fall > 0)
      tris.face(
        p(-thick, -half, sill - fall * thick),
        p(-thick, half, sill - fall * thick),
        p(end, half, lowest),
        p(end, -half, lowest),
        [0, 1, 0],
        stone.throat,
      )
    holdThroat({ x, y, ux, uy, end, half, top: floor + high, sill: lowest })
    // Past its end the dark: the whole mouth on a railway, whose track alone is drawn in its throat;
    // on a road, over the bore's walls (its first step over the floor there) alone, under which its
    // road runs on between them.
    let bottom = standing.road === undefined ? lowest : floor + fall * end + portal.mouth[0]![1]
    for (const [w, step] of portal.mouth) {
      if (floor + step - bottom < 1e-6) continue
      tris.face(
        p(end, -w, bottom),
        p(end, w, bottom),
        p(end, w, floor + step),
        p(end, -w, floor + step),
        [ux, 0, -uy],
        PALETTE.tunnelDark,
      )
      bottom = floor + step
    }
  },
})

/** What road `road`'s portals are built of: concrete or old stone, as its bridges (`bridgeHex`). */
const stoneOf = (road: RoadInfo): Stone =>
  codeOf(bridgeHex(road)) === CODE.plaster ? CONCRETE : OLD_STONE

/** A portal at each railway tunnel mouth, then a portal or a head wall at each road tunnel mouth the hill stands over (`standing`), each whole in its chunk. */
export const portalPieces = (): Array<Piece> =>
  standing().map((at) =>
    portalPiece(at, at.road === undefined ? OLD_STONE : stoneOf(MAP.roads[at.road]!)),
  )
