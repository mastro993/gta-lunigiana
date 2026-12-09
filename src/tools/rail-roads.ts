// A road OSM draws along the track keeps its lanes clear of it. The clearance rule (rail-clear.ts)
// stops the build when a traffic lane comes within RAIL_CLEAR of at-grade running track, and OSM's
// road and track are each good to a few metres: the Luni road 311357972 runs 640 m beside the
// Genova–Pisa 2.3–8 m from it, its lane 0.84 m from the rails at the nearest, and Via Cerchio ends
// on it at that point. Where that is so, the road's own vertices move away from the track, the
// least that clears its lane, as a level crossing's node slides along its road (conflate.ts).
import { isTraffic, laneOffset } from "../sim/map/kinds.ts"
import { crossings, type V } from "./geometry.ts"
import { RAIL_CLEAR } from "./rail-clear.ts"
import { segIndex } from "./spatial-index.ts"

/** A pushed road's lane clears the rule's limit by this much, m: the 0.1 m lattice the shipped lines are rounded to moves a lane by up to 0.07 m. */
const SPARE = 0.2
/** Samples along a road between its vertices, m. */
const STEP = 1
/** A road runs along the track when this much of it (m) has a lane too near it: a driveway's tip does not. */
const ALONG = 30
/** Samples along a road between the lanes tested, m. */
const TEST = 0.5

/** A road the rule reads: its class and width (its lane offset), and its line. */
export interface Beside {
  readonly cls: string
  readonly w: number
  readonly oneway?: boolean
  readonly bridge?: true
  readonly tunnel?: true
  readonly private?: boolean
  readonly pts: ReadonlyArray<V>
}

interface Pt {
  readonly x: number
  readonly y: number
}

/** Whether vertex `id` is an end of the road's line. */
const isEnd = (road: Beside, id: string): boolean =>
  road.pts[0]!.id === id || road.pts.at(-1)!.id === id

/**
 * Each road's line, where a traffic lane of it (`laneOffset` either side of its line) comes within
 * RAIL_CLEAR of at-grade running `track` (`tracks`' lines, none a bridge or a tunnel): its vertices
 * within RAIL_CLEAR + that offset of the track pushed straight away from the nearest point of it,
 * to that distance plus SPARE, and a vertex added where a stretch between two vertices comes
 * nearer. Any other road stays as it is, so a build that passes the rule is not touched. A junction
 * (an id several roads share) moves once for all of them, to the widest lane's distance. A road that
 * is a bridge, a tunnel, private, not for traffic or crosses a track (a level crossing, an
 * underpass: the crossing's own rules) never moves, and nor does a junction it meets, the ids
 * `held` (a rail's: a level crossing's node, or a stream's: a ford) and a lone road's dead end (a driveway's tip:
 * `buildGraph`'s `onRail` drops it). `moved` gets each vertex with an id that moved. The lines come
 * back in the roads' order.
 */
export const clearRoadsOfTrack = (
  roads: ReadonlyArray<Beside>,
  tracks: ReadonlyArray<ReadonlyArray<V>>,
  held: (id: string) => boolean,
  moved: Map<string, V> = new Map(),
): Array<Array<V>> => {
  // The track is looked for as far (m) from a road as a pushed lane clears it: past RAIL_CLEAR, the widest lane offset and SPARE.
  const reach = RAIL_CLEAR + Math.max(0, ...roads.map(laneOffset)) + SPARE
  const near = segIndex<number>()
  for (const t of tracks) near.addLine(t, reach, 0)
  /** `p` pushed out to `clear` m from the nearest point of the track, or undefined where it is clear. */
  const pushed = (p: Pt, clear: number): Pt | undefined => {
    let best = clear * clear,
      foot: Pt | undefined
    near.within(p.x, p.y, (s, d2, t) => {
      if (d2 < best)
        [best, foot] = [d2, { x: s.ax + (s.bx - s.ax) * t, y: s.ay + (s.by - s.ay) * t }]
    })
    const d = Math.sqrt(best)
    return foot === undefined || d < 1e-6
      ? undefined
      : { x: foot.x + ((p.x - foot.x) / d) * clear, y: foot.y + ((p.y - foot.y) / d) * clear }
  }
  const clearOf = (road: Beside) => RAIL_CLEAR + laneOffset(road) + SPARE
  /** Whether ALONG m or more of the road have a lane, either side of its line, within RAIL_CLEAR of the track. */
  const offends = (road: Beside): boolean => {
    const off = laneOffset(road)
    let m = 0
    for (let i = 1; i < road.pts.length; i++) {
      const a = road.pts[i - 1]!,
        b = road.pts[i]!
      const len = Math.hypot(b.x - a.x, b.y - a.y)
      if (len === 0) continue
      const n = Math.ceil(len / TEST),
        nx = ((b.y - a.y) / len) * off,
        ny = (-(b.x - a.x) / len) * off
      for (let s = 0; s < n; s++) {
        let hit = false
        for (const side of [1, -1])
          near.within(
            a.x + ((b.x - a.x) * (s + 0.5)) / n + nx * side,
            a.y + ((b.y - a.y) * (s + 0.5)) / n + ny * side,
            (_, d2) => {
              if (d2 < RAIL_CLEAR * RAIL_CLEAR) hit = true
            },
          )
        if (hit && (m += len / n) >= ALONG) return true
      }
    }
    return false
  }
  // The roads that may move: for traffic, not a bridge, a tunnel or a road crossing a track.
  const free = roads.map(
    (road) =>
      road.bridge !== true &&
      road.tunnel !== true &&
      road.private !== true &&
      isTraffic(road.cls) &&
      road.pts.length >= 2 &&
      !tracks.some((t) => crossings(road.pts, t).length > 0),
  )
  const mover = roads.map((road, k) => free[k]! && offends(road))
  // Each id's roads, and where each id that may move goes.
  const owners = new Map<string, Array<number>>()
  roads.forEach((road, k) => {
    for (const id of new Set(road.pts.flatMap((p) => (p.id === undefined ? [] : [p.id]))))
      owners.set(id, [...(owners.get(id) ?? []), k])
  })
  const to = new Map<string, V>()
  for (const [id, list] of owners) {
    const first = roads[list[0]!]!
    if (
      held(id) ||
      !list.some((k) => mover[k]) ||
      list.some((k) => !free[k]) ||
      (list.length === 1 && isEnd(first, id))
    )
      continue
    const at = pushed(
      first.pts.find((p) => p.id === id)!,
      Math.max(...list.map((k) => clearOf(roads[k]!))),
    )
    if (at !== undefined) to.set(id, { ...at, id })
  }
  // A road that meets a junction that moved moves with it.
  for (const id of to.keys()) for (const k of owners.get(id)!) mover[k] = true
  return roads.map((road, k) => {
    if (!mover[k]) return [...road.pts]
    const clear = clearOf(road)
    const line = road.pts.map((p, i): V => {
      if (p.id !== undefined) return to.get(p.id) ?? p
      return (i > 0 && i + 1 < road.pts.length ? pushed(p, clear) : undefined) ?? p
    })
    const out: Array<V> = [line[0]!]
    for (let i = 1; i < line.length; i++) {
      const a = line[i - 1]!,
        b = line[i]!
      const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / STEP)
      for (let s = 1; s < n; s++) {
        const at = pushed({ x: a.x + ((b.x - a.x) * s) / n, y: a.y + ((b.y - a.y) * s) / n }, clear)
        if (at !== undefined) out.push(at)
      }
      out.push(b)
    }
    for (const p of out) if (p.id !== undefined && to.has(p.id)) moved.set(p.id, p)
    return out
  })
}
