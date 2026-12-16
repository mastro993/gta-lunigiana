/**
 * The bus stops (GLOSSARY: Bus stop) as the bus serves them. The map holds OSM's stops as points (`MAP.busStops`, ADR 0009);
 * here, on first use, each is snapped to the nearest traffic edge the bus's lane class drives within SNAP m, and serves the
 * direction of travel that has it on the right: one beside a oneway road serves its one way, one on the carriageway's middle (a
 * stop OSM draws on the road's way) both. Two within MERGE m of each other on one lane, or on two a bus drives one after the
 * other (a stop drawn as a node and again as its platform, round a bend too), are one. A stop near its lane's end is seen from the
 * lanes on from there too, but only when its lane is the only bus lane into them: a bus coming by another arm would stand
 * short of the junction for a stop beside the arm it does not take. The global map alone is read, never a tile.
 *
 * @module bus-stops
 */
import { Ops } from "@typeonce/ritmo-math"

import { graph, MAP } from "./map/index.ts"
import {
  allowsClass,
  alongLane,
  distanceToEdge,
  endNode,
  laneOf,
  lanePoint,
  roadOf,
  type Step,
  stepKey,
  trafficIndex,
  trafficOptions,
} from "./route.ts"

/** A stop farther than this from every edge the bus drives serves none, m (the realistic-traffic spec). */
const SNAP = 25
/** How far past SNAP an edge's midpoint may lie with its centreline still within SNAP: half the longest edge, m. */
const HALF_EDGE = 20
/** A stop within this of the centreline stands on the carriageway and serves both ways, m. */
const MIDDLE = 1
/** Two stops a bus meets one after the other within this of each other are one, m. */
const MERGE = 12
/**
 * A stop this near its lane's end is listed on each lane on from there too, before its start, m: a driver moves on to the next
 * edge up to 4 m short of its end (`ARRIVE` in systems/traffic.ts), and still sees the stop it was braking for. Only on a lane
 * no other bus lane leads into: from another arm the stop stands beside a road the bus does not take (`onlyWayInto`).
 */
const SPILL = 6
/** A bus that has passed a stop by more than this drives on, m (the realistic-traffic spec's 2 m). */
export const OVERSHOOT = 2
/** Lanes on past the next one a bus looks along for a stop, while the way on is the only one. */
const HOPS = 8

/** A stop on a lane: which of `MAP.busStops` it is and how far down the lane it stands, m. */
interface OnLane {
  readonly id: number
  readonly along: number
}

/** The edges the bus drives. */
const busEdges = trafficIndex.where((edge) => allowsClass(edge, "bus"))

/** The stops each lane holds (by `stepKey`), nearest its start first. */
let byLane: ReadonlyMap<number, ReadonlyArray<OnLane>> | undefined

/** The edge the bus drives nearest (x, y) within SNAP, if any. */
const snapEdge = (x: number, y: number): number | undefined => {
  let best: number | undefined,
    distance = SNAP
  for (const edge of busEdges.around(x, y, [0, SNAP + HALF_EDGE])) {
    const d = distanceToEdge(edge, x, y)
    if (d <= distance) [best, distance] = [edge, d]
  }
  return best
}

/** Whether a bus drives lane `to` straight on from lane `from`. */
const leadsTo = (from: Step, to: Step): boolean =>
  trafficOptions(endNode(from.edge, from.forward), from.edge, "bus").some(
    (on) => stepKey(on) === stepKey(to),
  )

/** Whether lane `from` is the only lane a bus drives into the lane `on` from its start: no other bus lane leads into that junction. */
const onlyWayInto = (from: Step, on: Step): boolean => {
  const node = endNode(from.edge, from.forward)
  return graph
    .edgesAt(node)
    .every(
      (edge) =>
        edge === from.edge ||
        edge === on.edge ||
        !allowsClass(edge, "bus") ||
        (roadOf(edge).oneway === true && graph.edgeB(edge) !== node),
    )
}

/** The ways a stop at (x, y) by `edge` serves: the one with it on the right, a oneway road's own, or both from its middle. */
const servedWays = (edge: number, x: number, y: number): ReadonlyArray<boolean> => {
  if (roadOf(edge).oneway === true) return [true]
  const ab = laneOf(edge, true),
    right = (x - ab.x) * ab.rx + (y - ab.y) * ab.ry
  return right > MIDDLE ? [true] : right < -MIDDLE ? [false] : [true, false]
}

/** The stops each lane holds, worked out from the map's points. */
const lanesOfStops = (): ReadonlyMap<number, ReadonlyArray<OnLane>> => {
  const kept: Array<{ readonly id: number; readonly step: Step; readonly along: number }> = []
  MAP.busStops.forEach(({ x, y }, id) => {
    const edge = snapEdge(x, y)
    if (edge === undefined) return
    for (const forward of servedWays(edge, x, y)) {
      const lane = laneOf(edge, forward),
        along = Math.max(0, Math.min(lane.length, alongLane(lane, x, y))),
        at = lanePoint(lane, along, 0)
      const step = { edge, forward },
        twin = kept.some((k) => {
          const there = lanePoint(laneOf(k.step.edge, k.step.forward), k.along, 0)
          return (
            Ops.hypot(there.x - at.x, there.y - at.y) < MERGE &&
            (stepKey(k.step) === stepKey(step) || leadsTo(k.step, step) || leadsTo(step, k.step))
          )
        })
      if (!twin) kept.push({ id, step, along })
    }
  })
  const lanes = new Map<number, Array<OnLane>>()
  const add = (step: Step, stop: OnLane) => {
    const key = stepKey(step),
      stops = lanes.get(key)
    if (stops === undefined) lanes.set(key, [stop])
    else stops.push(stop)
  }
  for (const { id, step, along } of kept) {
    add(step, { id, along })
    const length = laneOf(step.edge, step.forward).length
    if (along > length - SPILL)
      for (const on of trafficOptions(endNode(step.edge, step.forward), step.edge, "bus"))
        if (onlyWayInto(step, on)) add(on, { id, along: along - length })
  }
  for (const stops of lanes.values()) stops.sort((a, b) => a.along - b.along)
  return lanes
}

/** A stop ahead of a bus: which of `MAP.busStops`, and how far its middle stands from the bus's, m, negative past it. */
interface StopAhead {
  readonly id: number
  readonly gap: number
}

/**
 * The nearest stop ahead of a bus `along` m down its route's lane `route`: on that lane, on `next` or on from there while the way
 * on is the only one, within `reach` m, or passed by up to OVERSHOOT.
 */
export const stopAhead = (
  route: Step,
  next: Step,
  along: number,
  reach: number,
): StopAhead | undefined => {
  byLane ??= lanesOfStops()
  let step = route,
    base = -along
  for (let hop = 0; hop < HOPS + 2 && base <= reach; hop++) {
    for (const stop of byLane.get(stepKey(step)) ?? []) {
      const gap = base + stop.along
      if (gap > reach) break
      if (gap >= -OVERSHOOT) return { id: stop.id, gap }
    }
    base += graph.edgeLength(step.edge)
    if (hop === 0) step = next
    else {
      const on = trafficOptions(endNode(step.edge, step.forward), step.edge, "bus")
      if (on.length !== 1) return undefined
      step = on[0]!
    }
  }
  return undefined
}

/**
 * The stop a bus brakes for, of the nearest one `ahead`, and the one it remembers standing at (`served`, −1 for none): the stop it
 * stood at is none while it is still the nearest (until the bus is OVERSHOOT m past it); then the bus forgets it, so it stops
 * there again when it comes round.
 */
export const stopFor = (
  ahead: StopAhead | undefined,
  served: number,
): { readonly stop: StopAhead | undefined; readonly served: number } =>
  ahead?.id === served ? { stop: undefined, served } : { stop: ahead, served: -1 }
