/**
 * Route geometry on the map graph for traffic and pedestrians: lanes (edge
 * centreline offset to the right of travel by `side`), the next edge at a
 * node, and nearest-edge lookups. Static, derived once from `graph` and the lane tables the map
 * file holds per lane class (`MAP.lanes`, baked by `./lanes.ts`): a model drives its class's lanes
 * (`VEHICLES[model].laneClass`).
 *
 * @module route
 */
import { Ops, type Random } from "@typeonce/ritmo-math"

import { type Bits, hasBit } from "./bits.ts"
import { isWalkEdge } from "./edges.ts"
import { worksFarm } from "./farm-edges.ts"
import { CENTRE_MARGIN, type Lane, laneOf, peel, roadOf, type Step, stepKey } from "./lanes.ts"
import { graph, MAP, type RoadClass, type RoadInfo, roadClassOf } from "./map/index.ts"
import { offsetAt } from "./map/lane-table.ts"
import { residentsAlong } from "./population/density.ts"
import { PERSON_RADIUS } from "./tuning.ts"
import {
  LANE_CLASSES,
  type LaneClass,
  VEHICLES,
  type VehicleModel,
  type VehicleSpec,
} from "./vehicles.ts"
import { walkSide } from "./walk-line.ts"

// The edge lookups live in ./edges.ts (density reads them without a cycle) and the lane geometry in
// ./lanes.ts (the build bakes the lane tables with it), and where people walk in ./walk-line.ts; route stays their public home.
export {
  distanceToEdge,
  edgeIndex,
  isTrafficEdge,
  isWalkEdge,
  trafficIndex,
  walkIndex,
} from "./edges.ts"
export { type Lane, laneOf, lanePoint, roadOf, type Step, stepKey } from "./lanes.ts"
export { byRailing, inFile, insideRailing, walkPoint, walkSide } from "./walk-line.ts"

for (const cls of LANE_CLASSES)
  if (MAP.lanes.slots[cls].length !== 2 * graph.trafficEdges.length)
    throw new Error(
      `map: ${cls} lanes hold ${MAP.lanes.slots[cls].length} values for ${graph.trafficEdges.length} traffic edges; run pnpm map`,
    )

/**
 * Each edge's place among the traffic edges (`graph.trafficEdges`), −1 for none: where its lanes
 * stand in `MAP.lanes`. One table for every lane class: a table of offsets per class over every
 * edge took 5.1 MB a class with Pontremoli's part.
 */
const trafficSlot = new Int32Array(graph.edgeCount).fill(-1)
graph.trafficEdges.forEach((edge, k) => (trafficSlot[edge] = k))

/**
 * Lane class `cls`'s lane offset on the edge and direction `key` (`stepKey`), baked into the map
 * (`MAP.lanes`, `bakeLanes`): the nominal keep-right offset (nearer the centre line by the class
 * model's `inset`, where its body clears the walls there), shrunk toward the centreline until the
 * class model's body clears every wall along the lane; −1 where it does not fit even on the
 * centreline, two cars could not pass between the walls, its road policy keeps it off the road,
 * the edge is cut off from the rest (a class that never turns round keeps to the loops of its
 * network) or carries no traffic.
 */
const sideOf = (cls: LaneClass, key: number): number => {
  const k = trafficSlot[key >> 1]!
  return k < 0 ? -1 : offsetAt(MAP.lanes, cls, 2 * k + (key & 1))
}

/** How far (x, y) has come along the lane (projection, unclamped). */
export const alongLane = (lane: Lane, x: number, y: number): number =>
  (x - lane.x) * lane.dx + (y - lane.y) * lane.dy

/** The node a lane ends at. */
export const endNode = (edge: number, forward: boolean): number =>
  forward ? graph.edgeB(edge) : graph.edgeA(edge)

/** Cruising speed of AI traffic by road class, m/s (service roads and the rest: 5). */
const CRUISE: Readonly<Partial<Record<RoadClass, number>>> = {
  motorway: 30,
  trunk: 25,
  primary: 16,
  secondary: 14,
  tertiary: 12,
  unclassified: 9,
  residential: 7,
}

/** Cruising speed of AI traffic on `road`, m/s (`CRUISE`). */
export const cruiseSpeed = (road: RoadInfo): number => CRUISE[roadClassOf(road)] ?? 5

/** Cruising speed of AI `model` on `road`, m/s: the road's, held to the model's cap (`cruiseCap`: the tractor's 8). */
export const cruiseFor = (road: RoadInfo, model: VehicleModel): number => {
  const spec: VehicleSpec = VEHICLES[model]
  return Math.min(cruiseSpeed(road), spec.cruiseCap ?? Infinity)
}

/** Whether heading `angle` points along `edge` travelled a -> b (rather than b -> a). */
export const facesForward = (edge: number, angle: number): boolean => {
  const ab = laneOf(edge, true)
  return ab.dx * Ops.cos(angle) + ab.dy * Ops.sin(angle) >= 0
}

const leaving = (node: number, edge: number): Step => ({
  edge,
  forward: graph.edgeA(edge) === node,
})

/** The gap a car keeps to the people inside a bridge's railings, body to body, m: about what it leaves someone on the verge of a 9 m/s road, more than the 0.5 m that makes them jump aside (`DANGER`). */
const WALKERS_GAP = 0.65

/**
 * Drive on the right: the lane offset of `model` on `step`, its lane class's baked side (`sideOf`), 0 where the class does not drive
 * it. On a bridge people walk, it runs nearer the middle, to pass the people inside the railings `WALKERS_GAP` off, but no nearer
 * than two oncoming cars pass each other where the road is wide enough for that.
 */
export const laneSide = (step: Step, model: VehicleModel): number => {
  const { laneClass, width } = VEHICLES[model],
    side = Math.max(0, sideOf(laneClass, stepKey(step))),
    road = roadOf(step.edge)
  if (road.bridge !== true || !isWalkEdge(step.edge)) return side
  const passing = width / 2 + CENTRE_MARGIN,
    least = road.oneway !== true && side >= passing ? passing : 0,
    room = walkSide(road) - PERSON_RADIUS - WALKERS_GAP - width / 2
  return Math.min(side, Math.max(least, room))
}

/** Whether AI traffic of lane class `cls` may drive `edge`: where the class model's body fits between the walls both ways, trucks only on the loops of the wide roads. */
export const allowsClass = (edge: number, cls: LaneClass): boolean => {
  const k = trafficSlot[edge]!
  return k >= 0 && offsetAt(MAP.lanes, cls, 2 * k) >= 0 && offsetAt(MAP.lanes, cls, 2 * k + 1) >= 0
}

/** Per traffic edge, its `isFarmEdge` answer once worked out: 1 for a farm edge, 0 for none, -1 until then. */
const farmEdges = new Int8Array(graph.trafficEdges.length).fill(-1)
/**
 * Whether a tractor may start on `edge`: a farm edge (`worksFarm`), worked out on first use from the
 * land cover of the tiles round it, and kept. A read where those tiles are not in memory throws and
 * keeps nothing. False for an edge that carries no traffic.
 */
export const isFarmEdge = (edge: number): boolean => {
  const k = trafficSlot[edge]!
  if (k < 0) return false
  if (farmEdges[k]! < 0) farmEdges[k] = worksFarm(edge) ? 1 : 0
  return farmEdges[k] === 1
}

/** Whether AI `model` may drive `edge`: where its lane class may (`allowsClass`). */
export const allowsModel = (edge: number, model: VehicleModel): boolean =>
  allowsClass(edge, VEHICLES[model].laneClass)

/** Per lane class once worked out, the directions of travel that only lead into dead-end spurs (map exits, and roads too narrow for it, included). */
const deadEnds: Partial<Record<LaneClass, Bits>> = {}
const deadEndsOf = (cls: LaneClass): Bits => (deadEnds[cls] ??= peel((e) => allowsClass(e, cls)))

/** Whether travelling `edge` this way only leads `model` into a dead end (its class's). */
export const leadsToDeadEnd = (step: Step, model: VehicleModel): boolean =>
  hasBit(deadEndsOf(VEHICLES[model].laneClass), stepKey(step))

/**
 * Works out every lane class's dead ends now, yielding after each (a peel takes 30 ms of a phone's CPU): the browser host does it in
 * slices while the start's tiles download, so that no step of play pays for one. The answers are the same worked out later.
 */
export function* readyDeadEnds(): Generator<void> {
  for (const cls of LANE_CLASSES) {
    deadEndsOf(cls)
    yield
  }
}

/** Turns sharper than this (cosine between the directions in and out) are hairpins a car cannot follow. */
const HAIRPIN = -0.5

/** The traffic edges `model` may take after arriving at `node` along `arrived`: the legal ones (oneway roads only a -> b, only roads the model fits), none back the way it came. */
export const trafficOptions = (node: number, arrived: number, model: VehicleModel): Array<Step> =>
  graph
    .edgesAt(node)
    .filter(
      (e) =>
        e !== arrived &&
        allowsModel(e, model) &&
        (roadOf(e).oneway !== true || graph.edgeA(e) === node),
    )
    .map((e) => leaving(node, e))

/**
 * The traffic edge to take after arriving at `node` along `arrived`: a random
 * legal one (`trafficOptions`), avoiding dead-end spurs and then hairpins while
 * there is another way on, and a U-turn only at a dead end.
 */
export const nextTrafficEdge = (
  node: number,
  arrived: number,
  model: VehicleModel,
  random: Random.Random,
): Step => {
  const options = trafficOptions(node, arrived, model)
  const into = laneOf(arrived, graph.edgeB(arrived) === node)
  const gentle = (step: Step) => {
    const out = laneOf(step.edge, step.forward)
    return into.dx * out.dx + into.dy * out.dy > HAIRPIN
  }
  const onward = options.filter((step) => !leadsToDeadEnd(step, model))
  const pool = [onward.filter(gentle), onward, options].find((tier) => tier.length > 0) ?? []
  return random.pick(pool) ?? leaving(node, arrived)
}

/**
 * How far down each way a walker at a junction looks, m (TUNED: about a village block). Residents are counted within
 * `EDGE_REACH` (60 m) of each walk edge, so the edges meeting at a junction all count about the same houses: a way is weighed
 * by where it leads instead, so that a lane out of the village counts the fields it runs into, not the houses at its corner.
 */
export const WALK_AHEAD = 120
/** `wayAhead` of every step (by `key`), filled in on first use: -1 until then. */
const ahead = new Float32Array(graph.edgeCount * 2).fill(-1)
/**
 * The residents along the most lived-in walk edge `WALK_AHEAD` m down `step` (or at a dead end before that): where the way
 * leads. A breadth-first search over the walk edges, each edge visited once.
 */
const wayAhead = (step: Step): number => {
  const k = stepKey(step)
  if (ahead[k]! >= 0) return ahead[k]!
  let most = 0
  const seen = new Set([step.edge])
  const queue: Array<{ readonly step: Step; readonly gone: number }> = [
    { step, gone: graph.edgeLength(step.edge) },
  ]
  for (let i = 0; i < queue.length; i++) {
    const { step: s, gone } = queue[i]!
    const node = endNode(s.edge, s.forward)
    const on =
      gone < WALK_AHEAD ? graph.edgesAt(node).filter((e) => isWalkEdge(e) && !seen.has(e)) : []
    if (on.length === 0) most = Math.max(most, residentsAlong(s.edge))
    for (const e of on) {
      seen.add(e)
      queue.push({ step: leaving(node, e), gone: gone + graph.edgeLength(e) })
    }
  }
  return (ahead[k] = most)
}
/**
 * Every way out of a junction is taken with this weight on top of its `wayAhead` residents, TUNED: walkers keep to the streets
 * people live on, and a lane out into the fields (no residents ahead) still draws about one walker in 35 where a typical village
 * street (17 residents, the median of the peopled walk edges) is the other way.
 */
const WALK_FLOOR = 0.5

/** The walk edge to take after arriving at `node` along `arrived`: weighted by the residents the way leads to, turning back only at dead ends. */
export const nextWalkEdge = (node: number, arrived: number, random: Random.Random): Step => {
  const options = graph
    .edgesAt(node)
    .filter((e) => e !== arrived && isWalkEdge(e))
    .map((e) => leaving(node, e))
  return random.weighted(options, (step) => wayAhead(step) + WALK_FLOOR) ?? leaving(node, arrived)
}
