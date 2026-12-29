/**
 * What marks a public building's door besides its board: the canopy over a school's, a hospital's or
 * a barracks', a town hall's balcony and the Italian flag. Nothing in the sim meets them, so each
 * stands only where no other building, road or street lantern is in its way.
 *
 * @module render/buildings/over-door
 */
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { terrainY } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { storeysOf } from "./facades.ts"
import type { Frontage } from "./frontage.ts"
import type { Look } from "./materials.ts"
import { builtOver, lanternOver, overRoad, stripOf } from "./room.ts"
import { block, pointOn, type Span } from "./walls.ts"

/** A canopy: its slab's thickness, how far over the door's head it lies, how deep one stands on posts, and half a post's width, m. */
const CANOPY = { thick: 0.25, over: 0.1, posts: 2, post: 0.15 } as const
/** A balcony: half its widths, the widest that clears the lanterns taken, how far out, its slab's thickness, its parapet's height and thickness, the least it lies over the door's head and the most over the floor it opens on, m. */
const BALCONY = {
  halves: [1.8, 1.2],
  out: 1,
  slab: 0.25,
  rail: 0.9,
  thick: 0.15,
  over: 0.1,
  raised: 0.8,
} as const
/** The flag: how far along the wall from the door, half its pole's thickness and its length, how far out its cloth starts, each band's width and the drop, how far under the eaves the pole stays and the least the cloth hangs over the ground, m. */
const FLAG = {
  along: 1.2,
  pole: 0.13,
  length: 2.6,
  from: 0.4,
  band: 0.7,
  drop: 1.5,
  half: 0.05,
  eaves: 0.6,
  over: 2.4,
} as const

/** The canopy over the door, on posts where it is deep. */
const drawCanopy = (
  tris: Triangles,
  { wall, door }: Frontage,
  { half, out }: { readonly half: number; readonly out: number },
  eave: number,
): void => {
  const span = [Math.max(0, door.s - half), Math.min(wall.len, door.s + half)] as const,
    low = door.head + CANOPY.over,
    strip = stripOf(wall, span, [0.4, out / 2, out])
  if (door.half === 0 || low + CANOPY.thick > eave) return
  if (builtOver(strip) || overRoad(strip) || lanternOver(wall, span, out)) return
  block(tris, wall, span, [0, out], low, low + CANOPY.thick, PALETTE.canopySlab)
  if (out < CANOPY.posts) return
  const { post } = CANOPY
  for (const s of [span[0] + 2 * post, span[1] - 2 * post])
    block(
      tris,
      wall,
      [s - post, s + post],
      [out - 3 * post, out - post],
      terrainY(...pointOn(wall, s, out - 2 * post)) - 0.2,
      low,
      PALETTE.canopySlab,
    )
}

/** The balcony over the door, on the first floor at render y `first`, or a little over it where the ground before the door lies high. */
const drawBalcony = (tris: Triangles, { wall, door }: Frontage, first: number): void => {
  const floor = Math.max(first, door.head + BALCONY.over + BALCONY.slab)
  if (door.half === 0 || floor > first + BALCONY.raised) return
  const { out, slab, rail, thick } = BALCONY,
    spans = BALCONY.halves.map((half): Span => [door.s - half, door.s + half]),
    span = spans.find((at) => at[0] > 0 && at[1] < wall.len && !lanternOver(wall, at, out))
  if (span === undefined || builtOver(stripOf(wall, span, [0.4, out]))) return
  const [s0, s1] = span,
    hex = PALETTE.limestone
  block(tris, wall, span, [0, out], floor - slab, floor, hex)
  for (const [along, outs] of [
    [span, [out - thick, out]],
    [
      [s0, s0 + thick],
      [0, out - thick],
    ],
    [
      [s1 - thick, s1],
      [0, out - thick],
    ],
  ] as const)
    block(tris, wall, along, outs, floor, floor + rail, hex)
}

/** The Italian flag on its pole, straight out from the wall under render y `most`: green at the wall, white, red. */
const drawFlag = (tris: Triangles, { wall, door }: Frontage, most: number): void => {
  const s = Math.min(wall.len - 0.5, door.s + FLAG.along),
    { pole, length, from, band, drop, half } = FLAG
  if (most - drop < terrainY(...pointOn(wall, s, 1)) + FLAG.over) return
  if (builtOver(stripOf(wall, [s, s + half], [0.4, length / 2, length]))) return
  block(tris, wall, [s - pole, s + pole], [0, length], most - pole, most + pole, PALETTE.signalPole)
  for (const [k, hex] of [PALETTE.flagGreen, PALETTE.marbleWhite, PALETTE.flagRed].entries())
    block(
      tris,
      wall,
      [s - half, s + half],
      [from + k * band, from + (k + 1) * band],
      most - drop,
      most - pole,
      hex,
    )
}

/** Draws what the recipe of `b` asks for round the door of its `frontage`; an annex has none of it. */
export const drawOverDoor = (
  tris: Triangles,
  b: Building,
  { eave, details }: Look,
  frontage: Frontage,
): void => {
  if (b.annexOf !== undefined) return
  if (details.canopy !== undefined) drawCanopy(tris, frontage, details.canopy, eave)
  const { count, height } = storeysOf(b, eave)
  if (details.balcony === true && count > 1)
    drawBalcony(tris, frontage, eave - (count - 1) * height)
  // Over the first floor's windows, or under the eaves of a lower building.
  if (details.flag === true)
    drawFlag(
      tris,
      frontage,
      Math.min(eave - Math.max(0, count - 2) * height + 0.3, eave - FLAG.eaves),
    )
}
