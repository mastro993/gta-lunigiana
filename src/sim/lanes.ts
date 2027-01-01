/**
 * The lanes AI traffic drives, per lane class: the offset of each traffic edge's lane in either
 * direction, shrunk where walls crowd the road, or none where the class does not fit, plus the lane
 * geometry the tables are measured on. Fitting reads every drive wall along every traffic edge, so
 * the build bakes the tables into the map (`bakeLanes`, `MAP.lanes`) and `route.ts` reads them;
 * `bake.map-test.ts` checks they are current. `route.ts` is the public home of what this module exports.
 *
 * @module lanes
 */
import { type Bits, hasBit, newBits, setBit } from "./bits.ts"
import { carRadius, crossesAny, meets } from "./body.ts"
import { segDist2, segmentDistance } from "./collide.ts"
import { midpointOf } from "./edges.ts"
import { atGrade, roadLevel } from "./map/ground.ts"
import {
  byTile,
  graph,
  isMotorRoad,
  laneOffset,
  MAP,
  type RoadClass,
  type RoadInfo,
  type Segment,
  type Wall,
  wallsNear,
} from "./map/index.ts"
import { type LaneTable, packLanes } from "./map/lane-table.ts"
import { roadLineAt } from "./map/vectors.ts"
import {
  LANE_CLASS_SPECS,
  LANE_CLASSES,
  type LaneClass,
  perLaneClass,
  type RoadPolicy,
  type VehicleSpec,
  VEHICLES,
} from "./vehicles.ts"

/** An edge as travelled: start point, unit direction, length, and the right-hand normal. */
export interface Lane {
  readonly x: number
  readonly y: number
  readonly dx: number
  readonly dy: number
  readonly length: number
  /** Right of travel (x = east, y = north): (dy, −dx). */
  readonly rx: number
  readonly ry: number
}

/** The attributes of the road an edge belongs to (its line is in the tiles: `roadLineAt`). */
export const roadOf = (edge: number): RoadInfo => MAP.roads[graph.edgeRoad(edge)]!

/** Edge `edge` travelled a -> b when `forward`, else b -> a. */
export const laneOf = (edge: number, forward: boolean): Lane => {
  const from = forward ? graph.edgeA(edge) : graph.edgeB(edge),
    to = forward ? graph.edgeB(edge) : graph.edgeA(edge)
  const length = Math.max(graph.edgeLength(edge), 1e-6)
  const x = graph.nodeX(from),
    y = graph.nodeY(from)
  const dx = (graph.nodeX(to) - x) / length,
    dy = (graph.nodeY(to) - y) / length
  return { x, y, dx, dy, length, rx: dy, ry: -dx }
}

/** The point `along` metres down the lane, `side` metres to its right. */
export const lanePoint = (lane: Lane, along: number, side: number) => ({
  x: lane.x + lane.dx * along + lane.rx * side,
  y: lane.y + lane.dy * along + lane.ry * side,
})

/** The wide roads: the main roads and unclassified ones (an unknown class, a path, is none). */
const WIDE_ROADS: ReadonlySet<string> = new Set<RoadClass>([
  "motorway",
  "trunk",
  "primary",
  "secondary",
  "tertiary",
  "unclassified",
])

/** Whether each road policy lets a class use `road`. */
const ROADS = {
  any: () => true,
  wide: (road) => WIDE_ROADS.has(road.cls),
  offMotor: (road) => !isMotorRoad(road),
} as const satisfies Record<RoadPolicy, (road: RoadInfo) => boolean>

/** A choice of edge and direction leaving a node. */
export interface Step {
  readonly edge: number
  readonly forward: boolean
}

/** A directed step's key in the per-step tables (lane sides, dead ends, the crossings' approaches): `edge * 2`, plus 1 when forward. */
export const stepKey = (step: Step) => step.edge * 2 + (step.forward ? 1 : 0)

/**
 * Peels degree-1 nodes off the edges `usable` allows until only loops (and
 * the paths between them) remain: of each edge peeled, the direction toward
 * the node it was peeled at (into a dead end), as bits over `stepKey`s. An
 * edge is peeled where one of its two directions is set.
 */
export const peel = (usable: (edge: number) => boolean): Bits => {
  // Each edge asked once, its ends counted from the edge (a loop counts twice at its node, as `edgesAt` lists it twice): the
  // route's four peels at load took 0.6 s on a 4× slowed CPU when every node filtered its own edges.
  const open = new Uint8Array(graph.edgeCount)
  const degree = new Int32Array(graph.nodeCount)
  for (let e = 0; e < graph.edgeCount; e++)
    if (usable(e)) {
      open[e] = 1
      degree[graph.edgeA(e)]!++
      degree[graph.edgeB(e)]!++
    }
  const toward = newBits(2 * graph.edgeCount)
  const leaves: Array<number> = []
  for (let node = 0; node < graph.nodeCount; node++) if (degree[node] === 1) leaves.push(node)
  for (let leaf = leaves.pop(); leaf !== undefined; leaf = leaves.pop()) {
    const edge = graph.edgesAt(leaf).find((e) => open[e] === 1)
    if (edge === undefined) continue
    open[edge] = 0
    const other = graph.edgeA(edge) === leaf ? graph.edgeB(edge) : graph.edgeA(edge)
    setBit(toward, stepKey({ edge, forward: graph.edgeB(edge) === leaf }))
    if (--degree[other]! === 1) leaves.push(other)
  }
  return toward
}

/** A class that cannot turn round on these roads keeps to the loops of its network: every spur peeled off. */
const loopsOf = (sides: Float64Array): Float64Array => {
  const toward = peel((e) => sides[e * 2]! >= 0)
  for (let edge = 0; edge < graph.edgeCount; edge++)
    if (hasBit(toward, edge * 2) || hasBit(toward, edge * 2 + 1))
      sides.fill(-1, edge * 2, edge * 2 + 2)
  return sides
}

/** A car's body must clear the walls every LANE_SAMPLE metres along the middle 80% of a lane; its offset shrinks by SIDE_STEP until it does. */
const LANE_SAMPLE = 1.5
const SIDE_STEP = 0.25
/** A car passes an oncoming Panda-class car (most traffic) where the drive walls across a lane are both bodies plus this much apart, m; the walls are looked for this far out. */
const PASS_MARGIN = 0.3
const PASS_REACH = 3

/**
 * Copies of the drive walls (`wallsNear` reuses its answer) around `edge` that reach within `pad` m
 * of the line through `ab`, its lane a -> b, each with its level: a lane's samples keep those a body
 * standing there meets (`metAt`), as `carClear` reads them at the pose, since a wall past the edge's
 * end or a road climbing beside a deck is met at one sample and not at another. One query per edge:
 * the lane tests take a min or a max over walls, so given every wall that can narrow or block a
 * sample they answer as they would over a query per sample and side step, at a fraction of the cost.
 */
const wallsBeside = (edge: number, ab: Lane, pad: number): ReadonlyArray<Wall> => {
  const a = graph.edgeA(edge),
    b = graph.edgeB(edge)
  const across = (x: number, y: number) => (x - ab.x) * ab.rx + (y - ab.y) * ab.ry
  return wallsNear(
    "traffic",
    Math.min(graph.nodeX(a), graph.nodeX(b)) - pad,
    Math.min(graph.nodeY(a), graph.nodeY(b)) - pad,
    Math.max(graph.nodeX(a), graph.nodeX(b)) + pad,
    Math.max(graph.nodeY(a), graph.nodeY(b)) + pad,
  )
    .filter(
      (s) =>
        Math.max(across(s.ax, s.ay), across(s.bx, s.by)) >= -pad &&
        Math.min(across(s.ax, s.ay), across(s.bx, s.by)) <= pad,
    )
    .map(({ ax, ay, bx, by, level, flags }) => ({ ax, ay, bx, by, level, flags }))
}

/** Of `walls`, those a body standing at (x, y) on `edge`'s road meets, at its level there as traffic stands (`carClear`'s). */
const metAt = (
  walls: ReadonlyArray<Wall>,
  edge: number,
  x: number,
  y: number,
): ReadonlyArray<Wall> => {
  if (walls.every((s) => s.level === undefined)) return walls
  const z = roadLevel(graph.edgeRoad(edge), x, y) ?? atGrade(x, y)
  return walls.filter((s) => meets(s, z))
}

/** The least distance between segments `p` and `q`, m: 0 where they cross. */
const apart = (p: Segment, q: Segment): number =>
  crossesAny([q], { x: p.ax, y: p.ay }, { x: p.bx, y: p.by })
    ? 0
    : Math.min(
        segmentDistance(p, q.ax, q.ay),
        segmentDistance(p, q.bx, q.by),
        segmentDistance(q, p.ax, p.ay),
        segmentDistance(q, p.bx, p.by),
      )

/** Free width across `walls` at `along` metres down `lane` (up to 2 × PASS_REACH where a side is open). */
const freeWidth = (walls: ReadonlyArray<Segment>, lane: Lane, along: number): number => {
  const p = lanePoint(lane, along, 0)
  let left = PASS_REACH,
    right = PASS_REACH
  for (const s of walls) {
    // Where the line across the lane, p + t·(rx, ry), meets the wall at a + u·(b − a).
    const ex = s.bx - s.ax,
      ey = s.by - s.ay,
      den = lane.rx * ey - lane.ry * ex
    if (den === 0) continue
    const qx = s.ax - p.x,
      qy = s.ay - p.y,
      t = (qx * ey - qy * ex) / den,
      u = (qx * lane.ry - qy * lane.rx) / den
    if (u < 0 || u > 1) continue
    if (t >= 0) right = Math.min(right, t)
    else left = Math.min(left, -t)
  }
  return left + right
}

/**
 * `sides` with only the largest connected part of its usable edges kept: where narrow roads cut a
 * class's network in two, it keeps off the smaller piece rather than bounce between its dead ends.
 * An edge joins the network where the class fits it both ways (≥ 0 each way, as `allowsClass` in
 * route.ts asks): one it fits only one way (its body clears the walls on the centreline headed one
 * way alone) joined a piece to the rest that traffic could not then reach.
 */
const largestPart = (sides: Float64Array): Float64Array => {
  const usable = (edge: number) => sides[edge * 2]! >= 0 && sides[edge * 2 + 1]! >= 0
  const part = new Int32Array(graph.nodeCount).fill(-1)
  const sizes: Array<number> = []
  for (let seed = 0; seed < graph.nodeCount; seed++) {
    if (part[seed]! >= 0 || !graph.edgesAt(seed).some(usable)) continue
    const id = sizes.length
    const open = [seed]
    part[seed] = id
    let size = 0
    for (let node = open.pop(); node !== undefined; node = open.pop()) {
      size++
      for (const edge of graph.edgesAt(node)) {
        if (!usable(edge)) continue
        const other = graph.edgeA(edge) === node ? graph.edgeB(edge) : graph.edgeA(edge)
        if (part[other]! < 0) {
          part[other] = id
          open.push(other)
        }
      }
    }
    sizes.push(size)
  }
  const main = sizes.indexOf(Math.max(...sizes))
  for (let edge = 0; edge < graph.edgeCount; edge++)
    if (usable(edge) && part[graph.edgeA(edge)] !== main) sides.fill(-1, edge * 2, edge * 2 + 2)
  return sides
}

/**
 * How far a lane's side keeps its body's edge from the centre line at least, m: two oncoming vehicles of the widest `offMotor` model
 * (the tractor, 1.95 m) on a 5 m road then clear each other's braking cone (`CONE_CLEARANCE` in systems/traffic.ts, 0.15 m);
 * at half their width each they would sit just inside it and brake for each other nose to nose.
 */
export const CENTRE_MARGIN = 0.1

/** How far apart the middles of two lanes keep where a bank moves one in, m: the widest vehicles pass, clear of each other's braking cone (above). */
const PASSING =
  Math.max(...LANE_CLASSES.map((cls) => VEHICLES[LANE_CLASS_SPECS[cls].model].width)) + 0.15

/** The drive walls round `edge` for a lane class model of body length `length`: every wall `freeWidth` can meet within PASS_REACH, and every one a body circle can touch (half the body length out) at any side offset, with 1 m to spare. */
const wallsAround = (edge: number, length: number): ReadonlyArray<Wall> =>
  wallsBeside(
    edge,
    laneOf(edge, true),
    Math.max(PASS_REACH, laneOffset(roadOf(edge)) + length / 2) + 1,
  )

/**
 * Whether lane class `cls`'s model fits `edge` travelled `forward` at `side` m right of the centre line, among `walls`
 * (`wallsAround`): the body's hull (the capsule its circles sweep along its axis, `offBody`) at least r from
 * every wall a body meets at that sample's level. In plan, the hulls of consecutive samples,
 * LANE_SAMPLE m apart at most, cover every pose between the first and the last sample (the
 * middle 80%) under every class model's axis (the Ape's 1.5 m), so `carClear`'s circles clear those
 * walls between the samples too, not only at them. Each sample reads its own level, so a wall
 * met only at a level between two samples, or in an edge's end tenths, goes unchecked.
 */
const bodyFits = (
  cls: LaneClass,
  edge: number,
  walls: ReadonlyArray<Wall>,
): ((forward: boolean, side: number) => boolean) => {
  const { length } = VEHICLES[LANE_CLASS_SPECS[cls].model],
    r = carRadius(LANE_CLASS_SPECS[cls].model)
  // Samples every LANE_SAMPLE m over the middle 80%: the same points travelled either way.
  const samples = Math.max(2, Math.ceil((graph.edgeLength(edge) * 0.8) / LANE_SAMPLE))
  return (forward, side) => {
    const lane = laneOf(edge, forward)
    const fx = lane.dx * (length / 2 - r),
      fy = lane.dy * (length / 2 - r)
    for (let i = 0; i <= samples; i++) {
      const c = lanePoint(lane, lane.length * (0.1 + (0.8 * i) / samples), side),
        axis = { ax: c.x - fx, ay: c.y - fy, bx: c.x + fx, by: c.y + fy }
      if (!metAt(walls, edge, c.x, c.y).every((s) => apart(axis, s) >= r)) return false
    }
    return true
  }
}

/** How far apart `spec`'s front and rear axles stand, m. */
const wheelbaseOf = ({ wheels }: VehicleSpec): number => {
  const axles = wheels.map((w) => w.x)
  return Math.max(...axles) - Math.min(...axles)
}

/**
 * How far apart the grade along an edge is read, m: a road's break lies within a metre, and read every
 * metre one of 23% under an Ape's wheels read 20%.
 */
const CLIMB_SAMPLE = 0.25

/** Where (x, y), a point of the flat line `pts`, lies along it, m, and its vertices' places. */
const placeOn = (pts: ReadonlyArray<number>, x: number, y: number): number => {
  let best = Infinity,
    place = 0
  for (let k = 0, s = 0; k + 3 < pts.length; k += 2) {
    const { d2, t } = segDist2(x, y, pts[k]!, pts[k + 1]!, pts[k + 2]!, pts[k + 3]!),
      length = Math.sqrt((pts[k + 2]! - pts[k]!) ** 2 + (pts[k + 3]! - pts[k + 1]!) ** 2)
    if (d2 < best) [best, place] = [d2, s + length * t]
    s += length
  }
  return place
}

/** The point `along` m down the flat line `pts`, held to its ends, and `right` m to the right of the line there. */
const pointBeside = (pts: ReadonlyArray<number>, along: number, right: number) => {
  let left = Math.max(0, along),
    point = { x: pts[0]!, y: pts[1]! }
  for (let k = 0; k + 3 < pts.length; k += 2) {
    const dx = pts[k + 2]! - pts[k]!,
      dy = pts[k + 3]! - pts[k + 1]!,
      length = Math.sqrt(dx * dx + dy * dy)
    if (length === 0) continue
    const on = Math.min(left, length)
    point = {
      x: pts[k]! + (dx * on + dy * right) / length,
      y: pts[k + 1]! + (dy * on - dx * right) / length,
    }
    if (left <= length) break
    left -= length
  }
  return point
}

/**
 * How `edge` travelled `forward` lies on its road's own line: every CLIMB_SAMPLE m or less along it, both its ends included,
 * where a model's middle is down the edge, and the road's own surface (`roadLevel`) `ahead` m on from there along the
 * road's line and `right` m to the right of it. Not the ground wheels stand on (`groundZ`): where roads meet their surfaces
 * blend, over steps of a metre or less, and one of those on a main road cut whole valleys off the Apes' and the tractors'
 * networks.
 */
const profileOf = (edge: number, forward: boolean) => {
  const { x, y, dx, dy, length } = laneOf(edge, forward),
    road = graph.edgeRoad(edge),
    { pts } = roadLineAt(road, x, y)!,
    from = placeOn(pts, x, y),
    to = placeOn(pts, x + dx * length, y + dy * length),
    // Whether the edge runs down its road's line or up it.
    way = to >= from ? 1 : -1,
    samples = Math.ceil(length / CLIMB_SAMPLE)
  return Array.from({ length: samples + 1 }, (_, i) => ({
    along: (length * i) / samples,
    levelAt: (ahead: number, right: number): number => {
      const p = pointBeside(pts, from + ((to - from) * i) / samples + way * ahead, way * right)
      return roadLevel(road, p.x, p.y) ?? atGrade(p.x, p.y)
    },
  }))
}

/**
 * The steepest `edge` climbs over the wheelbase of lane class `cls`'s model, rise over run, on its road's centre line, and where:
 * travelled `forward` or not, its middle how far along, m. A short ramp stalls a truck as a long one does, so never the
 * edge's average.
 */
export const steepestClimb = (cls: LaneClass, edge: number) => {
  const reach = wheelbaseOf(VEHICLES[LANE_CLASS_SPECS[cls].model]) / 2
  let climb = 0,
    along = 0,
    forward = true
  for (const at of profileOf(edge, true)) {
    const rise = (at.levelAt(reach, 0) - at.levelAt(-reach, 0)) / (2 * reach)
    if (Math.abs(rise) > climb) [climb, along, forward] = [Math.abs(rise), at.along, rise > 0]
  }
  return { climb, along: forward ? along : graph.edgeLength(edge) - along, forward }
}

/**
 * How far one wheel of an axle may stand over the other, m: on a bank over it, a truck stopped at the SS62's edge with one
 * front wheel 1.2 m up did not move off again.
 */
const TILT = 0.35

/**
 * How much the ground beside `edge`'s centre line holds lane class `cls`'s model fast on its lane travelled `forward` at `side`
 * m right of the line, and how far along the lane at worst, m: the climb of the steeper of its two sides as a share of what
 * it starts on from rest, or the step between an axle's wheels as a share of TILT; over 1, too much.
 */
export const bankOn = (cls: LaneClass, edge: number, forward: boolean, side: number) => {
  const { model, climb } = LANE_CLASS_SPECS[cls],
    { wheels } = VEHICLES[model],
    front = Math.max(...wheels.map((w) => w.x)),
    rear = Math.min(...wheels.map((w) => w.x)),
    half = Math.max(...wheels.map((w) => w.y))
  let share = -Infinity,
    along = 0
  for (const at of profileOf(edge, forward)) {
    const [fl, fr, rl, rr] = [
        at.levelAt(front, side - half),
        at.levelAt(front, side + half),
        at.levelAt(rear, side - half),
        at.levelAt(rear, side + half),
      ],
      worst = Math.max(
        Math.max(fl - rl, fr - rr) / (front - rear) / climb,
        Math.max(Math.abs(fl - fr), Math.abs(rl - rr)) / TILT,
      )
    if (worst > share) [share, along] = [worst, at.along]
  }
  return { share, along }
}

/** The test `fitLanes` fits lane class `cls`'s lanes on `edge` by: whether its model's body clears the walls travelling `forward` at `side` m right of the centre line. */
export const laneFitter = (
  cls: LaneClass,
  edge: number,
): ((forward: boolean, side: number) => boolean) =>
  bodyFits(cls, edge, wallsAround(edge, VEHICLES[LANE_CLASS_SPECS[cls].model].length))

/**
 * Lane class `cls`'s lane offset on traffic edge `edge`, b → a, then a → b: the
 * side its model keeps nearer the centre line than the nominal keep-right offset (its `inset`, its body never over
 * the centre line and `CENTRE_MARGIN` clear of it) where its body clears every wall along the lane there; else the
 * nominal offset, shrunk toward the centreline until it does (houses that crowd one side of the road). Where a bank at the
 * road's edge would hold a class that never turns round fast (`bankOn`), its lane is moved on in until none does, or to
 * where it does least, as far as the widest vehicle coming the other way still passes (PASSING; half each where both lanes lie by
 * one): a bank closes no road, as that took the trucks
 * off the A15 and out of Monzone. −1 where it does not fit even on the centreline, two cars could not pass between the
 * walls (they would meet head-on with no room to back out or turn round), its road policy keeps it off the road, or the
 * road climbs past what it starts on from rest (`climb`), either way: headed down it, it would come to roads it could not
 * drive back from.
 */
export const fitLanes = (cls: LaneClass, edge: number): readonly [back: number, on: number] => {
  const none = [-1, -1] as const
  const { model, roads, climb, loopsOnly } = LANE_CLASS_SPECS[cls],
    { oneway } = roadOf(edge)
  if (!ROADS[roads](roadOf(edge)) || steepestClimb(cls, edge).climb > climb) return none
  const { width, length, inset = 0 }: VehicleSpec = VEHICLES[model]
  const passing = width + VEHICLES[LANE_CLASS_SPECS.panda.model].width + PASS_MARGIN
  // Samples every LANE_SAMPLE m over the middle 80%: the same points travelled either way.
  const samples = Math.max(2, Math.ceil((graph.edgeLength(edge) * 0.8) / LANE_SAMPLE))
  const at = (lane: Lane, i: number) => lane.length * (0.1 + (0.8 * i) / samples)
  const nominal = laneOffset(roadOf(edge))
  const ab = laneOf(edge, true)
  const walls = wallsAround(edge, length)
  let singleFile = false
  for (let i = 0; i <= samples && !singleFile; i++) {
    const c = lanePoint(ab, at(ab, i), 0)
    singleFile = freeWidth(metAt(walls, edge, c.x, c.y), ab, at(ab, i)) < passing
  }
  if (singleFile) return none
  const fits = bodyFits(cls, edge, walls)
  const inner = Math.min(nominal, Math.max(width / 2 + CENTRE_MARGIN, nominal - inset))
  const clearOfWalls = (forward: boolean): number => {
    let side = inner < nominal && fits(forward, inner) ? inner : nominal
    while (side > 0 && !fits(forward, side)) side = Math.max(0, side - SIDE_STEP)
    return side > 0 || fits(forward, 0) ? side : -1
  }
  const lanes = [clearOfWalls(false), clearOfWalls(true)] as const
  if (!loopsOnly || Math.min(...lanes) < 0) return lanes
  /** Whether a bank at the lane's edge `forward` moves it, for any class whose lanes one moves. */
  const banked = (forward: boolean) =>
    LANE_CLASSES.some(
      (c) =>
        LANE_CLASS_SPECS[c].loopsOnly && bankOn(c, edge, forward, lanes[forward ? 1 : 0]).share > 1,
    )
  const offBank = (forward: boolean): number => {
    const start = lanes[forward ? 1 : 0]
    let best = start,
      { share: lowest } = bankOn(cls, edge, forward, start)
    // Nothing drives a one-way road's other side.
    if (lowest <= 1 || (oneway === true && !forward)) return start
    const least =
      oneway === true ? 0 : banked(!forward) ? PASSING / 2 : PASSING - lanes[forward ? 0 : 1]
    for (
      let side = start - SIDE_STEP;
      lowest > 1 && side >= Math.max(0, least);
      side -= SIDE_STEP
    ) {
      if (!fits(forward, side)) continue
      const { share } = bankOn(cls, edge, forward, side)
      if (share < lowest) [best, lowest] = [side, share]
    }
    return best
  }
  return [offBank(false), offBank(true)]
}

/** The lanes `fitLanes` gives a run of the traffic edges: each edge's index, and for each lane class in turn its two offsets. */
export interface LaneFits {
  readonly edges: Int32Array
  readonly sides: Float64Array
}

/**
 * Every lane class fitted to an edge in turn, over run `piece` of the `of` equal runs the traffic
 * edges make taken tile by tile (`byTile`): each edge is fitted on its own, so the build shares the
 * runs out between processes (src/tools/bake-pool.ts).
 */
export const fitRun = (piece: number, of: number): LaneFits => {
  const { trafficEdges } = graph,
    order = byTile(trafficEdges.length, (k) => midpointOf(trafficEdges[k]!)),
    at = (n: number) => Math.floor((order.length * n) / of),
    edges = order.slice(at(piece), at(piece + 1)).map((k) => trafficEdges[k]!),
    each = 2 * LANE_CLASSES.length,
    sides = new Float64Array(edges.length * each)
  edges.forEach((edge, n) =>
    LANE_CLASSES.forEach((cls, c) => sides.set(fitLanes(cls, edge), n * each + 2 * c)),
  )
  return { edges, sides }
}

/**
 * Every lane class's lanes for the map file, from `fits`, every run of the traffic edges in any
 * order (`fitRun`): per traffic edge (in `graph.trafficEdges` order) its offset travelled b → a,
 * then a → b, −1 where the class may not drive it or the edge is cut off from the rest of its
 * network (`largestPart`; a class that keeps to loops, from its loops too: `loopsOf`) (`MAP.lanes`).
 */
export const bakeLanes = (fits: ReadonlyArray<LaneFits>): LaneTable => {
  const { trafficEdges } = graph,
    each = 2 * LANE_CLASSES.length
  const sides = perLaneClass(() => new Float64Array(graph.edgeCount * 2).fill(-1))
  for (const fit of fits)
    fit.edges.forEach((edge, n) =>
      LANE_CLASSES.forEach((cls, c) =>
        sides[cls].set(fit.sides.subarray(n * each + 2 * c, n * each + 2 * c + 2), edge * 2),
      ),
    )
  return packLanes(
    perLaneClass((cls) => {
      const part = largestPart(sides[cls]),
        kept = LANE_CLASS_SPECS[cls].loopsOnly ? loopsOf(part) : part
      return trafficEdges.flatMap((edge) => [kept[edge * 2]!, kept[edge * 2 + 1]!])
    }),
  )
}
