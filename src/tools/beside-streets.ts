// Walls OSM or a survey draws nearer a street than the map leaves them room, stood clear of it: a
// city wall at its carriageway's edge, a garden's past the strip where people walk and cars park.
import type { Barrier } from "../sim/map/index.ts"
import { isDrivable } from "../sim/map/kinds.ts"
import type { RoadF } from "./features.ts"
import { type P, r1 } from "./geometry.ts"
import { simplifyLoop } from "./loops.ts"
import { segIndex } from "./spatial-index.ts"

/** How far apart a wall beside a street is read, m. */
const READ = 0.5
/** How far a wall moved off a street may stray from where it was moved, m (`simplifyLoop`'s tolerance). */
const MOVED_TOL = 0.1
/** How often a point is moved off the street it stands deepest in: at a bend or a junction one street's edge may lie in the next's. */
const MOVES = 4
/** Two points of a wall read next to each other and moved farther apart than this have no wall between them, m. */
const LEAP = 2.5

/**
 * `walls`, each stretch that stands in the carriageway of a drivable road at grade, or within
 * `strip` m of it, moved out to that far from its edge, on the side it stands; open where it crosses
 * the road, where the streets leave it no room, and where the ground it is moved to is `taken`. A
 * wall no street reaches keeps its vertices. OSM draws Caprigliola's walls 1.3 to 2 m off the
 * centrelines of the streets inside them, w/2 2.8 to 3.7 m: left there, two cars could not pass
 * (`fitLanes`), and Via Portello and Via Sotto 'l Po, 0.6 km, held no traffic.
 */
export const besideStreets = (
  walls: ReadonlyArray<Barrier>,
  roads: ReadonlyArray<RoadF>,
  strip: (road: RoadF) => number = () => 0,
  taken: (x: number, y: number) => boolean = () => false,
): Array<Barrier> => {
  const streets = segIndex<null>()
  for (const r of roads)
    if (isDrivable(r.cls) && r.tunnel !== true && r.bridge !== true)
      streets.addLine(r.pts, r.w / 2 + strip(r), null)
  /** How deep (x, y) stands in the street (its strip too) it stands deepest in, m, and the point at that one's edge on its side (itself on the very centreline); undefined when it stands in none. */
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
      // Round a street's corner two points moved out stand metres apart, and the line between them cuts it.
      else if ((across?.depth ?? 0) > MOVED_TOL && inStreet(...across!.edge) === undefined)
        runs.at(-1)!.push(across!.edge)
      // Two points moved to different streets' edges: no wall ran between those.
      else if (last !== undefined && Math.hypot(at[0] - last[0], at[1] - last[1]) > LEAP)
        runs.push([])
      if ((street?.depth ?? 0) < MOVED_TOL && (at === read || !taken(...at))) runs.at(-1)!.push(at)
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
