/**
 * What crowns the tall monuments: a bell tower's belfry of open arches, a castle's battlements.
 *
 * @module render/buildings/towers
 */
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { course, underRoof } from "./courses.ts"
import type { Look } from "./materials.ts"
import { standsFree } from "./room.ts"
import { arch, block, panel, shape, top, type Wall, wallsOf } from "./walls.ts"

/** A belfry: how far its arches' crowns hang under the eaves, their height (a quarter of a low tower's walls at most) and width, m; a wall over `pair` m has two, one under `narrowest` none. */
const BELFRY = {
  under: 0.9,
  height: 2.6,
  share: 0.25,
  width: 1.3,
  pair: 4.2,
  narrowest: 1.2,
} as const
/** The stone courses over and under a belfry's arches, m: how tall and how far out. */
const COURSE = { height: 0.5, out: 0.2 } as const
/** The cross on a bell tower's peak: its height, half its arms' width and half their thickness, m. */
const CROSS = { height: 1.6, arms: 0.5, thick: 0.13 } as const
/** Merlons: their width, the gap between them, their height over the parapet and their thickness, the parapet's too, m. */
const MERLON = { width: 1.1, gap: 1, height: 0.9, thick: 0.5 } as const
/** A neighbour whose walls end at least this far under a castle's leaves its wall open to defend, m. */
const LOWER = 1

/** How tall the belfry's arches of `b` stand, its eaves at render y `eave`, m. */
const archesOf = (b: Building, eave: number): number =>
  Math.min(BELFRY.height, BELFRY.share * (eave - yOf(b.z0)))

/** Render y under which a bell tower's windows stop: its belfry's foot, course and all. */
export const belfryFoot = (b: Building, eave: number): number =>
  eave - BELFRY.under - archesOf(b, eave) - COURSE.height

/**
 * The belfry of the bell tower `b`: dark arches on every wall between two courses of stone, and a
 * cross over its peak. A wall another building stands against has them too, as the church it stands by
 * ends far under them.
 */
export const drawBelfry = (tris: Triangles, b: Building, look: Look): void => {
  const { eave, roof } = look,
    walls = wallsOf(b.outer),
    high = eave - BELFRY.under,
    low = high - archesOf(b, eave)
  for (const wall of walls) {
    if (wall.len < BELFRY.narrowest) continue
    const count = wall.len > BELFRY.pair ? 2 : 1,
      half = Math.min(BELFRY.width / 2, (0.3 * wall.len) / count)
    for (let k = 0; k < count; k++)
      shape(
        tris,
        wall,
        arch(((k + 0.5) * wall.len) / count, half, low, high),
        PALETTE.tunnelDark,
        0.06,
      )
  }
  course(tris, walls, underRoof(look, COURSE.out), COURSE)
  course(tris, walls, low, COURSE)
  if (roof.form !== "pyramid") return
  const peak = eave + roof.rise,
    { height, arms, thick } = CROSS,
    [first] = walls as [Wall, ...Array<Wall>],
    post: Wall = { ...first, ax: roof.x, ay: roof.y },
    upright = [-thick, thick] as const
  block(tris, post, upright, upright, peak - 0.2, peak + height, PALETTE.lanternIron)
  block(
    tris,
    post,
    [-arms, arms],
    upright,
    peak + 0.6 * height,
    peak + 0.6 * height + 2 * thick,
    PALETTE.lanternIron,
  )
}

/** The battlements of the castle or tower `b` over its parapet, `floor` m under it: its thickness, and merlons along every wall that stands free, round its courtyards too. */
export const drawBattlements = (
  tris: Triangles,
  b: Building,
  { eave, roof, wallHex }: Look,
): void => {
  if (roof.form !== "flat") return
  const over = eave + roof.rise,
    { width, gap, height, thick } = MERLON,
    inward = [-thick, 0] as const
  for (const ring of [b.outer, ...(b.holes ?? [])]) {
    // Bare parapet since the last merlon, m.
    let bare: number = gap
    for (const [k, wall] of wallsOf(ring).entries()) {
      if (ring === b.outer && b.shared?.includes(k) === true && !standsFree(b, wall, LOWER)) {
        bare = gap
        continue
      }
      const whole = [0, wall.len] as const
      panel(tris, wall, whole, eave + roof.floor, [over, over], wallHex, -thick, true)
      top(tris, wall, whole, inward, [over, over], wallHex)
      const merlon = (s0: number, s1: number) =>
        block(tris, wall, [s0, s1], inward, over, over + height, wallHex)
      if (wall.len < width) {
        // Round a tower drawn in short walls, a merlon takes a whole one, and the next stand bare.
        if (bare < gap) bare += wall.len
        else {
          merlon(0, wall.len)
          bare = 0
        }
        continue
      }
      const count = Math.floor((wall.len + gap) / (width + gap)),
        start = (wall.len - count * (width + gap) + gap) / 2
      bare = start
      for (let m = 0; m < count; m++) {
        const s = start + m * (width + gap)
        merlon(s, s + width)
      }
    }
  }
}
