/**
 * Turning round in the road: forward at full lock to its edge, back at the opposite lock, and forward again, as many moves as the
 * carriageway is narrow, one where the turning circle fits. Swept round at full lock whatever was there, a stuck car dropped its
 * wheels off the road's edge and overturned.
 *
 * @module systems/turning
 */
import { Ops } from "@typeonce/ritmo-math"

import { carCircles, carRadius, wallsAlong } from "../body.ts"
import { type Rig, RIGS } from "../chassis.ts"
import { distanceToSegment } from "../collide.ts"
import { groundZ } from "../map/ground.ts"
import { graph } from "../map/index.ts"
import { nearTrack } from "../rail/roads.ts"
import { distanceToEdge, roadOf, trafficIndex } from "../route.ts"
import type { AutopilotValue, ChassisValue, PoseValue } from "../schema.ts"
import type { VehicleModel } from "../vehicles.ts"

/** A driver's move while it turns round: 0, none; ±1 forward, ±2 backing up, + turning left, − right. */
type Move = AutopilotValue["turning"]
/** The way a move turns the heading: 1 left, −1 right. */
const sideOf = (move: Move): 1 | -1 => (move > 0 ? 1 : -1)
/** The way a move goes: 1 forward, −1 back. */
const gearOf = (move: Move): 1 | -1 => (Math.abs(move) === 2 ? -1 : 1)

/** How far inside the carriageway's edge the wheels stay, m. TUNED: a move ends up to 0.15 m past where it means to. */
const KEEP = 0.2
/** The width past its wheelbase a vehicle needs to turn round in, m: on a narrower road its wheels take the verge by the difference, where it is level. TUNED. */
const NEEDS = 1.4
/** The room a body keeps to a wall and to another body, m. */
const ROOM = 0.15
/** The most the ground under a wheel may stand over or under the ground under the body's middle, m. */
const STEP = 0.4
/** Backing up onto a verge, a wheel keeps this far from where the ground falls away or rises, m. TUNED: at the drop at (−2225, 3625) a Panda let to the brink itself slid over it. */
const BRINK = 0.4
/** How finely a move is followed, m, over its first metre and after it. */
const FINE = 0.1
const COARSE = 0.25
/** Within this of its lane's heading a driver has come round, rad: its lane's own aim brings it in from there. */
const NEARLY = 0.6
/** How far back a planned move goes at most, m, and how far a driver looks along the move it is on, and behind it backing up along its lane: past where it can stop from TURN_SPEED. */
const BACK = 3
const LOOK = 1.6
const BEHIND = 2
/** The most moves a driver takes to turn round: where it would take more, it does not turn there. */
const MOVES = 9
/** The most any point of a body moves for each metre its rear axle rolls at full lock: what stands farther off is not in a move's way. */
const SWING = 3
/** A move shorter than this gets nowhere, m. */
const SHORTEST = 0.3
/** Walls and bodies within this of a vehicle's middle, and roads whose middles lie within NEAR of it, may bound its moves, m. */
export const TURN_REACH = 12
const NEAR = 20

/** The fastest a driver goes on a move, m/s, and the braking it plans to stop with at its end, m/s². TUNED. */
export const TURN_SPEED = 2
const BRAKE = 1.5
/** A driver stops a move this far short of its room's end, m, and starts the next one below this speed, m/s. */
const SHORT = 0.15
const STILL = 0.3
/** The slowest it goes on a move with room left, m/s, and its pedal per m/s off the speed wanted: at 0.4, as on the road, a Panda stalled across a street 12% steep, and a van backing up a slope at CRAWL. TUNED. */
const CRAWL = 0.7
const PEDAL = 1.5
/** Its pedal while the wheels swing over, the handbrake on: with none, a standing vehicle is held as it is, its wheels too. */
const SWING_PEDAL = 0.01

/** Lifted roads: a bridge deck or a tunnel. */
const lifted = (edge: number): boolean =>
  roadOf(edge).bridge === true || roadOf(edge).tunnel === true

/** Whether a car may turn round on `edge`: never on a bridge or in a tunnel, nor on an edge next to one (a circle there leaves the deck), nor beside a railway's track at grade (it would sweep over it). */
export const roomToTurn = (edge: number): boolean =>
  !lifted(edge) &&
  !nearTrack(edge) &&
  [graph.edgeA(edge), graph.edgeB(edge)].every((node) => !graph.edgesAt(node).some(lifted))

/** What a move keeps clear of: a body `long` m to either end and `wide` m to either side of its middle. */
interface Body extends PoseValue {
  readonly long: number
  readonly wide: number
}

/** Where a vehicle turns round: the edge it is on, its wheels' ground (m a.s.l.), what stands round it on its level, and the curve its rear axle follows at full lock (1/m). */
export interface Spot {
  readonly edge: number
  readonly ground: number
  readonly others: ReadonlyArray<Body>
  readonly bend: number
}

/** Where the wheels of a vehicle on `rig` stand at `at`, or the ground `past` m beyond each one's corner. */
const wheelsOf = (rig: Rig, at: PoseValue, past = 0) => {
  const c = Ops.cos(at.angle),
    s = Ops.sin(at.angle)
  return rig.wheels.map(({ at: { f: front, l: left } }) => {
    const f = front + Math.sign(front) * past,
      l = left + Math.sign(left) * past
    return { x: at.x + f * c - l * s, y: at.y + f * s + l * c }
  })
}

/**
 * Whether the wheels of a `model` standing at a pose near `from` are where they may be: on level ground, on the carriageway of
 * `edge` or of a road by it, KEEP inside its edge, or, on the `verge` too, where the ground is level BRINK past the wheel as well.
 * A wheel off the carriageway or on a slope at `from` may stay as far out; let on the verge, a vehicle with one already down a drop
 * may go anywhere: the way out of a ditch is not level.
 */
const wheelsFit = (
  model: VehicleModel,
  from: PoseValue,
  { edge, ground }: Pick<Spot, "edge" | "ground">,
  verge: boolean,
): ((at: PoseValue) => boolean) => {
  const rig = RIGS[model],
    limit = Math.max(-KEEP, (rig.wheelbase + NEEDS - roadOf(edge).w) / 2),
    roads = [edge, ...trafficIndex.around(from.x, from.y, [0, NEAR])]
  type Wheel = ReturnType<typeof wheelsOf>[number]
  /** How far a wheel stands outside the carriageway of `road`, m (negative: inside), and how far the ground there is from `level`. */
  const off = (road: number, { x, y }: Wheel) => distanceToEdge(road, x, y) - roadOf(road).w / 2
  const step = ({ x, y }: Wheel, level: number) => Math.abs(groundZ(x, y, level) - level)
  const level = groundZ(from.x, from.y, ground),
    most = wheelsOf(rig, from).map((wheel) => ({
      off: Math.max(limit, Math.min(...roads.map((road) => off(road, wheel)))) + 1e-3,
      step: Math.max(STEP, step(wheel, level)) + 1e-3,
    }))
  if (verge && most.some((wheel) => wheel.step > STEP + 1e-3)) return () => true
  return (at) => {
    const under = groundZ(at.x, at.y, ground),
      beyond = verge ? wheelsOf(rig, at, BRINK) : []
    return wheelsOf(rig, at).every(
      (wheel, i) =>
        step(wheel, under) <= most[i]!.step &&
        (roads.some((road) => off(road, wheel) <= most[i]!.off) ||
          (verge && step(beyond[i]!, under) <= STEP)),
    )
  }
}

/**
 * Whether the body of a `model` standing at a pose near `from` keeps ROOM to the walls and the bodies round it, or, nearer to one
 * at `from`, comes no nearer. It holds for poses up to `look` m on.
 */
const bodyFits = (
  model: VehicleModel,
  from: PoseValue,
  { ground, others }: Pick<Spot, "ground" | "others">,
  look: number,
): ((at: PoseValue) => boolean) => {
  const r = carRadius(model)
  // Each as the capsule its circles sweep: its axis, and how far its side lies from it.
  const near = [
    ...wallsAlong("traffic", from.x, from.y, 0, 0, TURN_REACH, ground).map((w) => ({
      ...w,
      wide: 0,
    })),
    ...others.map(({ x, y, angle, long, wide }) => {
      const dx = Ops.cos(angle) * (long - wide),
        dy = Ops.sin(angle) * (long - wide)
      return { ax: x - dx, ay: y - dy, bx: x + dx, by: y + dy, wide }
    }),
  ]
  const gaps = (at: PoseValue, solids: typeof near) => {
    const circles = carCircles(model, at.angle)
    return solids.map(({ ax, ay, bx, by, wide }) =>
      Math.min(
        ...circles.map((o) => distanceToSegment(ax, ay, bx, by, at.x + o.x, at.y + o.y) - r - wide),
      ),
    )
  }
  const apart = gaps(from, near),
    solids = near.filter((_, i) => apart[i]! <= ROOM + SWING * look),
    least = gaps(from, solids).map((gap) => Math.min(ROOM, gap) - 1e-3)
  return (at) => gaps(at, solids).every((gap, i) => gap >= least[i]!)
}

/** Whether a `model` standing at a pose near `from`, up to `look` m on, is where it may be turning round: its wheels and its body. */
const boundsAt = (
  model: VehicleModel,
  from: PoseValue,
  spot: Omit<Spot, "bend">,
  look = Infinity,
): ((at: PoseValue) => boolean) => {
  const wheels = wheelsFit(model, from, spot, false),
    body = bodyFits(model, from, spot, look)
  return (at) => wheels(at) && body(at)
}

/** Where a vehicle on `rig` at `at` is `way` m on (negative: back), its rear axle following a curve of `bend` (1/m, + left). */
const rolled = ({ rear }: Rig, at: PoseValue, way: number, bend: number): PoseValue => {
  const angle = at.angle + bend * way,
    mid = at.angle + (bend * way) / 2
  return {
    x: at.x + rear * (Ops.cos(angle) - Ops.cos(at.angle)) + way * Ops.cos(mid),
    y: at.y + rear * (Ops.sin(angle) - Ops.sin(at.angle)) + way * Ops.sin(mid),
    angle,
  }
}

/** How far a `model` gets from `at` within `fits`, m, up to `far` (negative: back) on a curve of `bend` (1/m, + left), and where it is then. */
const follow = (
  model: VehicleModel,
  at: PoseValue,
  fits: (at: PoseValue) => boolean,
  far: number,
  bend: number,
): { readonly room: number; readonly at: PoseValue } => {
  let room = 0,
    last = at
  while (room < Math.abs(far)) {
    const next = Math.min(Math.abs(far), room + (room < 1 ? FINE : COARSE)),
      pose = rolled(RIGS[model], at, Math.sign(far) * next, bend)
    if (!fits(pose)) break
    room = next
    last = pose
  }
  return { room, at: last }
}

/** How far round a vehicle still has to turn to `side`, rad, from heading `angle` to `to`: 0 once it is past it (or nearer round to the other side). */
const leftToTurn = (angle: number, to: number, side: 1 | -1): number => {
  const whole = 2 * Math.PI,
    left = ((((to - angle) * side) % whole) + whole) % whole
  return left > 1.3 * Math.PI ? 0 : left
}

/** How far a `model` at `at` gets on `move` toward heading `to` within `fits`, m, up to `look`, where it is then, and whether the way is `clear` to there or to that heading. */
const onMove = (
  model: VehicleModel,
  at: PoseValue,
  fits: (at: PoseValue) => boolean,
  move: Move,
  bend: number,
  to: number,
  look: number,
) => {
  const side = sideOf(move),
    gear = gearOf(move),
    far = Math.min(look, leftToTurn(at.angle, to, side) / bend),
    way = follow(model, at, fits, gear * far, gear * side * bend)
  return { ...way, clear: way.room >= far }
}

/**
 * The move a `model` standing at `at` in `spot` starts turning round to heading `to` with, the way round of fewer moves (left on a
 * tie), the first one backing up when `back`: 0 where it cannot in MOVES.
 */
export const turnFrom = (
  model: VehicleModel,
  at: PoseValue,
  spot: Spot,
  to: number,
  back: boolean,
): Move => {
  const fits = boundsAt(model, at, spot)
  const moves = (start: Move): number => {
    if (leftToTurn(at.angle, to, sideOf(start)) === 0) return Infinity
    let move = start,
      pose = at,
      short = 0
    for (let n = 1; n <= MOVES; n++) {
      const forward = gearOf(move) === 1,
        way = onMove(model, pose, fits, move, spot.bend, to, forward ? Infinity : BACK)
      if (forward && leftToTurn(way.at.angle, to, sideOf(move)) <= NEARLY) return n
      short = way.room < SHORTEST ? short + 1 : 0
      if (short === 2) break
      pose = way.at
      move = swapped(move)
    }
    return Infinity
  }
  const left: Move = back ? 2 : 1,
    right: Move = back ? -2 : -1,
    a = moves(left),
    b = moves(right)
  return Math.min(a, b) === Infinity ? 0 : a <= b ? left : right
}

/** The move after `move`: the other gear, turning the same way. */
export const swapped = (move: Move): Move =>
  gearOf(move) === -1 ? sideOf(move) : ((2 * move) as Move)

/** The pedal of a driver on a move or backing up toward a wanted speed, m/s (negative: back). */
export const movePedal = (want: number, speed: number): number =>
  Math.max(-1, Math.min(1, (want - speed) * PEDAL))

/** The fastest a driver goes with `room` m left on its move, m/s. */
const roomSpeed = (room: number): number =>
  room <= SHORT ? 0 : Math.max(CRAWL, Math.min(TURN_SPEED, Math.sqrt(2 * BRAKE * (room - SHORT))))

/** The fastest a `model` at `at` backs up, its rear axle following a curve of `bend` (1/m, + left), m/s: any speed with BEHIND m clear, slowing to a stop short of where a wheel would come to a drop. Neither a level verge nor a wall stops it: a car grazing one could not back away from what holds it up. */
export const speedBack = (
  model: VehicleModel,
  at: PoseValue,
  spot: Pick<Spot, "edge" | "ground">,
  bend: number,
): number => {
  const { room } = follow(model, at, wheelsFit(model, at, spot, true), -BEHIND, bend)
  return room < BEHIND ? roomSpeed(room) : Infinity
}

/**
 * A `model`'s step on `move`, turning round to heading `to`: its controls, whether the move is `over` (it stands at its room's
 * end) and the way `shut` (with no room for the next one either); undefined once it has come round, within NEARLY going forward or
 * at the end of a move back, from where it drives on to its lane. The wheels swing over before it moves off.
 */
export const turnStep = (
  model: VehicleModel,
  at: PoseValue,
  spot: Spot,
  to: number,
  move: Move,
  speed: number,
  { steer: wheel }: Pick<ChassisValue, "steer">,
) => {
  const gear = gearOf(move),
    round = leftToTurn(at.angle, to, sideOf(move)) <= NEARLY
  if (round && gear === 1) return undefined
  const fits = boundsAt(model, at, spot, LOOK),
    way = onMove(model, at, fits, move, spot.bend, to, LOOK),
    want = gear * (gear === 1 && way.clear ? TURN_SPEED : roomSpeed(way.room)),
    over = want === 0 && Math.abs(speed) < STILL
  if (round && over) return undefined
  const steer = gear * sideOf(move),
    held = want === 0 && Math.abs(speed) < 0.5,
    swings = wheel * steer < 0.1
  return {
    over,
    shut: over && roomSpeed(onMove(model, at, fits, swapped(move), spot.bend, to, LOOK).room) === 0,
    input: {
      throttle: held ? 0 : swings ? gear * SWING_PEDAL : movePedal(want, speed),
      steer,
      handbrake: held || swings,
    },
  }
}
