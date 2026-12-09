// The rule before the clearance rule (rail-clear.ts): a road at grade whose traffic lane would come
// within RAIL_CLEAR of at-grade running track is moved off it, square to the track, by its shortfall.
// OSM draws a road a few metres beside a line where it runs behind a wall at the real distance (the
// SS62 by Pontremoli's station, 2.75 m from the Parma–La Spezia line over 100 m). It runs on the
// features, before the roads are profiled and cored into the terrain, so the ground follows the moved
// line; the clearance rule only narrows a verge, or throws for a lane it still finds too near.
import { isTraffic, laneOffset, vergeOf } from "../sim/map/kinds.ts"
import { boxesMeet, crossings, lineBox, pointInRing, segDist2, type V } from "./geometry.ts"
import { BOX_REACH, LEVELS, RAIL_CLEAR } from "./rail-clear.ts"
import { segIndex } from "./spatial-index.ts"

/** A lane is moved to clear RAIL_CLEAR by this much more, m: the shipped coordinates are rounded to 0.1 m, so is the track's, and a profiled road adds samples. */
const MARGIN = 0.2
/** A bridge or tunnel's lane this near (m) to its end is taken at grade: the deck has not climbed LEVELS (2 m) in 2 m at any grade a road has. Bridge 285979342's first metre by Pontremoli's station, 2.50 m from the line, is such a lane (clearance rule, edge 126698). */
const RAMP = 2
/** Samples along each road segment, m. */
const STEP = 0.5
/** A move can leave a lane near the track's other side or a bend of it: the rule repeats this many times at most, and the clearance rule throws for a lane still too near. */
const ROUNDS = 8

/** A road the rule reads and moves. */
interface MovableRoad {
  readonly id: number
  readonly cls: string
  readonly w: number
  readonly oneway?: true
  readonly bridge?: true
  readonly tunnel?: true
  readonly private?: boolean
  readonly pts: ReadonlyArray<V>
}

/** A line of the rail: its vertices. */
interface Line {
  readonly pts: ReadonlyArray<V>
}

/** One road the rule moved: its OSM id, how far its farthest vertex went (m) and where that vertex stood. */
export interface RoadMoved {
  readonly road: number
  readonly moved: number
  readonly at: readonly [number, number]
}

/** The shift a vertex is due: the farthest any sample of its segments asks. */
type Shift = readonly [dx: number, dy: number]

/** Least distance from (x, y) to a polyline. */
const distTo = (pts: ReadonlyArray<V>, x: number, y: number): number => {
  let d2 = Number.MAX_VALUE
  for (let k = 0; k + 1 < pts.length; k++)
    d2 = Math.min(d2, segDist2(x, y, pts[k]!.x, pts[k]!.y, pts[k + 1]!.x, pts[k + 1]!.y).d2)
  return Math.sqrt(d2)
}

/** The points where a road's line meets any of `rail` (a shared vertex included). */
const meetsRail = (
  pts: ReadonlyArray<V>,
  rail: ReadonlyArray<Line>,
  boxes: ReadonlyArray<readonly [number, number, number, number]>,
): Array<readonly [number, number]> => {
  const box = lineBox(pts)
  return rail.flatMap((t, j) =>
    boxesMeet(box, boxes[j]!) ? crossings(pts, t.pts).map((c) => [c.x, c.y] as const) : [],
  )
}

/**
 * Moves the vertices of `roads` (the moved roads replaced in the array) until no traffic lane of a
 * road at grade runs within RAIL_CLEAR of at-grade running `track`; `apart` is the rail on a bridge
 * or in a tunnel, and `ground` the terrain's height, which stands in for the levels the profiles
 * settle later. A lane too near moves its segment's two vertices away from the track by the
 * segment's greatest shortfall (and MARGIN), along the line from the nearest track point to the
 * road's middle; vertices two roads share move together, whatever the other's class (a path, track
 * or private road holding a moved vertex follows it). What the clearance rule and the graph leave
 * alone stays: roads that are no traffic's (paths, tracks, private roads: never moved on their
 * own), a lane on a platform (`platforms`: rings, outer first), a lane over LEVELS above or under
 * the track's ground, a dead end's tip on the track (the graph drops it), a level crossing's box, and a road
 * meeting the rail within BOX_REACH of the meeting (its vertices there stay put). A bridge or
 * tunnel is checked within RAMP of its ends alone, and only its end vertex moves. Returns the
 * roads it moved.
 */
export const moveOffTrack = (
  roads: Array<MovableRoad>,
  track: ReadonlyArray<Line>,
  apart: ReadonlyArray<Line>,
  platforms: ReadonlyArray<ReadonlyArray<ReadonlyArray<number>>>,
  ground: (x: number, y: number) => number,
): Array<RoadMoved> => {
  const target = RAIL_CLEAR + MARGIN
  const near = segIndex<undefined>()
  for (const t of track) near.addLine(t.pts, RAIL_CLEAR, undefined)
  /** Whether (x, y) lies within RAIL_CLEAR of the track. */
  const onTrack = (x: number, y: number) => {
    let hit = false
    near.within(x, y, () => (hit = true))
    return hit
  }
  const rail = [...track, ...apart],
    railBoxes = rail.map((t) => lineBox(t.pts))
  const onPlatform = (x: number, y: number) =>
    platforms.some(
      ([outer, ...holes]) => pointInRing(x, y, outer!) && !holes.some((h) => pointInRing(x, y, h)),
    )
  // The level crossings' boxes, as `crossingBoxes` finds them from the vertices a road shares with
  // the track (a road ending alone on the track crosses nothing).
  const trackIds = new Set(
    track.flatMap((t) => t.pts.flatMap((v) => (v.id === undefined ? [] : [v.id]))),
  )
  const roadsAt = new Map<string, number>()
  for (const r of roads)
    for (const v of r.pts) if (v.id !== undefined) roadsAt.set(v.id, (roadsAt.get(v.id) ?? 0) + 1)
  /** Whether a road ends at vertex k and no other road has the vertex: a dead end. */
  const deadEnd = (r: MovableRoad, k: number) =>
    (k === 0 || k === r.pts.length - 1) &&
    (r.pts[k]!.id === undefined || roadsAt.get(r.pts[k]!.id) === 1)
  const boxes = roads.flatMap((r, road) => {
    if (r.bridge === true || r.tunnel === true) return []
    const at = r.pts.flatMap((v, k) =>
      v.id !== undefined && trackIds.has(v.id) && !deadEnd(r, k) ? [[v.x, v.y] as const] : [],
    )
    return at.length === 0 ? [] : [{ road, at }]
  })
  /** Whether (x, y) of road `i` lies in a level-crossing box: within BOX_REACH of its nodes, on its road or within its verges. */
  const inBox = (x: number, y: number, i: number) =>
    boxes.some(
      (b) =>
        b.at.some(([bx, by]) => Math.hypot(bx - x, by - y) <= BOX_REACH) &&
        (b.road === i ||
          distTo(roads[b.road]!.pts, x, y) <= vergeOf(roads[b.road]!.cls, roads[b.road]!.w) + 0.35),
    )
  const original = roads.map((r) => r.pts)
  const candidates = roads.flatMap((r, i) => (isTraffic(r.cls) && r.private !== true ? [i] : []))
  /** A vertex's key in the shifts: its id, else the vertex itself. */
  const keyOf = (v: V): string | V => v.id ?? v
  for (let round = 0; round < ROUNDS; round++) {
    const shifts = new Map<string | V, Shift>(),
      pinned = new Set<string | V>()
    for (const i of candidates) {
      const road = roads[i]!,
        pts = road.pts,
        off = laneOffset(road),
        lift = road.bridge === true || road.tunnel === true
      // The arc length at each vertex: a bridge or tunnel is checked only near its ends.
      const arc = pts.reduce<Array<number>>(
        (acc, v, k) => [
          ...acc,
          k === 0 ? 0 : acc[k - 1]! + Math.hypot(v.x - pts[k - 1]!.x, v.y - pts[k - 1]!.y),
        ],
        [],
      )
      const total = arc.at(-1)!
      // A dead end's tip on the track is dropped from the graph, vertex by vertex from the end.
      let from = 0,
        to = pts.length - 1
      while (from < to && deadEnd(road, 0) && onTrack(pts[from]!.x, pts[from]!.y)) from++
      while (to > from && deadEnd(road, pts.length - 1) && onTrack(pts[to]!.x, pts[to]!.y)) to--
      /** Where this road meets the rail, found when a sample first asks. */
      let meets: Array<readonly [number, number]> | undefined
      const atCrossing = (x: number, y: number): boolean => {
        meets ??= meetsRail(pts, rail, railBoxes)
        return meets.some(([mx, my]) => Math.hypot(mx - x, my - y) <= BOX_REACH)
      }
      for (let k = from; k < to; k++) {
        const a = pts[k]!,
          b = pts[k + 1]!,
          len = Math.hypot(b.x - a.x, b.y - a.y)
        if (len === 0) continue
        const nx = (b.y - a.y) / len,
          ny = -(b.x - a.x) / len,
          n = Math.ceil(len / STEP)
        let worst = 0,
          shift: Shift = [0, 0],
          moves: Array<V> = []
        for (let q = 0; q <= n; q++) {
          const cx = a.x + ((b.x - a.x) * q) / n,
            cy = a.y + ((b.y - a.y) * q) / n
          const along = arc[k]! + (len * q) / n
          // A lift's ends are at grade: its lane there is beside the track as any road's is. Past
          // RAMP its deck stands over or under the track, or is climbing to.
          const atStart = lift && along <= RAMP,
            atEnd = lift && total - along <= RAMP
          if (lift && !atStart && !atEnd) continue
          for (const side of [1, -1]) {
            const x = cx + nx * off * side,
              y = cy + ny * off * side
            let d = RAIL_CLEAR,
              tx = 0,
              ty = 0
            near.within(x, y, (s, d2, t) => {
              if (Math.sqrt(d2) < d) {
                d = Math.sqrt(d2)
                tx = s.ax + (s.bx - s.ax) * t
                ty = s.ay + (s.by - s.ay) * t
              }
            })
            if (d >= RAIL_CLEAR || onPlatform(x, y)) continue
            // The terrain stands in for the levels, which the profiles settle later: a road and a track
            // LEVELS apart in height are on two levels (a bridge over a cutting).
            if (Math.abs(ground(cx, cy) - ground(tx, ty)) >= LEVELS) continue
            if (!lift && (atCrossing(x, y) || inBox(x, y, i))) continue
            // Away from the track's nearest point, from the road's middle.
            const away = Math.hypot(cx - tx, cy - ty)
            const ux = away < 1e-9 ? nx * side : (cx - tx) / away,
              uy = away < 1e-9 ? ny * side : (cy - ty) / away
            const gap = target - d
            if (gap > worst) {
              ;[worst, shift] = [gap, [ux * gap, uy * gap]]
              // A lift's end moves alone: the far end stays over or under the track.
              moves = lift ? [atStart ? pts[0]! : pts.at(-1)!] : [a, b]
            }
          }
        }
        if (worst === 0) continue
        for (const v of moves) {
          const key = keyOf(v),
            had = shifts.get(key)
          if (had === undefined || Math.hypot(...had) < worst) shifts.set(key, shift)
        }
      }
      // A vertex within BOX_REACH of a crossing stays where it is (the crossing node among them).
      for (const v of lift ? [] : pts)
        if (meets?.some(([mx, my]) => Math.hypot(mx - v.x, my - v.y) <= BOX_REACH) === true)
          pinned.add(keyOf(v))
    }
    for (const key of pinned) shifts.delete(key)
    if (shifts.size === 0) break
    const next = new Map<string | V, V>()
    const placed = (v: V): V => {
      const key = keyOf(v),
        shift = shifts.get(key)
      if (shift === undefined) return v
      let moved = next.get(key)
      if (moved === undefined) {
        moved = {
          x: v.x + shift[0],
          y: v.y + shift[1],
          ...(v.id === undefined ? {} : { id: v.id }),
        }
        next.set(key, moved)
      }
      return moved
    }
    // Every road holding a shifted vertex follows it, whatever its class: the graph and the profile
    // chains join roads by the vertex's id, and a road left at the old spot would split the node.
    for (const [i, r] of roads.entries())
      if (r.pts.some((v) => shifts.has(keyOf(v)))) roads[i] = { ...r, pts: r.pts.map(placed) }
  }
  return roads.flatMap((r, i) => {
    if (r.pts === original[i]) return []
    const dist = r.pts.map((v, k) => Math.hypot(v.x - original[i]![k]!.x, v.y - original[i]![k]!.y))
    const moved = Math.max(...dist),
      from = original[i]![dist.indexOf(moved)]!
    return [{ road: r.id, moved, at: [from.x, from.y] as const }]
  })
}
