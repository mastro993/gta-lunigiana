// OSM's city walls (`barrier=city_wall`: a town's walls, a fortress's ring) as barriers with a
// height: open at the gates OSM maps on them and at the ways through them (`openBarriers` in
// walls.ts), clear of the streets beside them, and joined where two meet end to end.
import type { Barrier } from "../sim/map/index.ts"
import { isDrivable } from "../sim/map/kinds.ts"
import { lineVertices, type RoadF, toPlay } from "./features.ts"
import { flatLine, type P, r1, toLocal } from "./geometry.ts"
import { ARCH } from "./house-walls.ts"
import { simplifyLoop } from "./loops.ts"
import type { Osm, Tags } from "./osm.ts"
import { segIndex } from "./spatial-index.ts"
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

/** How far apart a wall beside a street is read, m. */
const READ = 0.5
/** How far a wall moved off a street may stray from where it was moved, m (`simplifyLoop`'s tolerance). */
const MOVED_TOL = 0.1
/** How often a point is moved off the street it stands deepest in: at a bend or a junction one street's edge may lie in the next's. */
const MOVES = 4

/**
 * `walls`, each stretch that stands in the carriageway of a drivable road at grade moved out to its
 * edge, w/2 from its centreline, on the side it stands; open where it crosses the road, and where the
 * streets leave it no room. A wall no street reaches keeps its vertices. OSM draws Caprigliola's walls 1.3 to 2 m off the
 * centrelines of the streets inside them, w/2 2.8 to 3.7 m: left there, two cars could not pass
 * (`fitLanes`), and Via Portello and Via Sotto 'l Po, 0.6 km, held no traffic.
 */
export const besideStreets = (
  walls: ReadonlyArray<Barrier>,
  roads: ReadonlyArray<RoadF>,
): Array<Barrier> => {
  const streets = segIndex<null>()
  for (const r of roads)
    if (isDrivable(r.cls) && r.tunnel !== true && r.bridge !== true)
      streets.addLine(r.pts, r.w / 2, null)
  /** How deep (x, y) stands in the street it stands deepest in, m, and the point at that street's edge on its side (itself on the very centreline); undefined when it stands in none. */
  const inStreet = (
    x: number,
    y: number,
  ): { readonly depth: number; readonly edge: P } | undefined => {
    let found: { readonly depth: number; readonly edge: P } | undefined
    streets.within(x, y, ({ ax, ay, bx, by, r }, d2, t) => {
      const d = Math.sqrt(d2)
      if (r - d <= (found?.depth ?? 1e-6)) return
      const cx = ax + (bx - ax) * t,
        cy = ay + (by - ay) * t
      found = {
        depth: r - d,
        edge: d === 0 ? [x, y] : [cx + ((x - cx) * r) / d, cy + ((y - cy) * r) / d],
      }
    })
    return found
  }
  return walls.flatMap((wall) => {
    const { pts } = wall,
      reads: Array<P> = [[pts[0]!, pts[1]!]]
    for (let k = 0; k + 3 < pts.length; k += 2) {
      const [ax, ay, bx, by] = [pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!],
        n = Math.max(1, Math.ceil(Math.hypot(bx - ax, by - ay) / READ))
      for (let j = 1; j <= n; j++) reads.push([ax + ((bx - ax) * j) / n, ay + ((by - ay) * j) / n])
    }
    if (reads.every(([x, y]) => inStreet(x, y) === undefined)) return [wall]
    const runs: Array<Array<P>> = [[]]
    for (const read of reads) {
      let at = read,
        street = inStreet(...at)
      for (let move = 0; move < MOVES && street !== undefined; move++) {
        at = street.edge
        street = inStreet(...at)
      }
      const last = runs.at(-1)!.at(-1)
      // Across the street from the point before it: the wall crosses there.
      const across =
        last === undefined ? undefined : inStreet((last[0] + at[0]) / 2, (last[1] + at[1]) / 2)
      if ((across?.depth ?? 0) > READ) runs.push([])
      if ((street?.depth ?? 0) < MOVED_TOL) runs.at(-1)!.push(at)
      else runs.push([])
    }
    return runs.flatMap((run) => {
      const line = simplifyLoop(run, MOVED_TOL)
        .map(([x, y]): P => [r1(x), r1(y)])
        .filter(([x, y], k, all) => k === 0 || x !== all[k - 1]![0] || y !== all[k - 1]![1])
      return line.length < 2 ? [] : [{ ...wall, pts: line.flat() }]
    })
  })
}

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
