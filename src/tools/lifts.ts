// The aerialways: each OSM way tagged `aerialway=<kind>` of a drawn kind (`LIFT_SHAPES`) becomes a
// `Lift` of the global map, its pylons placed here and its stations flagged. The renderer draws
// them (src/render/lifts.ts).
import type { Lift } from "../sim/map/index.ts"
import { isLiftKind, LIFT_SHAPES } from "../sim/map/kinds.ts"
import { lineVertices } from "./features.ts"
import { flatLine, pointInRing, ringBox, segDist2, type V } from "./geometry.ts"
import type { Osm } from "./osm.ts"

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

/**
 * The lifts of `osm`: each way tagged with a drawn `aerialway` kind, its pylons the way's
 * `aerialway=pylon` nodes where it has any, else its vertices with a pylon added wherever a span is
 * longer than `PYLON_SPACING`; a carpet has its two ends alone. A lift with an end outside the play
 * area is left out (the cut would leave a station standing in the open and the cable running on
 * beyond the tiles), and a station is flagged away where a building stands by its end. Disused lifts
 * (`disused=yes`) stand and are drawn; abandoned and razed ones carry other keys and are not lifts.
 */
export const extractLifts = (osm: Osm, sites: LiftSites): Array<Lift> =>
  [...osm.ways.values()].flatMap((w) => {
    const kind = w.tags.aerialway
    if (kind === undefined || !isLiftKind(kind) || w.nds.length < 2) return []
    const all = lineVertices(osm, w.nds),
      first = all[0]!,
      last = all.at(-1)!
    if (all.length < 2 || !sites.inside(first.x, first.y) || !sites.inside(last.x, last.y))
      return []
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
    return [
      {
        id: +w.id,
        kind,
        ...(name === undefined ? {} : { name }),
        pts: flatLine(pts),
        stations: [!sites.built(first.x, first.y), !sites.built(last.x, last.y)] as const,
      },
    ]
  })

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
