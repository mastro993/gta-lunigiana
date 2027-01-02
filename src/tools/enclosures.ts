// The garden walls, the fences and the hedges (issue #166) as barriers: the surveys' lines
// (survey-enclosures.ts) and OSM's `barrier=wall`, `fence` and `hedge` where no survey draws them,
// clear of the streets beside them, open at the ways through them and at the gates OSM maps.
import { segT, staticGrid } from "../sim/collide.ts"
import type { Barrier } from "../sim/map/index.ts"
import { type EnclosureKind, isEnclosure } from "../sim/map/kinds.ts"
import { besideStreets } from "./beside-streets.ts"
import { isGate, taggedHeight } from "./city-walls.ts"
import { collect } from "./collect.ts"
import type { SurveyEnclosure } from "./ctr.ts"
import { type BuildingF, lineVertices, type RoadF, toPlay } from "./features.ts"
import { flatLine, grownBox, inRings, nearBoxes, type P, ringBox, toLocal } from "./geometry.ts"
import { ARCH } from "./house-walls.ts"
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
/** How far an enclosure keeps off the middle of the track trains run on, m: past the widest train's side, 1.44 m. */
const TRACK = 2
/** The heights OSM tags that an enclosure takes, m: under them it is a kerb, stepped over and driven over, and over them a slip (33 m at Bocca di Magra). */
const TAGGED = { least: 0.4, most: 5 } as const
/** A piece left shorter than this encloses nothing, m. */
const SHORTEST = 0.5

/** OSM's garden walls, fences and hedges in play, with its height where tagged. */
export const extractEnclosures = (osm: Osm, clip = toPlay): Array<Enclosure> =>
  [...osm.ways.values()].flatMap((w) => {
    const kind = w.tags.barrier
    if (kind === undefined || !isEnclosure(kind)) return []
    const height = taggedHeight(w.tags)
    if (height !== undefined && height < TAGGED.least) return []
    return clip(lineVertices(osm, w.nds)).map((pts) => ({
      kind,
      ...(height === undefined || height > TAGGED.most ? {} : { height }),
      pts: flatLine(pts),
    }))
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

/**
 * `lines` open ARCH m either side of every gate OSM maps on one of its enclosures, where the gate
 * stands on the nearest of them within SAME m: a survey draws the line and not its gate, OSM's own
 * line gone for it.
 */
const openAtMappedGates = (osm: Osm, lines: ReadonlyArray<Barrier>): Array<Barrier> => {
  const ids = new Set(
      [...osm.ways.values()].flatMap((w) => (isEnclosure(w.tags.barrier ?? "") ? w.nds : [])),
    ),
    gates = [...ids].flatMap((id) => {
      const node = osm.nodes.get(id)
      if (node === undefined || !isGate(node.tags)) return []
      const [x, y] = toLocal(node.lat, node.lon)
      return [{ x, y, d2: Infinity, at: [x, y] as P }]
    }),
    boxes = nearBoxes(gates.map(({ x, y }) => grownBox([x, y, x, y], SAME)))
  for (const { pts } of lines)
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!]
      if (!boxes(Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) continue
      for (const gate of gates) {
        const t = segT(gate.x, gate.y, ax, ay, bx, by),
          at: P = [ax + (bx - ax) * t, ay + (by - ay) * t],
          d2 = (at[0] - gate.x) ** 2 + (at[1] - gate.y) ** 2
        if (d2 < Math.min(gate.d2, SAME * SAME)) Object.assign(gate, { d2, at })
      }
    }
  const open = segIndex<null>()
  for (const { at, d2 } of gates) if (d2 < Infinity) open.add(...at, ...at, ARCH, null)
  return opened(lines, (x, y) => open.covers(x, y))
}

/** What the enclosures stand among: the roads, the buildings, and the track trains run on at grade and the rail bridges, flat (x, y) lines. */
interface Among {
  readonly roads: ReadonlyArray<RoadF>
  readonly buildings: ReadonlyArray<Pick<BuildingF, "outer">>
  readonly track: ReadonlyArray<ReadonlyArray<number>>
}

/** The enclosures as they stand among the roads, the buildings and the track (a rail bridge's deck, which one at every level under it would stop bodies on, opens it too): the `survey`'s, then OSM's it lacks. */
export const enclosures = (
  osm: Osm,
  survey: ReadonlyArray<SurveyEnclosure>,
  { roads, buildings, track }: Among,
  clip = toPlay,
): Array<Barrier> => {
  const rails = segIndex<null>()
  for (const pts of track) rails.addLine(pts, TRACK, null)
  const all = openAtMappedGates(osm, [
    ...survey,
    ...unsurveyed(extractEnclosures(osm, clip), survey),
  ])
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
  return opened(openBarriers(clear, roads), (x, y) => rails.covers(x, y)).filter(
    ({ pts }) => lengthOf(pts) >= SHORTEST,
  )
}
