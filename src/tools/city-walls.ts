// OSM's city walls (`barrier=city_wall`: a town's walls, a fortress's ring) as barriers with a
// height, open at the gates OSM maps on them; the ways through them open them in `openBarriers`
// (walls.ts).
import type { Barrier } from "../sim/map/index.ts"
import { lineVertices, toPlay } from "./features.ts"
import { flatLine, toLocal, type P } from "./geometry.ts"
import { ARCH } from "./house-walls.ts"
import type { Osm, Tags } from "./osm.ts"
import { opened } from "./wall-pieces.ts"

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

const heightOf = ({ height }: Tags): number => {
  const tagged = Number.parseFloat(height ?? "")
  return tagged > 0 ? tagged : CITY_WALL_HEIGHT
}

/** The city walls in play, each open ARCH m either side of every gate on its line. */
export const extractCityWalls = (osm: Osm, clip = toPlay): Array<Barrier> =>
  [...osm.ways.values()]
    .filter((w) => isCityWall(w.tags))
    .flatMap((w) => {
      const gates = w.nds.flatMap((id): Array<P> => {
        const node = osm.nodes.get(id)
        return node !== undefined && isGate(node.tags) ? [toLocal(node.lat, node.lon)] : []
      })
      const walls = clip(lineVertices(osm, w.nds)).map((pts): Barrier => ({
        kind: "city_wall",
        height: heightOf(w.tags),
        pts: flatLine(pts),
      }))
      return opened(walls, (x, y) => gates.some(([gx, gy]) => Math.hypot(gx - x, gy - y) < ARCH))
    })
