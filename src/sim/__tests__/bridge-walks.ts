/**
 * Walks over the road bridges, as the walkers of `Pedestrians` take them (`alongRoute`), for the tests that nobody walks through a
 * railing or off a deck: from up to `RUN_UP` m before a bridge, over it, to `RUN_UP` m past it, by every way on and off.
 *
 * @module bridge-walks
 */
import { Random, Vec2 } from "@typeonce/ritmo-math"

import { walkBy } from "../body.ts"
import { segmentDistance } from "../collide.ts"
import { firstFooting, settleFooting } from "../footing.ts"
import { roadLevel } from "../map/ground.ts"
import { DECK_SLAB, graph, isDrivable, MAP, roadClassOf } from "../map/index.ts"
import {
  alongLane,
  endNode,
  isWalkEdge,
  laneOf,
  roadOf,
  type Step,
  walkPoint,
  walkSide,
} from "../route.ts"
import { STEP } from "../schema.ts"
import { ACCEL, alongRoute } from "../systems/pedestrians.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { railingsNear } from "../way-ahead.ts"

/** How far before and past a bridge a walk runs, m. */
const RUN_UP = 8
/** Half a railing's thickness as drawn (`THICK` in `src/render/railings.ts`), m. */
const RAILING_HALF = 0.175
/** A grown-up's pace, m/s. */
const PACE = 1.4

/** Whether people walk `edge` between drawn railings: a walk edge on a bridge of a road (no path's, whose line is its middle). */
const isRailed = (edge: number): boolean => {
  const road = roadOf(edge)
  return road.bridge === true && isWalkEdge(edge) && isDrivable(roadClassOf(road))
}

/** The ways on past the end of `step`, but back. */
const waysOn = (step: Step): Array<Step> => {
  const node = endNode(step.edge, step.forward)
  return graph
    .edgesAt(node)
    .filter((e) => e !== step.edge && isWalkEdge(e))
    .map((e) => ({ edge: e, forward: graph.edgeA(e) === node }))
}

/** The way of `ways` straightest on from `step`. */
const straightest = (step: Step, ways: ReadonlyArray<Step>): Step | undefined => {
  const lane = laneOf(step.edge, step.forward)
  const turn = (way: Step) => {
    const on = laneOf(way.edge, way.forward)
    return lane.dx * on.dx + lane.dy * on.dy
  }
  return ways.length === 0 ? undefined : ways.reduce((a, b) => (turn(b) > turn(a) ? b : a))
}

const reversed = ({ edge, forward }: Step): Step => ({ edge, forward: !forward })

/** `step` and the ways straight on from it, for `RUN_UP` m or up to a bridge or a dead end. */
const runOut = (step: Step): Array<Step> => {
  const out = [step]
  for (let gone = graph.edgeLength(step.edge), at = step; gone < RUN_UP;) {
    const on = straightest(at, waysOn(at))
    if (on === undefined || isRailed(on.edge) || out.some((s) => s.edge === on.edge)) break
    out.push(on)
    gone += graph.edgeLength(on.edge)
    at = on
  }
  return out
}

/** Every walk over a bridge that comes onto it by `on` (the bridge's first step): the ways before it, over it, and past it. */
const walksOver = (on: Step): Array<ReadonlyArray<Step>> => {
  const over = [on]
  for (let at = on; ;) {
    const ways = waysOn(at).filter((w) => isRailed(w.edge) && !over.some((s) => s.edge === w.edge)),
      next = straightest(at, ways)
    if (next === undefined) break
    over.push(next)
    at = next
  }
  const off = (step: Step) => waysOn(step).filter((w) => !isRailed(w.edge))
  const before = off(reversed(on)).map((w) => runOut(w).map(reversed).reverse()),
    after = off(over.at(-1)!).map(runOut)
  // Each way on with the straightest way off, and each way off with the straightest way on.
  const pairs = [
    ...(before.length > 0 ? before : [[]]).map((b) => [b, after[0] ?? []] as const),
    ...after.slice(1).map((a) => [before[0] ?? [], a] as const),
  ]
  return pairs.map(([b, a]) => [...b, ...over, ...a])
}

/** Where (x, y) lies beside `edge`: along it, and off its middle, m. */
const beside = (edge: number, p: Vec2.Vec2) => {
  const lane = laneOf(edge, true)
  return {
    along: alongLane(lane, p.x, p.y),
    off: Math.abs((p.x - lane.x) * lane.rx + (p.y - lane.y) * lane.ry),
    length: lane.length,
    half: roadOf(edge).w / 2,
  }
}

/** Whether (x, y) lies on the deck of one of the bridge edges `railed`, out to its drawn edge. */
const onDeck = (railed: ReadonlyArray<number>, p: Vec2.Vec2): boolean =>
  railed.some((edge) => {
    const { along, off, length, half } = beside(edge, p)
    return along >= 0 && along <= length && off <= half + DECK_SLAB.margin
  })

/** Whether someone standing at `p` on ground at `z` stands in a railing. */
const inRailing = (p: Vec2.Vec2, z: number): boolean =>
  railingsNear(p, 1, z).some((s) => segmentDistance(s, p.x, p.y) < RAILING_HALF)

/** Farther than this under the deck's top, m, someone is not on it: a body comes onto a deck from no lower (`ON_DECK`). */
const STEP_UP = 0.5
/** How much the ground under someone may change in one step, m: more, and they stepped off a deck or up onto one. */
const FALL = 1

/**
 * A walk's faults: each place where someone walking `walk` on its `side` (1 right, -1 left) stands in a railing, off the deck of
 * the bridge or under it, or falls. A walk a wall stops ends there: `stopped` where it had not left the bridge.
 */
const walkFaults = (
  walk: ReadonlyArray<Step>,
  side: number,
): { readonly faults: ReadonlyArray<string>; readonly stopped?: string } => {
  const railed = walk.filter((s) => isRailed(s.edge)).map((s) => s.edge),
    last = walk.findLastIndex((s) => isRailed(s.edge)),
    faults = new Set<string>()
  const ended = () => ({
    faults: [...faults],
    ...(k <= last ? { stopped: `at (${at.x.toFixed(1)}, ${at.y.toFixed(1)})` } : {}),
  })
  const first = walk[0]!,
    start = laneOf(first.edge, first.forward)
  let route = { ...first, side: side * walkSide(roadOf(first.edge)) },
    at = walkPoint(route, start, Math.max(0, start.length - RUN_UP)),
    motion = Vec2.scale({ x: start.dx, y: start.dy }, PACE),
    z = firstFooting(at.x, at.y, route),
    blocked = 0,
    k = 0
  const dt = 1 / STEP.hz
  // The dice fall on the walk's next way.
  const random = {
    ...Random.make(1),
    weighted: (options: ReadonlyArray<Step>) => options.find((o) => o.edge === walk[k + 1]?.edge),
  } as unknown as Random.Random
  const length = walk.reduce((sum, s) => sum + graph.edgeLength(s.edge), 0),
    most = Math.ceil(((length + 10) / PACE) * 1.5 * STEP.hz)
  for (let q = 0; q < most; q++) {
    const out = k === walk.length - 1 ? laneOf(route.edge, route.forward) : undefined
    if (out !== undefined && alongLane(out, at.x, at.y) >= Math.min(RUN_UP, out.length - 0.5))
      return { faults: [...faults] }
    const step = alongRoute({ ...at, angle: 0 }, motion, route, blocked, PACE, random, z, [])
    if (step.route.edge !== route.edge) k++
    if (walk[k]?.edge !== step.route.edge) return ended()
    if (step.route.side * route.side < 0 && step.route.edge === route.edge) return ended()
    ;({ route, blocked } = step)
    motion = Vec2.moveToward(motion, step.velocity, ACCEL * dt)
    const moved = walkBy(at, Vec2.scale(motion, dt), PERSON_RADIUS, z, []).position
    motion = Vec2.scale(Vec2.subtract(moved, at), 1 / dt)
    at = moved
    const now = settleFooting(at.x, at.y, z)
    if (z - now > FALL)
      faults.add(`falls ${(z - now).toFixed(1)} m at (${at.x.toFixed(1)}, ${at.y.toFixed(1)})`)
    z = now
    const spot = `(${at.x.toFixed(1)}, ${at.y.toFixed(1)})`
    if (inRailing(at, z)) faults.add(`in a railing at ${spot}`)
    const own = isRailed(route.edge) ? beside(route.edge, at) : undefined
    if (own === undefined || own.along < 0 || own.along > own.length) continue
    if (!onDeck(railed, at)) faults.add(`off the deck at ${spot}`)
    const deck = roadLevel(graph.edgeRoad(route.edge), at.x, at.y)
    if (deck !== undefined && deck - z > STEP_UP)
      faults.add(`${(deck - z).toFixed(1)} m under the deck at ${spot}`)
  }
  return ended()
}

/** Every walk over the map's bridges, `near` a bridge edge only when given. */
export const bridgeWalks = (
  near: (edge: number) => boolean = () => true,
): Array<ReadonlyArray<Step>> =>
  graph.walkEdges.flatMap((edge) =>
    !isRailed(edge) || !near(edge)
      ? []
      : [true, false].flatMap((forward) => {
          const back = waysOn({ edge, forward: !forward })
          // It comes onto the bridge here: no bridge straight behind it.
          return back.length > 0 && back.every((w) => isRailed(w.edge))
            ? []
            : walksOver({ edge, forward })
        }),
  )

/**
 * Of `walks`, each taken on either side (`walkFaults`): the faults, named by their bridge's OSM way, the ways that have any, in order,
 * and the walks a wall stopped before they left the bridge.
 */
export const faultsOver = (
  walks: ReadonlyArray<ReadonlyArray<Step>>,
): {
  readonly walked: number
  readonly faults: ReadonlyArray<string>
  readonly ways: ReadonlyArray<number>
  readonly stopped: ReadonlyArray<string>
} => {
  const faults: Array<string> = [],
    stopped: Array<string> = [],
    ways = new Set<number>()
  for (const walk of walks)
    for (const side of [1, -1]) {
      const walked = walkFaults(walk, side),
        bridge = walk.find((s) => isRailed(s.edge))!,
        way = MAP.roads[graph.edgeRoad(bridge.edge)]!.id,
        name = `way ${way}, ${side > 0 ? "right" : "left"}`
      if (walked.faults.length > 0) {
        ways.add(way)
        faults.push(`${name}: ${walked.faults.slice(0, 2).join(", ")}`)
      }
      if (walked.stopped !== undefined) stopped.push(`${name}: ${walked.stopped}`)
    }
  return { walked: 2 * walks.length, faults, ways: [...ways].sort((a, b) => a - b), stopped }
}
