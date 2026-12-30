// OSM's city walls (`barrier=city_wall`: a town's walls, a fortress's ring) as barriers with a
// height: open at the gates OSM maps on them and at the ways through them (`openBarriers` in
// walls.ts), clear of the streets beside them, and joined where two meet end to end.
import type { Barrier } from "../sim/map/index.ts"
import { besideStreets } from "./beside-streets.ts"
import { lineVertices, type RoadF, toPlay } from "./features.ts"
import { flatLine, type P, toLocal } from "./geometry.ts"
import { ARCH } from "./house-walls.ts"
import type { Osm, Tags } from "./osm.ts"
import { opened } from "./wall-pieces.ts"
import { openBarriers } from "./walls.ts"

/**
 * A city wall's height where OSM gives none, m: the median of the `height` tags on the walls in play
 * (1 to 6 m on 14 of them, 2026-12-30).
 */
const CITY_WALL_HEIGHT = 4

/** Whether a node on a wall is a way through it: a gate, a sally port or an entrance. */
const isGate = ({ barrier, entrance, historic }: Tags): boolean =>
  barrier === "gate" ||
  barrier === "sally_port" ||
  barrier === "entrance" ||
  (entrance !== undefined && entrance !== "no") ||
  historic === "city_gate"

/**
 * Whether a way is a city wall that stands. An archaeological site's is not: OSM draws the line of
 * Roman Luni's walls (77287923, 2.1 km), "i cui resti non sono più visibili" (the Musei nazionali
 * Liguria's page on the site).
 */
const isCityWall = ({ barrier, historic }: Tags): boolean =>
  barrier === "city_wall" && historic !== "archaeological_site"

/** OSM's `height`, m, where it is a number over 0. */
export const taggedHeight = ({ height }: Tags): number | undefined => {
  const tagged = Number.parseFloat(height ?? "")
  return tagged > 0 ? tagged : undefined
}

/** `walls`, the line of the way of nodes `nds`, open ARCH m either side of every gate on it. */
export const openAtGates = (
  osm: Osm,
  nds: ReadonlyArray<string>,
  walls: ReadonlyArray<Barrier>,
): Array<Barrier> => {
  const gates = nds.flatMap((id): Array<P> => {
    const node = osm.nodes.get(id)
    return node !== undefined && isGate(node.tags) ? [toLocal(node.lat, node.lon)] : []
  })
  return gates.length === 0
    ? [...walls]
    : opened(walls, (x, y) => gates.some(([gx, gy]) => Math.hypot(gx - x, gy - y) < ARCH))
}

/** The city walls in play, each open ARCH m either side of every gate on its line. */
export const extractCityWalls = (osm: Osm, clip = toPlay): Array<Barrier> =>
  [...osm.ways.values()]
    .filter((w) => isCityWall(w.tags))
    .flatMap((w) =>
      openAtGates(
        osm,
        w.nds,
        clip(lineVertices(osm, w.nds)).map((pts): Barrier => ({
          kind: "city_wall",
          height: taggedHeight(w.tags) ?? CITY_WALL_HEIGHT,
          pts: flatLine(pts),
        })),
      ),
    )

/** `pts` run the other way. */
const reversed = (pts: ReadonlyArray<number>): Array<number> =>
  pts.flatMap((_, k) => (k % 2 === 0 ? [pts[pts.length - 2 - k]!, pts[pts.length - 1 - k]!] : []))

/**
 * `walls`, those of one height that meet end to end made one, so the renderer mitres the corner
 * between them: OSM draws Sarzanello's ring from a corner of it, and Caprigliola's.
 */
export const joined = (walls: ReadonlyArray<Barrier>): Array<Barrier> => {
  const out = [...walls]
  const meet = (a: Barrier, b: Barrier): Array<number> | undefined => {
    if (a.height !== b.height) return undefined
    for (const p of [a.pts, reversed(a.pts)])
      for (const q of [b.pts, reversed(b.pts)])
        if (p.at(-2) === q[0] && p.at(-1) === q[1]) return [...p, ...q.slice(2)]
    return undefined
  }
  for (let i = 0; i < out.length; i++)
    for (let j = i + 1; j < out.length; j++) {
      const pts = meet(out[i]!, out[j]!)
      if (pts === undefined) continue
      out[i] = { ...out[i]!, pts }
      out.splice(j, 1)
      // The longer wall may meet one it passed over.
      j = i
    }
  return out
}

/** The city walls as they stand among `roads`: open at their gates, clear of the streets beside them and open at the ways through them. */
export const cityWalls = (osm: Osm, roads: ReadonlyArray<RoadF>): Array<Barrier> =>
  // Moved first: a street beside a wall whose middle reaches it (29.9 m of Fosdinovo's by Via Giuseppe Mazzini) would open it.
  joined(openBarriers(besideStreets(extractCityWalls(osm), roads), roads))
