// The width of a stream or a river by reach: the floor of its channel in the terrain, held near what
// its catchment gives. OSM draws a river as few long ways and tags none with a width, so a way is cut
// into pieces where its width changes, each of one size.
import { Ops } from "@typeonce/ritmo-math"

import { arcLengths, type V } from "./geometry.ts"
import type { WaterSize } from "./water-sizes.ts"

/** Watercourse OSM maps per km² of catchment, km (the median of the map's catchments, 3.6-4.1 at every size). */
export const KM_PER_KM2 = 3.8
/**
 * Watercourse (km) draining into a stream from which its width is measured, 2 km² of catchment: a
 * bed there is 6 m wide, the least the 4 m grid carves, so a smaller stream keeps its class.
 */
const MEASURED_FROM = 2 * KM_PER_KM2
/**
 * A channel's width (m) at 1 km² of catchment, and the power of the catchment it widens with: the
 * medians of what lies within 0.5 m of its lowest point over Lunigiana's streams, the channel the
 * usual flow keeps, are 5.5 m at 1-2 km², 9 at 8-20, 13 at 35-60 and 23 at 120-300.
 */
const AT_1_KM2 = 4.8,
  GROWTH = 0.27
/**
 * The shares of that width a measured floor counts between: a terrace beside the channel, or a terrain
 * too coarse to show one, is no bed.
 */
const LEAST = 0.4,
  MOST = 2.5
/**
 * The floor is what stands within this of the section's lowest point, m: the gravel beside the water
 * too. Within 0.5 m the beds come out 0.79 as wide as the gravel the orthophotos show (the mean of 21
 * reaches), within 1 m 0.96.
 */
const FLOOR = 1
/** Sections stand this far apart along the stream (m), reach this far either side of it in steps of `STEP`, and look for the channel within `OFF` of the line. */
const APART = 20,
  SIDE = 40,
  STEP = 1,
  OFF = 12
/** A reach's floor is the median of the sections this far up and down it, m. */
const WINDOW = 150
/** Fewer sections than this along a way are no measure of its floor. */
const ENOUGH = 5
/** The shortest piece a way is cut into, m. */
const PIECE = 200
/** The share its width changes by where a way is cut. */
const CHANGE = 0.25
/** The gravel bed's widest half-width, m: a wider river is drawn by its polygon, and a piece stays within the tiles' halo. */
const WIDEST_BED = 13.5
/** The widest water, m: the Magra's below Aulla between its bars (18-37 m, median 25). */
const WIDEST = 25

const median = (values: ReadonlyArray<number>) =>
  [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

/** The width of the channel's floor across the stream at (x, y), which runs along the unit vector (ux, uy), m. */
const floorAt = (
  ground: (x: number, y: number) => number,
  x: number,
  y: number,
  ux: number,
  uy: number,
): number => {
  const z = Array.from({ length: (2 * SIDE) / STEP + 1 }, (_, i) => {
    const d = i * STEP - SIDE
    return ground(x - uy * d, y + ux * d)
  })
  let low = SIDE / STEP
  for (let i = (SIDE - OFF) / STEP; i <= (SIDE + OFF) / STEP; i++) if (z[i]! < z[low]!) low = i
  let from = low,
    to = low
  while (from > 0 && z[from - 1]! <= z[low]! + FLOOR) from--
  while (to < z.length - 1 && z[to + 1]! <= z[low]! + FLOOR) to++
  return (to - from + 1) * STEP
}

/** The channel's floor along `pts`, m, at each vertex: the median of the sections within `WINDOW` of it. None along a way too short to tell. */
const floors = (
  pts: ReadonlyArray<V>,
  s: ReadonlyArray<number>,
  ground: (x: number, y: number) => number,
): Array<number> | undefined => {
  const sections: Array<{ readonly at: number; readonly floor: number }> = []
  for (let k = 1, at = Math.min(APART, s.at(-1)!) / 2; k < pts.length; k++)
    for (; at < s[k]!; at += APART) {
      const a = pts[k - 1]!,
        b = pts[k]!,
        len = s[k]! - s[k - 1]!,
        t = (at - s[k - 1]!) / len,
        ux = (b.x - a.x) / len,
        uy = (b.y - a.y) / len
      const floor = floorAt(ground, a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, ux, uy)
      sections.push({ at, floor })
    }
  if (sections.length < ENOUGH) return undefined
  return s.map((at) =>
    median(sections.flatMap((o) => (Math.abs(o.at - at) <= WINDOW ? [o.floor] : []))),
  )
}

/**
 * The bed's width (m, even) of a stream whose floor measures `floor`, `km` of watercourse draining
 * into it: halfway, as a share, from what its catchment gives to the floor, so a gravel fan is wider
 * and a gorge narrower than most, and one odd section makes no step in the bed. Unmeasured, it is what
 * the catchment gives.
 */
const bedWidth = (floor: number | undefined, km: number): number => {
  const usual = AT_1_KM2 * Ops.pow(km / KM_PER_KM2, GROWTH),
    held = Math.min(MOST * usual, Math.max(LEAST * usual, floor ?? usual))
  return Math.max(6, 2 * Math.round(Math.sqrt(usual * held) / 2))
}

/**
 * The size of a stream in a bed `width` m wide: 1 m of gravel either side of the water of a small
 * one, half the bed under water in a wide one, as the orthophotos show them (the Aulella's 12 m in
 * 26, the Rosaro's 7 in 14, the Pesciola's 6 in 8), and a quarter as deep as the water is wide.
 */
const sizeOf = (width: number): WaterSize => {
  const w = Math.min(WIDEST, Math.max(width / 2, Math.min(6, width - 2)))
  return {
    w,
    bed: Math.max(w / 2, Math.min(WIDEST_BED, width / 2)),
    depth: Math.min(2.5, Math.max(1, w / 4)),
  }
}

/** A reach of a stream: its vertices, the first the last of the reach before it, and its size where it is measured. */
export interface Reach {
  readonly pts: ReadonlyArray<V>
  readonly size?: WaterSize
}

/**
 * The stream `pts` in reaches of one size, down from its first vertex. `km` gives the watercourse
 * draining into it at an OSM node; where that is under `MEASURED_FROM` the reach has no size of its
 * own. It is cut `PIECE` m from its ends and its last cut at least, and at no node another way holds
 * (`shared`), so a stream that joins it still meets a line that runs on past its mouth.
 */
export const reaches = (
  pts: ReadonlyArray<V>,
  km: (node: string) => number | undefined,
  ground: (x: number, y: number) => number,
  shared: (node: string) => boolean,
): Array<Reach> => {
  // A vertex the clip put in, where the play area's outline cuts the stream, takes the watercourse of
  // the nearest node up it, or down it at its start.
  const known = pts.map(({ id }) => (id === undefined ? undefined : km(id)))
  let last = known.find((v) => v !== undefined) ?? 0
  const drained = known.map((v) => (last = v ?? last))
  if (drained.every((v) => v < MEASURED_FROM)) return [{ pts }]
  const s = arcLengths(pts),
    floor = floors(pts, s, ground),
    widths = drained.map((v, k) => (v < MEASURED_FROM ? 0 : bedWidth(floor?.[k], v)))
  const out: Array<Reach> = []
  const add = (from: number, to: number, width: number) =>
    out.push({
      pts: pts.slice(from, to + 1),
      ...(width === 0 ? {} : { size: sizeOf(width) }),
    })
  let from = 0,
    width = widths[0]!
  for (let k = 1; k < pts.length - 1; k++) {
    const { id } = pts[k]!,
      next = widths[k]!
    if (Math.abs(next - width) < CHANGE * Math.max(width, 1)) continue
    if (id === undefined || shared(id)) continue
    if (s[k]! - s[from]! < PIECE || s.at(-1)! - s[k]! < PIECE) continue
    add(from, k, width)
    ;[from, width] = [k, next]
  }
  add(from, pts.length - 1, width)
  return out
}
