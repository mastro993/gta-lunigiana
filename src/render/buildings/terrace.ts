/**
 * A terrace on a flat roof: an iron railing on the parapet and, where the floor has room, an awning on
 * four posts. Its floor is the roof's (`recipes.ts` paves it).
 *
 * @module render/buildings/terrace
 */
import { pointInRing } from "../../sim/collide.ts"
import type { Building } from "../../sim/map/index.ts"
import { hash01 } from "../../tools/geometry.ts"
import type { Triangles } from "../geometry.ts"
import { PALETTE } from "../palette.ts"
import { orientedBox } from "./footprints.ts"
import type { Choice, Look } from "./materials.ts"
import { builtOver, stripOf } from "./room.ts"
import { block, panel, type Wall, wallsOf } from "./walls.ts"

/** The railing's height over the parapet, m. */
const RAIL = 0.5
/** The awning: half its length and depth, its cloth's height over the floor and thickness, half a post's width, and the floor kept clear round it, m. */
const SHADE = { half: 2.2, deep: 1.6, high: 2.2, thick: 0.15, post: 0.12, clear: 0.6 } as const
const CLOTHS: Choice = [
  PALETTE.awningCream,
  PALETTE.awningGreen,
  PALETTE.awningCream,
  PALETTE.awningBlue,
]
/** The awning's hash, apart from every other a building's id draws. */
const CLOTH = 61

/** Draws the terrace on the flat roof of `b`: no railing on a wall another building stands against, no awning on an annex. */
export const drawTerrace = (tris: Triangles, b: Building, { eave, roof }: Look): void => {
  const foot = eave + roof.rise,
    tops = [foot + RAIL, foot + RAIL] as const
  for (const [k, wall] of wallsOf(b.outer).entries())
    if (b.shared?.includes(k) !== true)
      for (const inside of [false, true])
        panel(tris, wall, [0, wall.len], foot, tops, PALETTE.railingIron, 0, inside)
  if (b.annexOf !== undefined || b.holes !== undefined) return
  const { cx, cy, ux, uy } = orientedBox(b.outer),
    // A line through the footprint's middle, along its length.
    line: Wall = { ax: cx, ay: cy, dx: ux, dy: uy, len: 1 },
    { half, deep, high, thick, post, clear } = SHADE,
    outs = [-1, 0, 1].map((o) => o * (deep + clear)),
    floor = stripOf(line, [-half - clear, half + clear], outs)
  // Another unit may stand on the same roof: a penthouse, a stair head.
  if (!floor.every((at) => pointInRing(...at, b.outer)) || builtOver(floor, b)) return
  const under = eave + high,
    cloth = CLOTHS[Math.floor(hash01(b.id, CLOTH) * CLOTHS.length)]!
  block(tris, line, [-half, half], [-deep, deep], under, under + thick, cloth)
  for (const s of [-half + post, half - post])
    for (const o of [-deep + post, deep - post])
      block(
        tris,
        line,
        [s - post, s + post],
        [o - post, o + post],
        eave,
        under,
        PALETTE.marbleWhite,
      )
}
