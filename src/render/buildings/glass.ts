/**
 * Glass roofs: the skylights of an industrial shed, pale strips and panes a hand's breadth over its
 * metal sheet (`roofs.ts`), and the bars between a greenhouse's panes.
 *
 * @module render/buildings/glass
 */
import { pointInRing } from "../../sim/collide.ts"
import type { Building } from "../../sim/map/index.ts"
import type { Triangles } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { orientedBox } from "./footprints.ts"
import type { Look } from "./materials.ts"
import { onWing } from "./roof-mesh.ts"
import { riseAt, type Roof } from "./roofs.ts"
import { FOOTING, panel, wallsOf } from "./walls.ts"

const UP = [0, 1, 0] as const
/** How far over the roof they lie, m. */
const OVER = 0.06
/** A strip along a slope: its width, the slope each has to itself about, the least it is long, the roof kept from its ends, and the shallowest slope with one, m. */
const STRIP = { width: 1.4, every: 6, least: 3, end: 1.5, shallowest: 3 } as const
/** A pane on a single slope: its width and length, how far apart they stand across it and along it, and the roof kept round each, m. */
const PANE = { width: 1.4, length: 4, across: 7, along: 8, clear: 0.8 } as const
/** A bar between a greenhouse's panes: half its width, how far apart they stand about and how far off the walls, under a door (`OUT` in `doors.ts`), m. */
const BAR = { half: 0.09, every: 2.5, out: 0.03 } as const

/** Strips along both slopes of each wing of `roof`. */
const drawStrips = (tris: Triangles, roof: Extract<Roof, { wings: unknown }>, eave: number) => {
  for (const wing of roof.wings) {
    const { l, w, pitch, ends } = wing
    if (w < STRIP.shallowest) continue
    const at = onWing(wing, eave),
      count = Math.ceil(w / STRIP.every)
    for (let k = 0; k < count; k++) {
      const near = ((k + 0.4) * w) / count,
        far = near + STRIP.width,
        // A hip cuts a slope short, the more the nearer the ridge.
        run = (end: string) => l - STRIP.end - (end === "hip" ? w - near : 0),
        from = -run(ends[0]),
        to = run(ends[1])
      if (to - from < STRIP.least) continue
      for (const side of [-1, 1]) {
        const p = (u: number, v: number) => at(u, side * v, pitch * (w - v) + OVER)
        tris.face(p(from, near), p(to, near), p(to, far), p(from, far), UP, PALETTE.greenhouseGlass)
      }
    }
  }
}

/** Panes in rows over the single slope `roof` of `b`, each where the whole of it lies on the roof. */
const drawPanes = (tris: Triangles, b: Building, roof: Roof, eave: number): void => {
  const { cx, cy, ux, uy, a, b: half } = orientedBox(b.outer),
    on = (u: number, v: number) => [cx + ux * u - uy * v, cy + uy * u + ux * v] as const,
    { width, length, across, along, clear } = PANE,
    corners = (u: number, v: number, by: number) =>
      [
        on(u - length / 2 - by, v - width / 2 - by),
        on(u + length / 2 + by, v - width / 2 - by),
        on(u + length / 2 + by, v + width / 2 + by),
        on(u - length / 2 - by, v + width / 2 + by),
      ] as const,
    roofed = ([x, y]: readonly [number, number]) =>
      pointInRing(x, y, b.outer) && b.holes?.some((hole) => pointInRing(x, y, hole)) !== true,
    rows = Math.floor((2 * half) / across),
    count = Math.floor((2 * a) / along)
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < count; k++) {
      const u = (k + 0.5 - count / 2) * along,
        v = (i + 0.5 - rows / 2) * across
      if (![...corners(u, v, clear), on(u, v)].every(roofed)) continue
      const [p, q, r, s] = corners(u, v, 0).map(
        ([x, y]) => [x, eave + riseAt(roof, x, y) + OVER, -y] as const,
      )
      tris.face(p!, q!, r!, s!, UP, PALETTE.greenhouseGlass)
    }
}

/** The skylights of the industrial shed `b`, on the slopes of its metal roof. */
export const drawSkylights = (tris: Triangles, b: Building, { eave, roof }: Look): void => {
  if (roof.form === "gable" || roof.form === "hip") drawStrips(tris, roof, eave)
  else if (roof.form === "shed") drawPanes(tris, b, roof, eave)
}

/** The bars between the panes of the greenhouse `b`: up its walls to the eaves, and over its roof from them to the ridge. */
export const drawBars = (tris: Triangles, b: Building, { eave, roof }: Look): void => {
  const hex = PALETTE.canopyGrey,
    base = yOf(b.z0) - FOOTING,
    /** The middles of the bars along `len` m. */
    along = (len: number) => {
      const count = Math.max(1, Math.round(len / BAR.every))
      return Array.from({ length: count + 1 }, (_, k) =>
        Math.min(len - BAR.half, Math.max(BAR.half, (k * len) / count)),
      )
    }
  for (const [k, wall] of wallsOf(b.outer).entries())
    if (b.shared?.includes(k) !== true && wall.len > 2 * BAR.half)
      for (const s of along(wall.len))
        panel(tris, wall, [s - BAR.half, s + BAR.half], base, [eave, eave], hex, BAR.out)
  if (roof.form !== "gable" && roof.form !== "hip") return
  for (const wing of roof.wings) {
    const { l, w, pitch, ends } = wing,
      at = onWing(wing, eave),
      // A hip keeps its own glass bare.
      [from, to] = ends.map((end) => l - (end === "hip" ? w : 0)) as [number, number]
    for (const s of along(from + to))
      for (const side of [-1, 1]) {
        const p = (u: number, v: number) => at(u, side * v, pitch * (w - v) + OVER),
          [u0, u1] = [s - from - BAR.half, s - from + BAR.half] as const
        tris.face(p(u0, 0), p(u1, 0), p(u1, w), p(u0, w), UP, hex)
      }
  }
}
