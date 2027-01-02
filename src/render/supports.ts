/**
 * What holds a bridge's deck up, drawn under it: its abutments, its piers with a cap under a
 * concrete deck, and a masonry one's arches with the walls over them, where the map build laid them
 * (`Supports` in src/sim/map/supports.ts) and the map's walls stand round their feet.
 *
 * @module render/supports
 */
import { DECK_SLAB } from "../sim/map/index.ts"
import { archDrop, COLUMN, footprintOf, type Supports } from "../sim/map/supports.ts"
import type { SinkAt, Triangles } from "./geometry.ts"
import { terrainY } from "./ground.ts"

/** A bridge to hold up: its line, its deck's top at vertex k (render y), its carriageway's width, its colour, whether it is concrete, and its supports. */
export interface Held {
  readonly pts: ReadonlyArray<number>
  readonly y: (k: number) => number
  readonly width: number
  readonly hex: number
  readonly concrete: boolean
  readonly supports?: Supports | undefined
}

/** How far into the ground a support's foot goes, m, so none shows light under it on a bank. */
const SUNK = 0.6
/** A concrete pier's cap: its height, the share of the slab's width it takes, and how far it stands out along the deck, m. */
const CAP = { height: 0.9, width: 0.88, out: 0.25 } as const
/** How deep the beam over a pair of columns is, m. */
const BEAM = 0.7
/** How much narrower a shaft is at its top than at its foot: each half, m a metre of its height, down to a share of it. */
const TAPER = { rate: 0.015, most: 0.65 } as const
/** The most a straight facet of an arch turns, as a share of its span. */
const FACET = 1 / 12

/** A point on a bridge's segment: where, the way along it (a unit) and the deck's top there (render y). */
interface Spot {
  readonly x: number
  readonly y: number
  readonly ux: number
  readonly uy: number
  readonly top: number
}

/** Half sizes of a block across and along the deck, m. */
interface Half {
  readonly across: number
  readonly along: number
}

/** A block under `spot` from `top` (render y) down to `bottom`, or to SUNK under the terrain at each corner, its foot `foot` and its top `head` in size. */
const block = (
  tris: Triangles,
  { x, y, ux, uy }: Spot,
  head: Half,
  foot: Half,
  top: number,
  bottom: number | undefined,
  hex: number,
): void => {
  const corner = ({ across, along }: Half, a: number, l: number) =>
    [x + ux * along * l - uy * across * a, y + uy * along * l + ux * across * a] as const
  // Round the block: each corner's side across and along.
  const round = [
    [-1, -1],
    [-1, 1],
    [1, 1],
    [1, -1],
  ] as const
  const tops = round.map(([a, l]) => {
      const [px, py] = corner(head, a, l)
      return [px, top, -py] as const
    }),
    feet = round.map(([a, l]) => {
      const [px, py] = corner(foot, a, l)
      return [px, bottom ?? Math.min(top, terrainY(px, py) - SUNK), -py] as const
    })
  round.forEach(([a, l], k) => {
    const n = (k + 1) % 4,
      [b, m] = round[n]!,
      across = (a + b) / 2,
      along = (l + m) / 2
    tris.face(
      feet[k]!,
      feet[n]!,
      tops[n]!,
      tops[k]!,
      [ux * along - uy * across, 0, -(uy * along + ux * across)],
      hex,
    )
  })
  if (bottom !== undefined) tris.face(feet[0]!, feet[1]!, feet[2]!, feet[3]!, [0, -1, 0], hex)
}

/** Draws what holds `held`'s deck up under its segments k0 … k1, each support in the chunk it stands in and each arch's facets in theirs. */
export const drawSupports = (
  at: SinkAt,
  { pts, y, width, hex, concrete, supports }: Held,
  k0: number,
  k1: number,
): void => {
  if (supports === undefined) return
  const { piers = [], abutments = [], arches = [], columns = [], shafts = false } = supports,
    slab = width / 2 + DECK_SLAB.margin,
    last = pts.length / 2 - 2
  let from = 0
  for (let k = 0; k <= Math.min(k1, last); k++) {
    const ax = pts[2 * k]!,
      ay = pts[2 * k + 1]!,
      dx = pts[2 * k + 2]! - ax,
      dy = pts[2 * k + 3]! - ay,
      length = Math.hypot(dx, dy),
      to = from + length
    if (k >= k0 && length > 0) {
      const ux = dx / length,
        uy = dy / length,
        ya = y(k),
        yb = y(k + 1)
      const spot = (s: number): Spot => {
        const t = (s - from) / length
        return { x: ax + dx * t, y: ay + dy * t, ux, uy, top: ya + (yb - ya) * t }
      }
      const within = (s: number) => s >= from && (s < to || (k === last && s <= to + 0.02))
      for (const s of abutments) {
        if (!within(s)) continue
        const here = spot(s),
          size = footprintOf("abutment", width, 0)
        block(
          at(here.x, here.y).solid,
          here,
          size,
          size,
          here.top - DECK_SLAB.depth,
          undefined,
          hex,
        )
      }
      for (const s of piers) {
        if (!within(s)) continue
        const here = spot(s),
          tris = at(here.x, here.y).solid,
          under = here.top - DECK_SLAB.depth,
          height = Math.max(0, under - terrainY(here.x, here.y)),
          size = footprintOf(shafts ? "shaft" : "masonry", width, height),
          narrower = (half: number) => Math.max(TAPER.most * half, half - TAPER.rate * height),
          head = shafts ? { across: narrower(size.across), along: narrower(size.along) } : size,
          cap = concrete && height > 2 * CAP.height
        if (cap)
          block(
            tris,
            here,
            { across: slab * CAP.width, along: head.along + CAP.out },
            { across: slab * CAP.width, along: head.along + CAP.out },
            under,
            under - CAP.height,
            hex,
          )
        block(tris, here, head, size, cap ? under - CAP.height : under, undefined, hex)
      }
      for (let c = 0; c + 1 < columns.length; c += 2) {
        const s = columns[c]!,
          off = columns[c + 1]!
        if (!within(s)) continue
        const here = spot(s),
          tris = at(here.x, here.y).solid,
          under = here.top - DECK_SLAB.depth,
          beam = { across: slab, along: COLUMN + 0.1 },
          side = { across: COLUMN, along: COLUMN }
        // One beam across the deck over its columns, drawn with the first of them.
        if (c === 0 || columns[c - 2] !== s) block(tris, here, beam, beam, under, under - BEAM, hex)
        block(
          tris,
          { ...here, x: here.x - uy * off, y: here.y + ux * off },
          side,
          side,
          under - BEAM,
          undefined,
          hex,
        )
      }
      for (let a = 0; a + 2 < arches.length; a += 3) {
        const [s0, s1, rise] = arches.slice(a, a + 3) as [number, number, number],
          begin = Math.max(s0, from),
          end = Math.min(s1, to)
        if (end <= begin) continue
        // Cut where the whole arch is, so its two pieces meet: every FACET of its span, and at the segment's ends.
        const step = (s1 - s0) * FACET,
          cuts = [begin]
        for (let c = Math.floor((begin - s0) / step) + 1; s0 + c * step < end - 1e-6; c++)
          if (s0 + c * step > begin + 1e-6) cuts.push(s0 + c * step)
        cuts.push(end)
        for (let c = 0; c + 1 < cuts.length; c++) {
          const p = spot(cuts[c]!),
            q = spot(cuts[c + 1]!),
            tris = at((p.x + q.x) / 2, (p.y + q.y) / 2).solid
          /** A point `side` of the deck at `v`, `drop` m under its slab's underside. */
          const point = (v: Spot, side: number, drop: number) =>
            [
              v.x - uy * slab * side,
              v.top - DECK_SLAB.depth - drop,
              -(v.y + ux * slab * side),
            ] as const
          const dp = archDrop(s0, s1, rise, cuts[c]!),
            dq = archDrop(s0, s1, rise, cuts[c + 1]!)
          tris.face(
            point(p, -1, dp),
            point(q, -1, dq),
            point(q, 1, dq),
            point(p, 1, dp),
            [0, -1, 0],
            hex,
          )
          for (const side of [-1, 1])
            tris.face(
              point(p, side, dp),
              point(q, side, dq),
              point(q, side, 0),
              point(p, side, 0),
              [-uy * side, 0, -ux * side],
              hex,
            )
        }
      }
    }
    from = to
  }
}
