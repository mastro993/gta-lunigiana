/**
 * Glass roofs: the skylights of an industrial shed, pale strips and panes a hand's breadth over its
 * metal sheet (`roofs.ts`), and the bars between a greenhouse's panes.
 *
 * @module render/buildings/glass
 */
import type { Building } from "../../sim/map/index.ts"
import { clipRing, type P, signedArea } from "../../tools/geometry.ts"
import type { Triangles } from "../geometry.ts"
import { yOf } from "../ground.ts"
import { PALETTE } from "../palette.ts"
import { type OrientedBox, orientedBox } from "./footprints.ts"
import type { Look } from "./materials.ts"
import { onWing } from "./roof-mesh.ts"
import { riseAt, type Roof } from "./roofs.ts"
import { FOOTING, panel, pointOn, type Span, wallsOf } from "./walls.ts"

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

/** The outline of `b` and its courtyards' in the frame of its rectangle, m from the centre: u along it, v to the left, which a single slope climbs. */
const outlineOf = (b: Building, { cx, cy, ux, uy }: OrientedBox): Array<Array<P>> =>
  [b.outer, ...(b.holes ?? [])].map((ring) =>
    Array.from({ length: ring.length / 2 }, (_, k): P => {
      const dx = ring[2 * k]! - cx,
        dy = ring[2 * k + 1]! - cy
      return [dx * ux + dy * uy, dy * ux - dx * uy]
    }),
  )

/** Draws the rectangle from (u0, v0) to (u1, v1), in the frame of `box`, over the single slope `roof`. */
const onSlope = (
  tris: Triangles,
  { cx, cy, ux, uy }: OrientedBox,
  roof: Roof,
  eave: number,
  [u0, v0, u1, v1]: readonly [number, number, number, number],
  hex: number,
): void => {
  const p = (u: number, v: number) => {
    const x = cx + ux * u - uy * v,
      y = cy + uy * u + ux * v
    return [x, eave + riseAt(roof, x, y) + OVER, -y] as const
  }
  tris.face(p(u0, v0), p(u1, v0), p(u1, v1), p(u0, v1), UP, hex)
}

/** Panes in rows over the single slope `roof` of `b`, each where the whole of it lies on the roof. */
const drawPanes = (tris: Triangles, b: Building, roof: Roof, eave: number): void => {
  const box = orientedBox(b.outer),
    [outer, ...holes] = outlineOf(b, box),
    { a, b: half } = box,
    { width, length, across, along, clear } = PANE,
    /** The area of `ring` within a pane and the roof kept round it, m². */
    within = (ring: ReadonlyArray<P>, u: number, v: number) => {
      const du = length / 2 + clear,
        dv = width / 2 + clear
      return Math.abs(signedArea(clipRing(ring, [u - du, v - dv, u + du, v + dv])))
    },
    whole = (length + 2 * clear) * (width + 2 * clear) - 1e-6,
    rows = Math.floor((2 * half) / across),
    count = Math.floor((2 * a) / along)
  for (let i = 0; i < rows; i++)
    for (let k = 0; k < count; k++) {
      const u = (k + 0.5 - count / 2) * along,
        v = (i + 0.5 - rows / 2) * across
      if (within(outer!, u, v) < whole || holes.some((hole) => within(hole, u, v) > 1e-6)) continue
      const pane = [u - length / 2, v - width / 2, u + length / 2, v + width / 2] as const
      onSlope(tris, box, roof, eave, pane, PALETTE.greenhouseGlass)
    }
}

/** The skylights of the industrial shed `b`, on the slopes of its metal roof. */
export const drawSkylights = (tris: Triangles, b: Building, { eave, roof }: Look): void => {
  if (roof.form === "gable" || roof.form === "hip") drawStrips(tris, roof, eave)
  else if (roof.form === "shed") drawPanes(tris, b, roof, eave)
}

/** The stretches of the line at `u` that lie on the glass of `outline`, from its lowest v up. */
const stretchesAt = (outline: ReadonlyArray<ReadonlyArray<P>>, u: number): Array<Span> => {
  const cuts = outline
    .flatMap((ring) =>
      ring.flatMap(([u0, v0], k) => {
        const [u1, v1] = ring[(k + 1) % ring.length]!
        return u0 > u === u1 > u ? [] : [v0 + ((v1 - v0) * (u - u0)) / (u1 - u0)]
      }),
    )
    .toSorted((p, q) => p - q)
  return Array.from({ length: cuts.length / 2 }, (_, k) => [cuts[2 * k]!, cuts[2 * k + 1]!])
}

/** The bars between the panes of the greenhouse `b`: up its walls, to the eaves or to its single slope, and over its roof from its foot to its ridge or its head. */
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
      for (const s of along(wall.len)) {
        const span = [s - BAR.half, s + BAR.half] as const,
          top = (at: number) =>
            eave + (roof.form === "shed" ? riseAt(roof, ...pointOn(wall, at, 0)) : 0)
        panel(tris, wall, span, base, [top(span[0]), top(span[1])], hex, BAR.out)
      }
  if (roof.form === "shed") {
    const box = orientedBox(b.outer),
      outline = outlineOf(b, box),
      // Just inside the outline's ends, where a line along one of its walls would miss it.
      end = box.a - BAR.out
    for (const s of along(2 * end)) {
      const [u0, u1] = [s - end - BAR.half, s - end + BAR.half]
      // Where a skewed wall cuts a bar off, it ends at the first of its two edges to meet it.
      for (const [p0, p1] of stretchesAt(outline, u0))
        for (const [q0, q1] of stretchesAt(outline, u1)) {
          const [v0, v1] = [Math.max(p0, q0), Math.min(p1, q1)]
          if (v0 < v1) onSlope(tris, box, roof, eave, [u0, v0, u1, v1], hex)
        }
    }
  }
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
