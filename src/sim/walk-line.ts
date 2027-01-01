/**
 * The line people walk along each way: how far off its middle, m, on either side. A road's is its verge, a path's near its middle,
 * and on a bridge it runs inside the railings. On the ways that lead on to a bridge it eases in before the railings begin and out
 * again past their end, so nobody walks through them. Static, worked out from `graph` on first use.
 *
 * @module walk-line
 */
import type { Vec2 } from "@typeonce/ritmo-math"

import { isWalkEdge } from "./edges.ts"
import { type Lane, laneOf, lanePoint, roadOf, type Step, stepKey } from "./lanes.ts"
import { graph, isDrivable, type RoadInfo, roadClassOf, vergeOf } from "./map/index.ts"

/**
 * How far inside a bridge's carriageway edge people walk, m. The railing's inner face is drawn 0.075 m past that edge
 * (src/render/lines.ts), so a grown-up's shoulder (0.27 m) just clears it, and the cars have the rest.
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

/**
 * How far off the middle of `road` people walk, m: its verge, or nearer the middle of paths, steps and tracks, or where the road's
 * own `verge` says (off the railway); on a bridge no farther out than inside its railings.
 */
export const walkSide = (road: RoadInfo): number => {
  const verge = road.verge ?? vergeOf(roadClassOf(road), road.w)
  return road.bridge === true ? Math.min(verge, road.w / 2 - RAILING) : verge
}

/** The walk edge that leads straightest on past the end of `step`, if one does. */
const straightOn = ({ edge, forward }: Step): Step | undefined => {
  const lane = laneOf(edge, forward),
    node = forward ? graph.edgeB(edge) : graph.edgeA(edge)
  let best: Step | undefined,
    most = STRAIGHT
  for (const e of graph.edgesAt(node)) {
    if (e === edge || !isWalkEdge(e)) continue
    const way = { edge: e, forward: graph.edgeA(e) === node },
      on = laneOf(e, way.forward),
      along = lane.dx * on.dx + lane.dy * on.dy
    if (along > most) [best, most] = [way, along]
  }
  return best
}

/** How far off the middle the line may be at the end of `step`, m, for a bridge straight on from it; `Infinity` with none near. */
const limitAt = (step: Step, hops = HOPS): number => {
  const on = straightOn(step)
  if (on === undefined) return Infinity
  const road = roadOf(on.edge)
  return road.bridge === true
    ? walkSide(road)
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

/** Whether `edge` is a bridge with railings: a road's or a track's, which the map walls for the cars (src/tools/parapets.ts). */
const isRailed = (edge: number): boolean => {
  const road = roadOf(edge)
  return road.bridge === true && isDrivable(roadClassOf(road))
}

/** Per graph node, 1 where a railed bridge ends or passes. */
const railedNodes = new Uint8Array(graph.nodeCount)
for (const edge of graph.walkEdges)
  if (isRailed(edge)) railedNodes[graph.edgeA(edge)] = railedNodes[graph.edgeB(edge)] = 1

/** Whether someone walking `edge` may come by a bridge's railing: on the bridge, or on a way that meets one. */
export const byRailing = (edge: number): boolean =>
  railedNodes[graph.edgeA(edge)] === 1 || railedNodes[graph.edgeB(edge)] === 1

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

/** Where someone who would stand at `p` by `edge` stands: `p` itself, or on a railed bridge beside it on the line inside the railing. */
export const insideRailing = <P extends Vec2.Vec2>(edge: number, p: P): P => {
  if (!isRailed(edge)) return p
  const lane = laneOf(edge, true),
    dx = p.x - lane.x,
    dy = p.y - lane.y,
    off = dx * lane.rx + dy * lane.ry,
    most = walkSide(roadOf(edge))
  return Math.abs(off) <= most + 1e-6
    ? p
    : { ...p, ...lanePoint(lane, dx * lane.dx + dy * lane.dy, Math.sign(off) * most) }
}
