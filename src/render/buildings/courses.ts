/**
 * Courses: bands of stone or plaster round a building's walls, a belfry's, a tower house's corbels, a
 * palazzo's cornice, a silo's hoops.
 *
 * @module render/buildings/courses
 */
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { storeysOf } from "./facades.ts"
import type { Look } from "./materials.ts"
import { standsFree } from "./room.ts"
import { block, panel, type Wall, wallsOf } from "./walls.ts"

/** How tall a course is and how far it stands out, m. */
interface Course {
  readonly height: number
  readonly out: number
}

/** The corbels under a tower house's eaves. */
const CORBELS: Course = { height: 0.7, out: 0.35 }
/** The cornice under a palazzo's eaves. */
const CORNICE: Course = { height: 0.6, out: 0.4 }
/** A neighbour that ends this far under a palazzo's eaves, m, leaves its cornice bare over the roof. */
const LOWER = 2.5
/** The string course over its ground storey: a flat band, as a ledge under a texel deep catches the sun in dots. */
const STRING: Course = { height: 0.4, out: 0.05 }
/** The hoops round a silo, flat as the string course is, and how far apart they stand, m. */
const HOOP = { height: 0.25, out: 0.05, every: 2.2 } as const
/** A course stops this far under the roof over it, m. */
const TUCK = 0.05

/** A course of `hex` round `walls`, its top at render y `high`, but on the `held` ones another building stands against; it turns the other corners. */
export const course = (
  tris: Triangles,
  walls: ReadonlyArray<Wall>,
  high: number,
  { height, out }: Course,
  held: ReadonlyArray<number> = [],
  hex: number = PALETTE.stoneLight,
): void => {
  const shared = (k: number) => held.includes((k + walls.length) % walls.length)
  for (const [k, wall] of walls.entries())
    if (!shared(k))
      block(
        tris,
        wall,
        [shared(k - 1) ? 0 : -out, wall.len + (shared(k + 1) ? 0 : out)],
        [0, out],
        high - height,
        high,
        hex,
      )
}

/** Render y of the top of a course `out` m off the walls: under the roof's overhang there, which falls 0.4 m a metre at most, or at a flat one's floor. */
export const underRoof = ({ eave, roof }: Look, out: number): number =>
  roof.form === "flat" ? eave : eave - out * 0.4 - TUCK

/** The corbels under a tower house's eaves. */
export const drawCorbels = (tris: Triangles, b: Building, look: Look): void =>
  course(tris, wallsOf(b.outer), underRoof(look, CORBELS.out), CORBELS, b.shared)

/** A palazzo's cornice under its eaves, over a lower neighbour too, and the string course between its ground storey and the next. */
export const drawCornices = (tris: Triangles, b: Building, look: Look): void => {
  const walls = wallsOf(b.outer),
    { count, height } = storeysOf(b, look.eave),
    first = look.eave - (count - 1) * height,
    held = b.shared?.filter((k) => !standsFree(b, walls[k]!, LOWER))
  course(tris, walls, underRoof(look, CORNICE.out), CORNICE, held, PALETTE.limestone)
  if (count < 2) return
  for (const [k, wall] of walls.entries())
    if (b.shared?.includes(k) !== true)
      panel(
        tris,
        wall,
        [0, wall.len],
        first + 0.1 - STRING.height,
        [first + 0.1, first + 0.1],
        PALETTE.limestone,
        STRING.out,
      )
}

/** The steel hoops round a silo, from one under its eaves down to the ground. */
export const drawHoops = (tris: Triangles, b: Building, { eave }: Look): void => {
  const { height, out, every } = HOOP
  for (let high = eave - TUCK; high - height > yOf(b.z0); high -= every)
    for (const wall of wallsOf(b.outer))
      panel(tris, wall, [0, wall.len], high - height, [high, high], PALETTE.canopyGrey, out)
}
