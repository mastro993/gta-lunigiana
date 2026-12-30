/**
 * What tells a stabilimento from a shed: a striped veranda along the wall that looks at the sea, a row
 * of changing cabins with doors in turn of the club's colour and white along its others, and a band of
 * that colour round its roof. It all stands on the surveyed footprint but the veranda, which hangs
 * only where nothing is in its way.
 *
 * @module render/buildings/beach-club
 */
import type { Building } from "../../sim/map/index.ts"
import { PERSON_HEIGHT } from "../../sim/tuning.ts"
import { hash01 } from "../../tools/geometry.ts"
import type { Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { MARGIN, OUT } from "./doors.ts"
import { doorEdge } from "./facades.ts"
import type { Choice, Look } from "./materials.ts"
import { builtOver, lanternOver, overRoad, stripOf } from "./room.ts"
import { towardSea } from "./seaside.ts"
import { block, panel, pointOn, slope, type Wall, wallsOf } from "./walls.ts"

/** The clubs' colours, one each by its id. */
const COLOURS: Choice = [
  PALETTE.awningBlue,
  PALETTE.awningGreen,
  PALETTE.awningRed,
  PALETTE.signYellow,
]
const COLOUR = 71
/** A wall looks at the sea within 45° of its way, as a cosine. */
const FACES = Math.SQRT1_2
/** The veranda: how far out, its fall to its edge, its valance's drop, a stripe's width, half a post's and the most between two, and the shortest wall with one, m. */
const VERANDA = {
  out: 2.4,
  fall: 0.3,
  valance: 0.25,
  stripe: 1.2,
  post: 0.12,
  between: 4,
  least: 4,
} as const
/** A cabin's door: its width and height, the wall one cabin takes, the wall kept from the corners, and the least room for a door, m. */
const CABIN = { door: 0.9, height: 2, wide: 1.4, corner: 0.3, least: 1.7 } as const
/** The band round the roof, under its edge, m. */
const BAND = 0.5

/** Where one club's veranda and cabins stand, by the edges of its outline. */
export interface Club {
  readonly veranda?: number
  readonly cabins: ReadonlyArray<number>
}

/** The club on `b`: the veranda on its longest wall toward the sea, cabins on its others but its door's; none on an annex's sea side, whose house has it. */
export const clubOf = (b: Building): Club => {
  const walls = wallsOf(b.outer),
    door = doorEdge(b),
    sea = towardSea(b.outer[0]!, b.outer[1]!),
    free = walls.flatMap((wall, k) => (b.shared?.includes(k) === true ? [] : [{ wall, k }])),
    [veranda] = free
      .filter(
        ({ wall: { dx, dy, len } }) =>
          sea !== undefined && len >= VERANDA.least && dy * sea[0] - dx * sea[1] > FACES,
      )
      .toSorted((a, c) => c.wall.len - a.wall.len),
    cabins = free
      .filter(({ wall, k }) => k !== door && k !== veranda?.k && wall.len >= 2 * CABIN.wide)
      .map(({ k }) => k)
  return veranda === undefined ? { cabins } : { veranda: veranda.k, cabins }
}

/** The striped canvas on posts along `wall`, under render y `eave`; left out where it would hang at a walker's head or in the way of something. */
const drawVeranda = (tris: Triangles, wall: Wall, eave: number, hex: number): void => {
  const { out, fall, valance, stripe, post, between } = VERANDA,
    high = eave - 0.05,
    edge = high - fall,
    whole = [0, wall.len] as const,
    strip = stripOf(wall, whole, [0.4, out / 2, out]),
    ground = Math.max(...strip.map((at) => terrainY(...at)))
  if (edge - valance < ground + PERSON_HEIGHT + 0.1) return
  if (builtOver(strip) || overRoad(strip) || lanternOver(wall, whole, out)) return
  const count = Math.max(3, 2 * Math.floor(wall.len / stripe / 2) + 1)
  for (let k = 0; k < count; k++) {
    const span = [(k * wall.len) / count, ((k + 1) * wall.len) / count] as const,
      canvas = k % 2 === 0 ? hex : PALETTE.marbleWhite
    slope(tris, wall, span, [0, out], [high, edge], canvas)
    panel(tris, wall, span, edge - valance, [edge, edge], canvas, out)
  }
  const posts = Math.ceil(wall.len / between)
  for (let k = 0; k <= posts; k++) {
    const s = post + ((wall.len - 2 * post) * k) / posts,
      o = out - 2 * post
    block(
      tris,
      wall,
      [s - post, s + post],
      [o - post, o + post],
      terrainY(...pointOn(wall, s, o)) - 0.2,
      edge,
      PALETTE.marbleWhite,
    )
  }
}

/** The cabins' doors along `wall`, under render y `eave`, in turn `hex` and white. */
const drawCabins = (tris: Triangles, wall: Wall, eave: number, hex: number): void => {
  const { door, height, wide, corner, least } = CABIN,
    room = wall.len - 2 * corner,
    count = Math.floor(room / wide)
  for (let k = 0; k < count; k++) {
    const s = corner + ((k + 0.5) * room) / count,
      ground = terrainY(...pointOn(wall, s, 1)),
      head = Math.min(ground + height, eave - MARGIN)
    if (head - ground < least) continue
    panel(
      tris,
      wall,
      [s - door / 2, s + door / 2],
      ground,
      [head, head],
      k % 2 === 0 ? hex : PALETTE.marbleWhite,
      OUT.wall,
    )
  }
}

/** Draws the `club` on `b`. */
export const drawClub = (tris: Triangles, b: Building, { eave, roof }: Look, club: Club): void => {
  const walls = wallsOf(b.outer),
    hex = COLOURS[Math.floor(hash01(b.annexOf ?? b.id, COLOUR) * COLOURS.length)]!
  if (club.veranda !== undefined) drawVeranda(tris, walls[club.veranda]!, eave, hex)
  for (const k of club.cabins) drawCabins(tris, walls[k]!, eave, hex)
  if (roof.form !== "flat") return
  const high = eave + roof.rise
  for (const [k, wall] of walls.entries())
    if (b.shared?.includes(k) !== true)
      panel(tris, wall, [0, wall.len], high - BAND, [high, high], hex, OUT.wall)
}
