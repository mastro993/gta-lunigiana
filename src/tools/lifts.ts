// The aerialways: each OSM way tagged `aerialway=<kind>` of a drawn kind (`LIFT_SHAPES`) becomes a
// `Lift` of the global map, its pylons placed here and its stations flagged. The renderer draws
// them (src/render/lifts.ts).
import type { Area, Lift } from "../sim/map/index.ts"
import { isLiftKind, LIFT_SHAPES } from "../sim/map/kinds.ts"
import { lineVertices } from "./features.ts"
import { flatLine, pointInRing, ringBox, segDist2, type V } from "./geometry.ts"
import type { Osm } from "./osm.ts"
import { cutAlong } from "./pistes.ts"

/**
 * The farthest apart (m) pylons are spaced along a lift that has no `aerialway=pylon` node, by its
 * shape: a chair lift's towers stand 60 to 130 m apart on Zum Zeri's Fabei (10 pylons along 845 m,
 * OSM's nodes), a surface lift's poles closer, as its haul rope sags under its own weight; a carpet
 * has none.
 */
export const PYLON_SPACING = { ropeway: 70, tow: 40 } as const

/** How near a building's outline an end must lie (m) for a station not to be drawn there: the stations OSM maps as buildings stand 5 to 34 m off the ends of Zum Zeri's lifts, and a drawn one would stand on or beside the real one. */
export const STATION_ROOM = 12

/** What `extractLifts` asks of the build: where the play area is, and where a building stands. */
export interface LiftSites {
  /** Whether (x, y) lies in the play area. */
  readonly inside: (x: number, y: number) => boolean
  /** Whether a building stands within `STATION_ROOM` of (x, y). */
  readonly built: (x: number, y: number) => boolean
}

/** `pts` with a point added in each span longer than `max` m, evenly, so none is longer. */
const spaced = (pts: ReadonlyArray<V>, max: number): Array<V> =>
  pts.flatMap((p, k) => {
    const q = pts[k + 1]
    if (q === undefined) return [p]
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / max)
    return Array.from({ length: n }, (_, i): V => ({
      x: p.x + ((q.x - p.x) * i) / n,
      y: p.y + ((q.y - p.y) * i) / n,
    }))
  })

/** A drawn lift before its stations are flagged: what the corridor under it (`liftCuts`) and the lift (`extractLifts`) are made from. */
export type LiftLine = Omit<Lift, "stations">

/**
 * The lines of `osm`'s lifts: each way tagged with a drawn `aerialway` kind, its pylons the way's
 * `aerialway=pylon` nodes where it has any, else its vertices with a pylon added wherever a span is
 * longer than `PYLON_SPACING`; a carpet has its two ends alone. A lift with an end outside the play
 * area (`inside`) is left out: the cut would leave a station standing in the open and the cable
 * running on beyond the tiles. Disused lifts (`disused=yes`) stand and are drawn; abandoned and
 * razed ones carry other keys and are not lifts.
 */
export const liftLines = (osm: Osm, inside: LiftSites["inside"]): Array<LiftLine> =>
  [...osm.ways.values()].flatMap((w) => {
    const kind = w.tags.aerialway
    if (kind === undefined || !isLiftKind(kind) || w.nds.length < 2) return []
    const all = lineVertices(osm, w.nds),
      first = all[0]!,
      last = all.at(-1)!
    if (all.length < 2 || !inside(first.x, first.y) || !inside(last.x, last.y)) return []
    const shape = LIFT_SHAPES[kind],
      inner = all.slice(1, -1),
      pylons = inner.filter((v) => osm.nodes.get(v.id!)?.tags.aerialway === "pylon")
    const pts =
      shape === "carpet"
        ? [first, last]
        : pylons.length > 0
          ? [first, ...pylons, last]
          : spaced([first, ...inner, last], PYLON_SPACING[shape])
    const name = w.tags.name
    return [{ id: +w.id, kind, ...(name === undefined ? {} : { name }), pts: flatLine(pts) }]
  })

/** The lifts of `osm` (`liftLines`), a station left off where a building stands by its end (`sites.built`). */
export const extractLifts = (osm: Osm, sites: LiftSites): Array<Lift> =>
  liftLines(osm, sites.inside).map((line) => {
    const { pts } = line
    return {
      ...line,
      stations: [!sites.built(pts[0]!, pts[1]!), !sites.built(pts.at(-2)!, pts.at(-1)!)] as const,
    }
  })

/**
 * How wide the tree-free cut under a lift is (m), by its shape, as the Zum Zeri lifts' cuts measure
 * on Regione Toscana's two summer orthophotos, 2021 and 2023 (20 cm, CC BY 4.0), by the method of
 * `PISTE_WIDTHS` (transects every 10 m along the line, ±40 m across it, open where the 1.4 m mean
 * luminance is over the crop's Otsu threshold, 94 and 100, the run of open ground holding the line's
 * point; each flight's median, the two averaged and rounded to the metre):
 * - ropeway (the Fabei chair lift 49049396, 70 and 77 stations): 12.6 and 12.9 m, 13 m. The cut
 *   under its masts is a narrow lane through the beeches, wider (the quartiles' 8 to 21 m) where it
 *   crosses a piste;
 * - tow (the Cippo 15 platter 49049395, 55 and 64 stations): 5.4 and 7.2 m, 6 m, the lane under its
 *   low poles;
 * - carpet (the magic carpet 325060822): its belt is 1.2 m wide and lies on a meadow whose open
 *   ground the transects read as 33 m wide in 2021 and 8 m in 2023 over three stations (the cut is no
 *   lane); it takes the tow's 6 m, the narrowest lane measured, for the belt and room beside it. Its
 *   eastern half crosses a stand of beeches on the 2023 photo (a slot 6 m wide is cut through it).
 * The line lies in the middle of the cut (median offset 1.2 to 1.7 m on the chair lift, 0.8 to 0.9 m
 * on the platter), so the band is centred on it.
 */
export const LIFT_CUT_WIDTHS = { ropeway: 13, tow: 6, carpet: 6 } as const

/**
 * The areas of the cuts under `lines`: a `piste` band `LIFT_CUT_WIDTHS` wide along each, which clears
 * the woods under the lift's line and nothing else (a lift over a road, a house or a rock leaves it
 * its cover), as a piste's band does (`cutAlong`); the trees keep off it as off any open ground.
 */
export const liftCuts = (lines: ReadonlyArray<LiftLine>): Array<Area> =>
  lines.flatMap(({ kind, pts }) =>
    cutAlong(
      Array.from({ length: pts.length / 2 }, (_, k): V => ({ x: pts[2 * k]!, y: pts[2 * k + 1]! })),
      LIFT_CUT_WIDTHS[LIFT_SHAPES[kind]],
    ),
  )

/**
 * Whether a building (a flat outer ring each) stands within `room` m of (x, y): its outline passes
 * that near, or the point is inside it.
 */
export const builtNear =
  (rings: ReadonlyArray<ReadonlyArray<number>>, room = STATION_ROOM) =>
  (x: number, y: number): boolean =>
    rings.some((ring) => {
      const [x0, y0, x1, y1] = ringBox(ring)
      if (x < x0 - room || x > x1 + room || y < y0 - room || y > y1 + room) return false
      for (let k = 0, n = ring.length / 2; k < n; k++) {
        const j = (k + 1) % n
        if (
          segDist2(x, y, ring[2 * k]!, ring[2 * k + 1]!, ring[2 * j]!, ring[2 * j + 1]!).d2 <=
          room * room
        )
          return true
      }
      return pointInRing(x, y, ring)
    })
