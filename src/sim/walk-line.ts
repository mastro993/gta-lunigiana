/**
 * The line people walk along each way: how far off its middle, m, on either side. A road's is its verge, a path's near its middle,
 * and on a bridge it runs inside the railings. On the ways that lead on to a bridge it eases in before the railings begin and out
 * again past their end, so nobody walks through them. Static, worked out from `graph` on first use.
 *
 * @module walk-line
 */
import type { Vec2 } from "@typeonce/ritmo-math"

import { distanceToEdge, everyEdge, isWalkEdge } from "./edges.ts"
import { type Lane, laneOf, lanePoint, roadOf, type Step, stepKey } from "./lanes.ts"
import {
  graph,
  isDrivable,
  type RoadInfo,
  roadClassOf,
  type Segment,
  vergeOf,
} from "./map/index.ts"

/**
 * How far inside a bridge's carriageway edge people walk, m. The railing's inner face is drawn 0.075 m past that edge
 * (src/render/railings.ts), so a grown-up's shoulder (0.27 m) just clears it, and the cars have the rest.
 */
const RAILING = 0.2
/** Near a bridge the line moves this far sideways for each metre along the way: about 3 m of walk from a verge to inside the railing. */
const EASE = 0.35
/** The line is inside this far before the railing begins, m: a walker aiming ahead along it lags a little behind it. */
const EVEN = 1
/** How many short ways before a bridge are looked through for it. */
const HOPS = 4
/** A way on that turns no more than this (cosine) leads straight on. */
const STRAIGHT = 0.5

/** How far off the middle of `road` someone walks just inside its edge, m. */
export const roadSide = (road: RoadInfo): number => road.w / 2 - RAILING

/**
 * How far off the middle of `road` people walk, m: its verge, or nearer the middle of paths, steps and tracks, or where the road's
 * own `verge` says (off the railway); on a bridge no farther out than inside its railings.
 */
export const walkSide = (road: RoadInfo): number => {
  const verge = road.verge ?? vergeOf(roadClassOf(road), road.w)
  return road.bridge === true ? Math.min(verge, roadSide(road)) : verge
}

/** The edge, of those `allowed` holds, that leads straightest on past the end of `step`, if one does. */
export const straightOn = (
  { edge, forward }: Step,
  allowed: (edge: number) => boolean,
): Step | undefined => {
  const lane = laneOf(edge, forward),
    node = forward ? graph.edgeB(edge) : graph.edgeA(edge)
  let best: Step | undefined,
    most = STRAIGHT
  for (const e of graph.edgesAt(node)) {
    if (e === edge || !allowed(e)) continue
    const way = { edge: e, forward: graph.edgeA(e) === node },
      on = laneOf(e, way.forward),
      along = lane.dx * on.dx + lane.dy * on.dy
    if (along > most) [best, most] = [way, along]
  }
  return best
}

/** Whether `edge` is a bridge with railings: a road's or a track's, which the map walls for the cars (src/tools/parapets.ts). */
export const isRailed = (edge: number): boolean => {
  const road = roadOf(edge)
  return road.bridge === true && isDrivable(roadClassOf(road))
}

/** How far off the middle the line may be at the end of `step`, m, for a railed bridge straight on from it; `Infinity` with none near. */
const limitAt = (step: Step, hops = HOPS): number => {
  const on = straightOn(step, isWalkEdge)
  if (on === undefined) return Infinity
  return isRailed(on.edge)
    ? walkSide(roadOf(on.edge))
    : hops === 0
      ? Infinity
      : limitAt(on, hops - 1) + EASE * graph.edgeLength(on.edge)
}

/** `limitAt` of every step (by `stepKey`), filled in on first use: NaN until then. */
const limits = new Float32Array(graph.edgeCount * 2).fill(NaN)
const limitOf = (step: Step): number => {
  const k = stepKey(step)
  if (Number.isNaN(limits[k]!)) limits[k] = limitAt(step)
  return limits[k]!
}

/** How far past a bridge's carriageway the line of its railing stands, m: `PARAPET` in src/tools/parapets.ts, and `SET` either way for the map's rounding. */
const RAIL = 0.25
const SET = 0.15
/** An edge is at most about this long, m (the build cuts them), so its middle lies within half of it of anything beside it. */
const EDGE_MOST = 26
const railedIndex = everyEdge.view((edge) => isWalkEdge(edge) && isRailed(edge))

/**
 * Which of `walls` are bridges' railings, all within `reach` m of (x, y): those along the edge of a railed deck. The map holds them as
 * walls with a level that stop the cars alone, and so it does the walls under the decks, which stand farther out.
 */
export const railingsOf = (
  walls: ReadonlyArray<Segment>,
  { x, y }: Vec2.Vec2,
  reach: number,
): ReadonlyArray<Segment> => {
  if (walls.length === 0) return walls
  const decks = railedIndex.around(x, y, [0, reach + EDGE_MOST])
  return walls.filter((s) =>
    decks.some((edge) => {
      const off = distanceToEdge(edge, (s.ax + s.bx) / 2, (s.ay + s.by) / 2)
      return Math.abs(off - roadOf(edge).w / 2 - RAIL) < SET
    }),
  )
}

/** How far past a bridge's end people still mind the drop beside the road, m (TUNED: most embankments that lead on to one are shorter). */
const APPROACH = 30

/** Whether a railed bridge lies within `reach` m of `node` along the walk edges other than `from`. */
const bridgeWithin = (node: number, reach: number, from: number): boolean =>
  graph.edgesAt(node).some((e) => {
    if (e === from || !isWalkEdge(e)) return false
    if (isRailed(e)) return true
    const left = reach - graph.edgeLength(e)
    return (
      left > 0 && bridgeWithin(graph.edgeA(e) === node ? graph.edgeB(e) : graph.edgeA(e), left, e)
    )
  })

/** Whether someone `along` m down `step` is on a railed bridge or within `APPROACH` m of one's end by the ways people walk. */
export const atBridge = ({ edge, forward }: Step, along: number): boolean => {
  const on = forward ? along : graph.edgeLength(edge) - along
  return (
    isRailed(edge) ||
    bridgeWithin(graph.edgeA(edge), APPROACH - on, edge) ||
    bridgeWithin(graph.edgeB(edge), APPROACH - graph.edgeLength(edge) + on, edge)
  )
}

/** A way walked: an edge, which way along it, and how far right of its middle (a `Route`). */
interface Way extends Step {
  readonly side: number
}

/** How far right of the middle someone walking `way` is `along` m down it: its side, drawn in on a bridge and on the way to one. */
const lineAt = ({ edge, forward, side }: Way, lane: Lane, along: number): number => {
  const eased = (limit: number, off: number) => limit + EASE * Math.max(0, off - EVEN),
    most = Math.min(
      walkSide(roadOf(edge)),
      eased(limitOf({ edge, forward }), lane.length - along),
      eased(limitOf({ edge, forward: !forward }), along),
    )
  return Math.max(-most, Math.min(most, side))
}

/** The point on the line of `way` (its lane `lane`) `along` m down it. */
export const walkPoint = (way: Way, lane: Lane, along: number) =>
  lanePoint(lane, along, lineAt(way, lane, along))

/**
 * Whether there is no room to walk abreast `along` m down `way`: on a bridge (the railing on one hand, the cars on the other), in a
 * tunnel, and where the line eases in to a bridge.
 */
export const inFile = (way: Way, along: number): boolean => {
  const { bridge, tunnel } = roadOf(way.edge)
  return (
    bridge === true ||
    tunnel === true ||
    Math.abs(lineAt(way, laneOf(way.edge, way.forward), along)) < Math.abs(way.side)
  )
}

/**
 * Where someone by `edge` who would stand at `p` stands: `p` itself, or where the nearest way to it, `edge` or one that meets it, is
 * a railed bridge alongside, on the line inside its railing.
 */
export const insideRailing = <P extends Vec2.Vec2>(edge: number, p: P): P => {
  const gap = (e: number) => distanceToEdge(e, p.x, p.y)
  const by = [...graph.edgesAt(graph.edgeA(edge)), ...graph.edgesAt(graph.edgeB(edge))].reduce(
    (best, e) => (isWalkEdge(e) && gap(e) < gap(best) ? e : best),
    edge,
  )
  if (!isRailed(by)) return p
  const lane = laneOf(by, true),
    dx = p.x - lane.x,
    dy = p.y - lane.y,
    along = dx * lane.dx + dy * lane.dy,
    off = dx * lane.rx + dy * lane.ry,
    most = walkSide(roadOf(by))
  return along < 0 || along > lane.length || Math.abs(off) <= most + 1e-6
    ? p
    : { ...p, ...lanePoint(lane, along, Math.sign(off) * most) }
}
