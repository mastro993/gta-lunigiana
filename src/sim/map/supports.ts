/**
 * What holds a bridge's deck up: piers under it, an abutment at each end and, on a masonry one, the
 * arches between them. The map build lays them out and walls them (src/tools/supports.ts) and the
 * renderer draws them (src/render/supports.ts), both from the sizes here, so a pier stops whoever
 * walks into what is drawn. Pure: it imports no map.
 *
 * @module map/supports
 */
import { DECK_SLAB, type RoadClass } from "./kinds.ts"

/**
 * A bridge piece's supports, each place m along its line from its first vertex: where its `piers`
 * and its `abutments` stand, their middles, in the piece itself; and its `arches`, three numbers
 * each (from, to, rise), between the faces of what holds them up, an arch over a joint with the next
 * piece in both (so from or to may lie past the piece's ends).
 */
export interface Supports {
  readonly piers?: ReadonlyArray<number>
  readonly abutments?: ReadonlyArray<number>
  readonly arches?: ReadonlyArray<number>
  /** Where no pier fits between the ways under the deck, the columns that do, each with how far left of the line it stands, m: two numbers each (place, off). */
  readonly columns?: ReadonlyArray<number>
  /** Whether its piers are shafts narrower than the slab: a concrete bridge's, or a long footbridge's. */
  readonly shafts?: true
}

/** `supports` with their places `by` m farther along, for a line that starts that much before the piece's. */
export const shifted = (supports: Supports, by: number): Supports => ({
  ...supports,
  ...(supports.piers === undefined ? {} : { piers: supports.piers.map((s) => s + by) }),
  ...(supports.abutments === undefined ? {} : { abutments: supports.abutments.map((s) => s + by) }),
  ...(supports.arches === undefined
    ? {}
    : { arches: supports.arches.map((v, k) => (k % 3 === 2 ? v : v + by)) }),
  ...(supports.columns === undefined
    ? {}
    : { columns: supports.columns.map((v, k) => (k % 2 === 1 ? v : v + by)) }),
})

/** The classes whose bridges and tunnels' portals are concrete: the main, the provincial and the unclassified roads. Other ways' and the railway's are masonry. */
const CONCRETE: ReadonlySet<string> = new Set<RoadClass>([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
])

/** Whether a bridge of class `cls` is concrete, else masonry. */
export const isConcrete = (cls: string): boolean => CONCRETE.has(cls)

/** Half an abutment's length along its deck, m: it stands that far in from the deck's end. */
export const ABUTMENT = 0.6

/** Half a column's side, m. */
export const COLUMN = 0.35

/** A support's half sizes across and along its deck, m. */
export interface Footprint {
  readonly across: number
  readonly along: number
}

/** `v` within `lo` … `hi`. */
const clamp = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v))

/**
 * The size of a support `height` m tall (from the ground to the deck's underside) under a deck `w` m
 * wide: an abutment and a masonry pier as wide as the slab; a concrete pier, or a long
 * footbridge's, a narrower shaft; either thicker the taller it is.
 */
export const footprintOf = (
  kind: "abutment" | "masonry" | "shaft",
  w: number,
  height: number,
): Footprint => {
  const slab = w / 2 + DECK_SLAB.margin
  if (kind === "abutment") return { across: slab, along: ABUTMENT }
  if (kind === "masonry") return { across: slab, along: clamp(0.5 + 0.03 * height, 0.5, 1.5) }
  return { across: Math.max(0.4, 0.55 * slab), along: clamp(0.4 + 0.025 * height, 0.4, 2) }
}

/** How far the underside of an arch of `rise` m lies under its crown `at` m along, between `from` and `to`, m: half an ellipse. */
export const archDrop = (from: number, to: number, rise: number, at: number): number => {
  const u = clamp((2 * at - from - to) / (to - from), -1, 1)
  return rise * (1 - Math.sqrt(1 - u * u))
}
