// The garden walls, the fences and the hedges (issue #166) as barriers: the surveys' lines
// (survey-enclosures.ts) and OSM's `barrier=wall`, `fence` and `hedge` where no survey draws them,
// clear of the streets beside them, open at the ways through them and at the gates OSM maps.
import { staticGrid } from "../sim/collide.ts"
import type { Barrier } from "../sim/map/index.ts"
import { type EnclosureKind, isEnclosure } from "../sim/map/kinds.ts"
import { besideStreets } from "./beside-streets.ts"
import { openAtGates, taggedHeight } from "./city-walls.ts"
import { collect } from "./collect.ts"
import type { SurveyEnclosure } from "./ctr.ts"
import { type BuildingF, lineVertices, type RoadF, toPlay } from "./features.ts"
import { flatLine, inRings, nearBoxes, ringBox } from "./geometry.ts"
import type { Osm } from "./osm.ts"
import { segIndex } from "./spatial-index.ts"
import { hasKerbs } from "./spawns.ts"
import { opened } from "./wall-pieces.ts"
import { openBarriers } from "./walls.ts"

/** An enclosure, a barrier of one of its kinds. */
type Enclosure = Barrier & { readonly kind: EnclosureKind }

/**
 * How far past its carriageway's edge an enclosure stands off a drivable road, m: past the people
 * walking on its verge (0.8 m out, `vergeOf`, and their radius) and, where cars park along its kerbs,
 * past those (1 m out, clear of walls by 1.3 m: `parkedSpots`).
 */
const STRIP = { verge: 1.25, kerb: 2.35 } as const
/** An OSM line this near a surveyed one is the same enclosure, m. */
const SAME = 2
/** A piece left shorter than this encloses nothing, m. */
const SHORTEST = 0.5

/** OSM's garden walls, fences and hedges in play, with its height where tagged, open at the gates on them. */
export const extractEnclosures = (osm: Osm, clip = toPlay): Array<Enclosure> =>
  [...osm.ways.values()].flatMap((w) => {
    const kind = w.tags.barrier
    if (kind === undefined || !isEnclosure(kind)) return []
    const height = taggedHeight(w.tags)
    return openAtGates(
      osm,
      w.nds,
      clip(lineVertices(osm, w.nds)).map((pts) => ({
        kind,
        ...(height === undefined ? {} : { height }),
        pts: flatLine(pts),
      })),
    ) as Array<Enclosure>
  })

/** `lines` of OSM's but the stretches a surveyed line runs within SAME m of. */
const unsurveyed = (
  lines: ReadonlyArray<Barrier>,
  survey: ReadonlyArray<Barrier>,
): Array<Barrier> => {
  // The surveyed segments by OSM's alone: an index of them all is an object a segment.
  const drawn = segIndex<null>(),
    near = nearBoxes(lines.map(({ pts }) => ringBox(pts)))
  for (const { pts } of survey)
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!]
      if (
        near(
          Math.min(ax, bx) - SAME,
          Math.min(ay, by) - SAME,
          Math.max(ax, bx) + SAME,
          Math.max(ay, by) + SAME,
        )
      )
        drawn.add(ax, ay, bx, by, SAME, null)
    }
  return opened(lines, (x, y) => drawn.covers(x, y))
}

const lengthOf = (pts: ReadonlyArray<number>): number => {
  let length = 0
  for (let k = 0; k + 3 < pts.length; k += 2)
    length += Math.hypot(pts[k + 2]! - pts[k]!, pts[k + 3]! - pts[k + 1]!)
  return length
}

/** The enclosures as they stand among `roads` and `buildings`: the `survey`'s, then OSM's it lacks. */
export const enclosures = (
  osm: Osm,
  survey: ReadonlyArray<SurveyEnclosure>,
  roads: ReadonlyArray<RoadF>,
  buildings: ReadonlyArray<Pick<BuildingF, "outer">>,
  clip = toPlay,
): Array<Barrier> => {
  const all = [...survey, ...unsurveyed(extractEnclosures(osm, clip), survey)]
  const boxes = buildings.map((b) => ringBox(b.outer)),
    near = staticGrid(boxes.length, (k) => boxes[k]!, 64)
  const built = (x: number, y: number): boolean => {
    let hit = false
    near(x, y, x, y, (k) => (hit ||= inRings([buildings[k]!.outer], x, y)))
    return hit
  }
  const strip = (road: RoadF) => (hasKerbs(road) ? STRIP.kerb : STRIP.verge)
  // Moved first: a street that runs beside a garden wall would open all of it.
  const clear = besideStreets(all, roads, strip, built)
  // The indexes the moves read, before the openings build theirs (docs/standards/map.md, build memory).
  collect()
  return openBarriers(clear, roads).filter(({ pts }) => lengthOf(pts) >= SHORTEST)
}
