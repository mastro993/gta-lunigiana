/**
 * The open front of a hay barn (a fienile): brick piers under the wall's top where its door and
 * windows would stand, and behind them a dark bay with the hay in it. All of it stands inside the
 * surveyed footprint, so people and cars still stop at the front's line, and it takes the place of
 * openings alone: no column of theirs moves (`facades.ts`), so a change here is a reload.
 *
 * @module render/buildings/open-front
 */
import { pointInRing } from "../../sim/collide.ts"
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import type { Triangles } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { doorEdge } from "./facades.ts"
import { lanternOver, stripOf } from "./room.ts"
import { across, block, FOOTING, panel, pointOn, type Span, type Wall, wallsOf } from "./walls.ts"

/** The shortest front that opens, one bay's length about, a pier's width and its thickness, and how far a corner's may stand past a skewed side wall, m. */
const SHORTEST = 5
const BAY = 4
const PIER = { width: 0.7, thick: 0.6, skew: 0.15 } as const
/** Wall kept over the bays, and the least they are tall, m: a lower barn holds animals, and is shut. */
const LINTEL = 0.7
const TALL = 3.4
/** How far in the bay behind the piers reaches, and the most the ground climbs in it, m. */
const DEPTH = 3.2
const CLIMB = 1
/** A stack of hay: how deep, one course of bales' height and the most of them, and the bay left free at each side, m. */
const HAY = { deep: 1.6, course: 0.9, most: 3, free: 0.3 } as const
/** The hay's hash, apart from every other a building's id draws. */
const STACK = 61

/** One barn's open front. */
export interface OpenFront {
  /** The edge of the outline it takes. */
  readonly edge: number
  /** The piers it stands on, m along the wall, its corners' first and last. */
  readonly piers: ReadonlyArray<Span>
  /** Render y of the top of its bays, where the wall starts. */
  readonly head: number
}

/** The open front of the barn `b`, its eaves at render y `eave`; undefined where it stands too low, or has no room for one. */
export const openFrontOf = (b: Building, eave: number): OpenFront | undefined => {
  const edge = doorEdge(b),
    wall = wallsOf(b.outer)[edge]
  // An annex is shut, and a tenant's sign needs a wall.
  if (wall === undefined || wall.len < SHORTEST) return undefined
  if (b.annexOf !== undefined || b.sign !== undefined) return undefined
  const whole = [0, wall.len] as const,
    head = eave - LINTEL,
    ground = (out: number) => stripOf(wall, whole, [out]).map((at) => terrainY(...at)),
    highest = Math.max(...ground(1))
  if (head - highest < TALL || Math.max(...ground(-DEPTH)) > highest + CLIMB) return undefined
  const { width, thick, skew } = PIER,
    inside = [
      ...stripOf(wall, [skew, wall.len - skew], [-thick]),
      ...stripOf(wall, [width, wall.len - width], [-DEPTH]),
    ]
  if (!inside.every(([x, y]) => pointInRing(x, y, b.outer))) return undefined
  // A lantern's bracket needs a wall too.
  if (lanternOver(wall, whole, 1)) return undefined
  const count = Math.max(1, Math.round(wall.len / BAY)),
    step = (wall.len - width) / count
  return {
    edge,
    piers: Array.from({ length: count + 1 }, (_, k): Span => [k * step, k * step + width]),
    head,
  }
}

/** Draws the `front` of the barn `b` under its wall: the piers, the dark bay behind them and the hay its id stacks there. */
export const drawOpenFront = (tris: Triangles, b: Building, { edge, piers, head }: OpenFront) => {
  const wall: Wall = wallsOf(b.outer)[edge]!,
    base = yOf(b.z0) - FOOTING,
    from = piers[0]![1],
    to = piers.at(-1)![0],
    dark = PALETTE.archDark
  for (const pier of piers) {
    // The wall stands on it, so it has no top.
    const out = [-PIER.thick, 0] as const,
      heads = [head, head] as const,
      brick = made(CODE.stone, PALETTE.tileWorn)
    panel(tris, wall, pier, base, heads, brick)
    panel(tris, wall, pier, base, heads, brick, out[0], true)
    across(tris, wall, pier[0], out, base, head, brick, -1)
    across(tris, wall, pier[1], out, base, head, brick, 1)
  }
  panel(tris, wall, [from, to], base, [head, head], dark, -DEPTH)
  across(tris, wall, from, [-DEPTH, 0], base, head, dark, 1)
  across(tris, wall, to, [-DEPTH, 0], base, head, dark, -1)
  for (const [k, [, s0]] of piers.slice(0, -1).entries()) {
    const courses = Math.floor(hash01(b.id, k, STACK) * (HAY.most + 1)),
      s1 = piers[k + 1]![0],
      ground = terrainY(...pointOn(wall, (s0 + s1) / 2, HAY.deep - DEPTH))
    if (courses > 0)
      block(
        tris,
        wall,
        [s0 + HAY.free, s1 - HAY.free],
        [-DEPTH, HAY.deep - DEPTH],
        base,
        ground + courses * HAY.course,
        PALETTE.grassDry,
      )
  }
}
