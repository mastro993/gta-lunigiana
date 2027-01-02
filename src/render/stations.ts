/**
 * The stations, drawn chunk by chunk: the platforms (render/platforms), one blue RFI name board per
 * platform people wait on and a canopy along a station building's track side where a platform runs
 * along it. Where each stands is render/station-places'; the platforms' lamps are drawn with the
 * street lamps (render/sky/lamps), so the night lights and the glow read one list.
 *
 * @module render/stations
 */
import { MAP } from "../sim/map/index.ts"
import { boxOver, type Piece } from "./geometry.ts"
import { groundY } from "./ground.ts"
import { PALETTE } from "./palette.ts"
import { platformPiece } from "./platforms.ts"
import { block } from "./ribbons.ts"
import { type Board, boardOf, type Canopy, canopies, namedPlatforms } from "./station-places.ts"

/** A name board (RFI: white capitals on blue): its middle's height over the platform and half its own, m. */
const BOARD = { up: 2.35, half: 0.25 } as const
/** A canopy, a flat metal one like Gragnola's (photos of the station): its roof's underside over the platform, and its posts at most `every` m apart, m. */
const CANOPY = { under: 3.4, every: 6 } as const

/** A name board whole in its chunk: two posts, a white-rimmed blue board, and the station's words as white bars on both faces. */
const boardPiece = (board: Board): Piece => ({
  pts: [board.x, board.y],
  draw: (at) => {
    const tris = at(board.x, board.y).solid,
      { x, y, tx, ty, length, words } = board
    const ground = groundY(x, y),
      mid = ground + BOARD.up
    block(
      tris,
      x,
      mid,
      -y,
      tx,
      -ty,
      length / 2 + 0.05,
      BOARD.half + 0.05,
      0.03,
      PALETTE.marbleWhite,
    )
    block(tris, x, mid, -y, tx, -ty, length / 2, BOARD.half, 0.04, PALETTE.rfiBlue)
    for (const s of [-1, 1]) {
      const px = x + tx * (length / 2 - 0.2) * s,
        py = y + ty * (length / 2 - 0.2) * s,
        foot = groundY(px, py) - 0.05
      block(
        tris,
        px,
        (foot + mid + BOARD.half) / 2,
        -py,
        tx,
        -ty,
        0.04,
        (mid + BOARD.half - foot) / 2,
        0.04,
        PALETTE.signalPole,
      )
    }
    // A character's room, one between words; each word a bar its letters long.
    const chars = words.reduce((n, w) => n + w.length, 0) + words.length - 1,
      unit = (length - 0.4) / chars
    let from = -(length - 0.4) / 2
    for (const word of words) {
      const half = (word.length * unit) / 2,
        c = from + half
      block(
        tris,
        x + tx * c,
        mid,
        -(y + ty * c),
        tx,
        -ty,
        half - unit * 0.1,
        BOARD.half * 0.4,
        0.05,
        PALETTE.marbleWhite,
      )
      from += (word.length + 1) * unit
    }
  },
})

/** A canopy whole in the chunk of its wall's middle: its roof, and its posts along the track side. */
const canopyPiece = ({ x, y, tx, ty, ox, oy, wide, deep, ring }: Canopy): Piece => ({
  pts: [x, y],
  reads: boxOver(ring),
  draw: (at) => {
    const tris = at(x, y).solid,
      hex = PALETTE.canopyGrey,
      roof = groundY(x + ox, y + oy) + CANOPY.under,
      cx = x + ox * (deep / 2),
      cy = y + oy * (deep / 2)
    block(tris, cx, roof + 0.08, -cy, tx, -ty, wide / 2, 0.08, deep / 2, hex)
    const posts = Math.ceil(wide / CANOPY.every) + 1
    for (let i = 0; i < posts; i++) {
      const s = -1 + (2 * i) / (posts - 1),
        px = x + tx * (wide / 2 - 0.2) * s + ox * (deep - 0.2),
        py = y + ty * (wide / 2 - 0.2) * s + oy * (deep - 0.2),
        foot = groundY(px, py) - 0.05
      block(tris, px, (foot + roof) / 2, -py, tx, -ty, 0.06, (roof - foot) / 2, 0.06, hex)
    }
  },
})

/** Every station piece of the map: the platforms and walkways, their name boards and the canopies. */
export const stationPieces = (): Array<Piece> => [
  ...MAP.railway.platforms.map((_, i) => platformPiece(i)),
  ...namedPlatforms().flatMap((p) => {
    const board = boardOf(p)
    return board === undefined ? [] : [boardPiece(board)]
  }),
  ...canopies().map(canopyPiece),
]
