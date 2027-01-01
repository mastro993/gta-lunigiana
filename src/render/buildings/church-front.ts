/**
 * A church's front: a gabled wall raised over the roof behind it, with a rose window over an arched
 * portal. It stands on the end of the nave its door is on, or the way the building faces; an end
 * another building stands against, or a round apse, takes none.
 *
 * @module render/buildings/church-front
 */
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { terrainY, yOf } from "../ground.ts"
import { CODE, made } from "../material-code.ts"
import { PALETTE } from "../palette.ts"
import { doorEdge, rhythmOf } from "./facades.ts"
import type { Look } from "./materials.ts"
import type { Wing } from "./roofs.ts"
import {
  across,
  arch,
  disc,
  FOOTING,
  panel,
  pointOn,
  shape,
  type Span,
  top,
  type Wall,
  wallsOf,
} from "./walls.ts"

/** The stone most old walls are of. */
const STONE_WALL = made(CODE.stone, PALETTE.stoneLight)

/** How thick the front stands off its wall, m, clear of the roof's overhang behind it (0.35 m) and short of a lantern on that wall (0.6 m out). */
export const THICK = 0.4
/** How far the front stands over the roof behind it, and past its wall's corners, m. */
const RAISED = 0.6
const PAST = 0.35
/** The narrowest wall a front stands on, m, and the least share of its gable's width it covers: a round apse's middle wall covers less. */
const NARROWEST = 2.5
const COVER = 0.6
/** A wall faces an end of the nave within 25° of it (as a cosine), and is of its end within this many metres of the farthest. */
const FACING = 0.9
const DEEP = 1.5
/** The front under a roof with no gable, a screen: its gable's rise a metre, and the most it climbs, m, from a flat roof's parapet, or from the eaves under one hipped all round, no higher than its ridge. */
const SCREEN = { pitch: 0.4, most: 3 } as const
/** Wall kept between the portal, the rose and the gable's tip, and the stone round each, m. */
const CLEAR = 0.35
const RIM = 0.25
/** The stone in a rose's middle its panes stand round, a share of its radius. */
const HUB = 0.35
/** The least radius a rose is drawn at, m, and the least height of a portal: where the ground climbs nearer the eaves it has none. */
const SMALLEST = 0.35
const LOWEST = 1.7

/** A church's front as it stands. */
export interface ChurchFront {
  /** The line it stands on: `s` runs from its gable's tip. */
  readonly wall: Wall
  /** Its foot, m along the wall. */
  readonly span: Span
  /** Its top's corners (m along the wall, render y), along the wall. */
  readonly tops: ReadonlyArray<Span>
  /** Its rose window: its middle's render y and its radius, m; none where nothing that size fits. */
  readonly rose?: { readonly h: number; readonly r: number }
  /** Its portal's half width, m, and the render y of its foot and its crown; none where the ground stands too high. */
  readonly portal?: { readonly half: number; readonly foot: number; readonly head: number }
}

/** The wall of `b` across the end of `wing` that looks along the unit (nx, ny): its line, and how far along it the walls that face that way run, from under the ridge; undefined where they leave too much of the gable bare. */
const endOf = (
  b: Building,
  wing: Wing,
  nx: number,
  ny: number,
): { readonly wall: Wall; readonly span: Span } | undefined => {
  // Seen from outside a wall runs left to right: its outside, (dy, −dx), is (nx, ny).
  const dx = -ny,
    dy = nx,
    walls = wallsOf(b.outer).filter(
      (w, k) =>
        b.shared?.includes(k) !== true &&
        w.dy * nx - w.dx * ny > FACING &&
        // On this wing's own gable, not on another one's beside it.
        Math.abs(
          (w.ax + (w.dx * w.len) / 2 - wing.cx) * dx + (w.ay + (w.dy * w.len) / 2 - wing.cy) * dy,
        ) < wing.w,
    ),
    outOf = (w: Wall) =>
      (w.ax + (w.dx * w.len) / 2 - wing.cx) * nx + (w.ay + (w.dy * w.len) / 2 - wing.cy) * ny,
    reached = Math.max(...walls.map(outOf)),
    out = Math.max(reached, wing.l),
    near = walls.filter((w) => outOf(w) > out - DEEP)
  let from = Number.POSITIVE_INFINITY,
    to = Number.NEGATIVE_INFINITY,
    faced = 0
  for (const w of near) {
    const s = (w.ax - wing.cx) * dx + (w.ay - wing.cy) * dy
    from = Math.min(from, s)
    to = Math.max(to, s + w.len)
    faced += w.len
  }
  if (faced < Math.max(NARROWEST, COVER * 2 * wing.w)) return undefined
  return {
    wall: { ax: wing.cx + nx * out, ay: wing.cy + ny * out, dx, dy, len: to - from },
    span: [from, to],
  }
}

/** Where the front of `b` stands under its pitched roof's `wings`: across the gable its street's wall faces, else the widest one's, the western of two alike, as churches face. */
const onGable = (b: Building, wings: ReadonlyArray<Wing>) => {
  const street = b.front === undefined ? undefined : wallsOf(b.outer)[b.front]!
  let best: (NonNullable<ReturnType<typeof endOf>> & { readonly w: number }) | undefined,
    most = Number.NEGATIVE_INFINITY
  for (const wing of wings)
    for (const e of [0, 1] as const) {
      if (wing.ends[e] !== "gable") continue
      const way = e === 0 ? -1 : 1,
        [nx, ny] = [way * wing.ux, way * wing.uy],
        end = endOf(b, wing, nx, ny)
      if (end === undefined) continue
      const onStreet = street !== undefined && street.dy * nx - street.dx * ny > FACING,
        // A gable's width counts by the metre; its way decides between two ends of one nave.
        score = (onStreet ? 1000 : 0) + 4 * Math.round(wing.w) - nx
      if (score > most) [best, most] = [{ ...end, w: wing.w }, score]
    }
  return best
}

/** The front of the church `b`, drawn as `look`, its rose `rose` m in radius where it fits; undefined where it has no wall for one. */
export const churchFrontOf = (
  b: Building,
  { eave, roof }: Look,
  rose: number,
): ChurchFront | undefined => {
  let wall: Wall, span: Span, rises: (s: number) => number
  if (roof.form === "hip" || roof.form === "gable") {
    const end = onGable(b, roof.wings)
    if (end === undefined) return undefined
    ;[wall, span] = [end.wall, end.span]
    const pitch = roof.wings[0]!.pitch
    rises = (s) => pitch * (end.w - Math.abs(s))
  } else {
    // A roof with no gable has its front as a screen on the wall its door is on, standing over the
    // roof behind it as a gable's front does: over a flat roof's parapet, or over the eaves of one
    // hipped all round, which rises from that wall.
    const edge = doorEdge(b),
      door = wallsOf(b.outer)[edge]
    if (door === undefined || b.shared?.includes(edge) === true || door.len < NARROWEST)
      return undefined
    const half = door.len / 2,
      [ax, ay] = pointOn(door, half, 0),
      [foot, most] =
        roof.form === "flat" ? [roof.rise, SCREEN.most] : [0, Math.min(SCREEN.most, roof.rise)],
      pitch = Math.min(SCREEN.pitch, most / half)
    wall = { ...door, ax, ay }
    span = [-half, half]
    rises = (s) => foot + pitch * (half - Math.abs(s))
  }
  const [s0, s1] = [span[0] - PAST, span[1] + PAST],
    topAt = (s: number): Span => [s, eave + rises(s) + RAISED],
    tops = s0 < 0 && s1 > 0 ? [topAt(s0), topAt(0), topAt(s1)] : [topAt(s0), topAt(s1)],
    tip = Math.max(...tops.map(([, h]) => h))
  const { door } = rhythmOf(b),
    [mx, my] = pointOn(wall, 0, 1),
    foot = terrainY(mx, my),
    head = foot + Math.min(door?.h ?? 0, (eave - foot) * 0.6),
    portal =
      door === undefined || head - foot < LOWEST
        ? undefined
        : { half: Math.min(door.w / 2, (span[1] - span[0]) / 4), foot, head },
    // The rose sits by the eaves, over the portal and under the tip.
    low = (portal === undefined ? foot + LOWEST : head) + RIM + CLEAR,
    r = Math.min(rose, (span[1] - span[0]) / 6, (tip - CLEAR - low) / 2 - RIM),
    h = Math.min(tip - CLEAR - RIM - r, Math.max(low + RIM + r, eave - r))
  return {
    wall,
    span: [s0, s1],
    tops,
    ...(portal === undefined ? {} : { portal }),
    ...(r < SMALLEST ? {} : { rose: { h, r } }),
  }
}

/** Draws the front of the church `b`, its rose `rose` m in radius. */
export const drawChurchFront = (tris: Triangles, b: Building, look: Look, rose: number): void => {
  const front = churchFrontOf(b, look, rose)
  if (front === undefined) return
  const { wall, span, tops, portal } = front,
    [s0, s1] = span,
    base = yOf(b.z0) - FOOTING,
    // Its stone is not its walls', so it stands out from them, nor the rims' its own.
    [hex, rim] =
      look.wallHex === STONE_WALL
        ? [made(CODE.stone, PALETTE.limestone), PALETTE.stoneMid]
        : [STONE_WALL, PALETTE.limestone],
    out = [0, THICK] as const
  shape(tris, wall, [[s0, base], [s1, base], ...tops.toReversed()], hex, THICK)
  across(tris, wall, s0, out, base, tops[0]![1], hex, -1)
  across(tris, wall, s1, out, base, tops.at(-1)![1], hex, 1)
  for (let k = 1; k < tops.length; k++) {
    const [a, c] = [tops[k - 1]!, tops[k]!],
      highs = [a[1], c[1]] as const
    top(tris, wall, [a[0], c[0]], out, highs, hex)
    // Its back shows over the roof, and past the walls' corners down to the ground.
    panel(tris, wall, [a[0], c[0]], base, highs, hex, 0, true)
  }
  if (portal !== undefined) {
    const { half, foot, head } = portal
    shape(tris, wall, arch(0, half + RIM, foot, head + RIM), rim, THICK + 0.03)
    shape(tris, wall, arch(0, half, foot, head), look.doorHex, THICK + 0.06)
  }
  if (front.rose !== undefined) {
    const { h, r } = front.rose
    shape(tris, wall, disc(0, h, r + RIM), rim, THICK + 0.03)
    shape(tris, wall, disc(0, h, r), made(CODE.glass, PALETTE.windowGlass), THICK + 0.06)
    shape(tris, wall, disc(0, h, r * HUB), rim, THICK + 0.09)
  }
}
