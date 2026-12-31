import { Clock } from "@typeonce/ritmo"
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { forwardSpeed, wrapAngle } from "../body.ts"
import { OVERSHOOT, stopAhead, stopFor } from "../bus-stops.ts"
import { GRAVITY, rigFor, RIGS, wheelsAt } from "../chassis.ts"
import { FAUNA } from "../fauna.ts"
import { type HandlingValue, REAL_HANDLING } from "../handling.ts"
import { groundZ, rolledTo } from "../map/ground.ts"
import { graph } from "../map/index.ts"
import { FROZEN_BEYOND, STEP_REACH } from "../map/tiles.ts"
import { type Level, onOneLevel, pitched } from "../one-level.ts"
import { trainCars } from "../rail/bodies.ts"
import { atCrossings, backRoom, busyBoxes, nearTrack, type Occupant } from "../rail/roads.ts"
import {
  allowsClass,
  alongLane,
  cruiseFor,
  distanceToEdge,
  endNode,
  facesForward,
  type Lane,
  laneOf,
  lanePoint,
  laneSide,
  leadsToDeadEnd,
  nextTrafficEdge,
  roadOf,
  trafficIndex,
  walkSide,
} from "../route.ts"
import {
  AirBrake,
  Animal,
  Autopilot,
  CarInput,
  Chassis,
  type ChassisValue,
  Dead,
  Driving,
  Footing,
  Game,
  GameClock,
  Handling,
  Honk,
  LevelCrossings,
  Motion,
  Person,
  Pose,
  type PoseValue,
  Rng,
  Route,
  STEP,
  Time,
  Traffic,
  Train,
  TrainMotion,
  Vehicle,
  Weather,
} from "../schema.ts"
import { airAt, snowAspect } from "../sky/climate.ts"
import { underfoot } from "../sky/underfoot.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { weatherFactor } from "../tyres.ts"
import { LANE_CLASS_SPECS, perLaneClass, VEHICLES, type VehicleModel } from "../vehicles.ts"
import { aimAlong, NEAREST } from "./aim.ts"
import { steerLimit } from "./physics.ts"
import { inReach, playerPose } from "./reach.ts"
import { speedBack, swapped, TURN_REACH, TURN_SPEED, turnFrom, turnStep } from "./turning.ts"

/** Look-ahead along the route: base metres plus seconds of speed. */
const LOOK_BASE = 6
const LOOK_TIME = 0.6
/**
 * Braking cone: base metres plus seconds of speed ahead, bent along the arc the front wheels steer, as wide as the car plus this
 * clearance to either side. Anything whose footprint reaches into it (a car's sideways body as well as its centre) holds the
 * driver back.
 */
const CONE_BASE = 8
const CONE_TIME = 1.2
const CONE_CLEARANCE = 0.15
/**
 * The share of its vehicle's full braking (`brakes.decel`) a driver plans to stop at for what is ahead: the cone reaches as far
 * again as that stop takes, and the speed allowed near it follows its curve. TUNED: the most that stops every model from every
 * cruise speed short of the gap kept, its pedal (0.4 per m/s off the speed wanted) lagging behind the curve; the laden truck,
 * planning at 3.9 m/s², keeps 1.49 m of its 2 m gap from 25 m/s (at 4.5 it touched at 16 m/s). The 0.8 m/s per metre the cone allows
 * stays under the curve up to 2 × decel / 0.64 m out, so nothing changes up to 15 m/s for a Panda, 9.7 for a truck or an Ape;
 * at the trunk road's 25 m/s the cone alone found a stopped car 38 m out, and a truck hit it at 16 m/s, a Panda at 30 m/s at 13.
 */
const FOLLOW = 0.6

/** How far ahead the braking cone reaches, m, at `speed` on a road keeping `grip`, for a vehicle braking at `decel` m/s²: CONE_BASE plus CONE_TIME of speed, plus the stop at FOLLOW of it. */
export const coneRange = (speed: number, grip: number, decel: number): number => {
  const v = Math.max(0, speed)
  return (CONE_BASE + v * CONE_TIME + (v * v) / (2 * FOLLOW * decel)) / grip
}

/** The fastest a driver whose vehicle brakes at `decel` m/s² goes `gap` m short of the GAP it keeps to what is ahead, on a road keeping `grip`: 0.8 m/s per metre, or the curve stopping at FOLLOW of `decel` where that is slower. */
export const followSpeed = (gap: number, grip: number, decel: number): number =>
  Math.max(0, Math.min(gap * 0.8 * grip, Math.sqrt(2 * FOLLOW * decel * grip * Math.max(0, gap))))
/** Backing up with something this close alongside (m, body to body), a driver keeps the wheel straight. */
const ALONGSIDE = 0.6
/** Backing up, a driver stops this far short of anything behind (m, body to body). */
export const BACK_GAP = 0.5
/** Gap kept to whatever is ahead, m. */
const GAP = 2
/** Corner approach: slowest corner speed and the speed allowed per metre before the corner. */
const CORNER_MIN = 3
const CORNER_RAMP = 0.5
/**
 * Slowest a driver aiming short of a drop alone goes for it, m/s. TUNED: at CORNER_MIN cars rounding the ramp at (−575, 752) lost
 * their way on it, stalled, and turning round went over its edge; walls keep CORNER_MIN, as at 5 an Ape met the parapet at
 * (−563, 199) and overturned.
 */
const DROP_MIN = 5
/** Below STUCK_SPEED (m/s) a car counts as stuck until it is faster than MOVING_SPEED again. */
const STUCK_SPEED = 1
const MOVING_SPEED = 2.5
/** Steps stuck before unsticking, and steps reversing then. */
const STUCK_STEPS = Clock.steps(Clock.duration(STEP, 3))
/** Waiting for a person ahead on the road counts as stuck only every this many steps (12 s instead of 3 s): they usually move on. */
const PERSON_PATIENCE = 4
const REVERSE_STEPS = Clock.steps(Clock.duration(STEP, 1.5))
/** Stuck steps after which the driver sounds the horn, once per stuck episode (half-way to unsticking). */
export const HONK_STEPS = Clock.steps(Clock.duration(STEP, 1.5))
/** Heading within this cosine of the lane counts as lined up with it. */
const LINED_UP = 0.7
/** Unstick attempts after which a car always turns round (dead end or not), and after which Populate gives up on it. */
const TURN_TRIES = 2
export const GIVE_UP_TRIES = 4
/**
 * AI drivers keep their sideways acceleration under this (m/s²), or under this share of what would
 * tip their vehicle over (the Ape, the laden truck): they slow for the curve they are steering.
 */
const COMFORT = 3.5
const COMFORT_TIP = 0.45
/**
 * Rolled sideways more than this share of its tipping angle (the Ape ≈ 14°, the laden truck ≈ 16°, a
 * Panda ≈ 26°), a wheel up a bank or the road falling away to one side, a driver brakes, and once
 * stopped holds the handbrake with the wheel straight, rather than tip over; stuck there, it backs off.
 */
const LEANING = 0.5
/** Speed backing up to get unstuck, m/s (negative: reverse). */
const REVERSE_SPEED = -3
/** Within this distance of its edge's end node a car moves on to the next edge, m. */
export const ARRIVE = 4
/** Farther than this from its edge, a car finds the nearest road again, m. */
export const LOST = 12
/** A bus stands at a stop this long, steps: 15 to 20 s, the dice choosing (the realistic-traffic spec). */
const DWELL = [
  Clock.steps(Clock.duration(STEP, 15)),
  Clock.steps(Clock.duration(STEP, 20)),
] as const
/** A car within this of a bus standing at a stop, heading its way and toward it, is queued behind it, m (a level crossing's reach). */
const QUEUE_REACH = 60
/**
 * With another driver queued within this behind it a stuck car does not turn round, m: it would meet the queue head-on. The last
 * one turns first, so a jam comes undone from its tail. TUNED: without it traffic stood still for longer in Gragnola's streets.
 */
const TAIL_REACH = 12
/** Headings within this cosine of each other, or of the way to a bus, count as alike. */
const TOWARD = 0.5

/** Whether `car` is queued behind the vehicle at `front`: within `reach` m, heading its way and toward it. */
const queuedBehind = (front: PoseValue, car: PoseValue, reach: number): boolean => {
  const dx = front.x - car.x,
    dy = front.y - car.y,
    d = Ops.hypot(dx, dy)
  return (
    d < reach &&
    dx * Ops.cos(car.angle) + dy * Ops.sin(car.angle) > TOWARD * d &&
    Ops.cos(front.angle - car.angle) > TOWARD
  )
}

/** Per lane class, the traffic edges its models may drive, for finding the road again. */
const usableByClass = perLaneClass((cls) => trafficIndex.where((e) => allowsClass(e, cls)))

/**
 * The fastest an AI driver takes the curve it steers with `steer` at `speed` (m/s): its sideways acceleration within comfort. The
 * wheels turn as far as the physics turns them under `handling` on ground leaving `weather` of the dry grip; the comfort is the
 * vehicle's real one, scaled by that share too.
 */
export const comfortSpeed = (
  model: VehicleModel,
  steer: number,
  speed: number,
  handling: HandlingValue = REAL_HANDLING,
  weather = 1,
): number => {
  const rig = RIGS[model],
    wheel = Math.abs(steer) * steerLimit(rigFor(model, handling), Math.abs(speed), weather)
  return wheel < 1e-3
    ? Number.MAX_VALUE
    : Math.sqrt(
        (Math.min(COMFORT, COMFORT_TIP * rig.tipping * GRAVITY) * weather * rig.wheelbase) /
          Ops.tan(wheel),
      )
}

/** Whether a vehicle rolls far enough over to fear tipping (a wheel up a bank, down a stream's edge). */
export const leans = (model: VehicleModel, chassis: Pick<ChassisValue, "roll">): boolean =>
  Math.abs(chassis.roll) > LEANING * Ops.atan(RIGS[model].tipping)

/**
 * How far from a driver's middle its path's level is read, m: a car steps within FROZEN_BEYOND of the player, and the host keeps
 * in memory only the tiles within STEP_REACH of the player. Only a truck on the motorway asks farther: at its 30 m/s, the level
 * of what stands up to 115 m past the gap it keeps, about 125 m out (a Panda: 75 m, about 83 m out).
 */
const SIGHT = STEP_REACH - FROZEN_BEYOND

/** Where something meets a driver's path, in the driver's frame (m): see `onPathLevel`. */
interface Meeting {
  readonly front: number
  readonly across: number
  readonly off: number
  readonly wide: number
  readonly circle: number
}

/**
 * Whether something on level `other` (a vehicle's pitched one, a train's rail head, a Footing) in a driver's path is on the
 * driver's level. The driver stands at `at`, its wheels' ground `ground` under its middle. The other's middle is `front` m ahead
 * and `across` m to its left, `off` m from the path's axis (the line ahead or behind, or the arc its wheels steer round (0,
 * `circle`); 0, a line), and it reaches `wide` m toward that axis. Where it reaches into the path (its middle moved toward the
 * axis's nearest point by `wide`, or that point where it reaches across the axis), the ground the driver's wheels come to rolling
 * along the axis to that point and on to there (`rolledTo` over `surface`: the deck it drives, or the road under it, through a
 * sag or over a crest) is on one level with `other` read toward there (`onOneLevel`). Read there, not under the driver's middle,
 * so the car ahead stays in sight through a dip; nor under the other's middle, which may lie off the deck (a train's car passing
 * under it). Where that would read the ground farther than `SIGHT` from the driver's middle, the other is on its level unread,
 * as everything in a cone was before levels were read: it holds the driver back.
 */
export const onPathLevel = (
  at: { readonly x: number; readonly y: number; readonly angle: number; readonly ground: number },
  { front, across, off, wide, circle }: Meeting,
  other: Level,
  surface?: (x: number, y: number, near: number) => number,
): boolean => {
  // The axis's point nearest the other's middle: abeam it on the line, or on the arc toward it from the arc's centre.
  const out = circle === 0 ? 0 : Math.abs(circle) / Ops.hypot(front, across - circle),
    axisFront = circle === 0 ? front : front * out,
    axisAcross = circle === 0 ? 0 : circle + (across - circle) * out,
    pull = off > 0 ? Math.min(1, wide / off) : 0,
    f = front + (axisFront - front) * pull,
    a = across + (axisAcross - across) * pull,
    fx = Ops.cos(at.angle),
    fy = Ops.sin(at.angle)
  // The ground, read only within SIGHT: past it, nothing is read and the other counts as on the level.
  let beyond = false
  const seen = (x: number, y: number, near: number) => {
    if (beyond || Ops.hypot(x - at.x, y - at.y) > SIGHT) {
      beyond = true
      return near
    }
    return surface === undefined ? groundZ(x, y, near, true) : surface(x, y, near)
  }
  // Rolled from the driver's middle along the line, or round the arc a metre's chord at a time (swept by `sweep` round its centre
  // in all), then on to where the other reaches in.
  let level = at.ground,
    pf = 0,
    pa = 0
  const roll = (tf: number, ta: number) => {
    level = rolledTo(
      at.x + fx * pf - fy * pa,
      at.y + fy * pf + fx * pa,
      level,
      at.x + fx * tf - fy * ta,
      at.y + fy * tf + fx * ta,
      seen,
    )
    pf = tf
    pa = ta
  }
  if (circle === 0) roll(axisFront, 0)
  else {
    const sweep = Ops.atan2(circle * axisFront, circle * (circle - axisAcross)),
      chords = Math.ceil(Math.abs(sweep * circle))
    for (let k = 1; k <= chords; k++)
      roll(circle * Ops.sin((sweep * k) / chords), circle * (1 - Ops.cos((sweep * k) / chords)))
  }
  roll(f, a)
  const same = onOneLevel(
    level,
    other,
    { x: at.x + fx * f - fy * a, y: at.y + fy * f + fx * a },
    seen,
  )
  return beyond || same
}

/** Lifted roads: a bridge deck or a tunnel. */
const lifted = (edge: number): boolean =>
  roadOf(edge).bridge === true || roadOf(edge).tunnel === true

/** Whether a car may turn round on `edge`: never on a bridge or in a tunnel, nor on an edge next to one (a circle there leaves the deck), nor beside a railway's track at grade (it would sweep over it). */
export const roomToTurn = (edge: number): boolean =>
  !lifted(edge) &&
  !nearTrack(edge) &&
  [graph.edgeA(edge), graph.edgeB(edge)].every((node) => !graph.edgesAt(node).some(lifted))

/** Throttle (or brake) toward a wanted speed. */
const throttleFor = (want: number, speed: number): number =>
  Math.max(-1, Math.min(1, (want - speed) * 0.4))

/**
 * Past the lane's end, close to its end node (so a car circling a U-turn
 * still moves on), or nearer the next edge than this one (a corner cut short).
 */
const arrived = (
  lane: Lane,
  along: number,
  at: { readonly x: number; readonly y: number },
  edge: number,
  next: number,
): boolean => {
  const end = lanePoint(lane, lane.length, 0)
  return (
    along >= lane.length - 0.5 ||
    Vec2.distanceSquared(end, at) < ARRIVE ** 2 ||
    distanceToEdge(next, at.x, at.y) < distanceToEdge(edge, at.x, at.y)
  )
}

/**
 * AI drivers on graph.trafficEdges: keep right (Route.side), steer at a point
 * ahead along this edge and the next, as far as they can go straight there
 * clear of the walls and drops (aim.ts), slower where that is short, pick the next
 * edge at random at each node, slow for sharp turns and for anything in a cone
 * ahead on their level
 * (people and animals, living or dead, other vehicles and the cars of a
 * train: not what is on a deck over them or a road under them), and back up
 * along the lane after standing still for 3 s, or turn round in as many moves
 * as the road is narrow (turning.ts; sometimes the first time, always from the
 * second on, dead end or not, but the last of a queue first); waiting for a
 * living person or animal, or a train, ahead on the carriageway counts four
 * times slower. Half-way to backing up it honks, once (a Honk event). The cone
 * follows the arc its wheels steer and sees the whole footprint of what stands
 * in it (a car across the road as well as one ahead); backing up, it stops
 * short of what is behind and keeps the wheel straight past what is alongside.
 * On wet or snowy roads it drives slower by the square root of the grip left
 * (as a curve's speed goes), and looks and keeps further ahead by the grip
 * lost. At a level crossing it keeps to the crossing rules (rail/roads.ts):
 * it stops for a box not open, keeps the box and the junction before it
 * clear, and waits patiently while the box is closed for a train. A bus
 * serves its stops (bus-stops.ts): it brakes to stand at the next one ahead,
 * its brakes sighing as it stops (an AirBrake event), waits there 15–20 s and
 * pulls away; the traffic queued behind it waits patiently. A car beyond the
 * player's reach (`inReach`) stands frozen, its driver too.
 */
export const TrafficAI = Game.System(
  "Lunigiana/TrafficAI",
  {
    queries: {
      cars: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          chassis: Game.Query.read(Chassis),
          vehicle: Game.Query.read(Vehicle),
          input: Game.Query.write(CarInput),
          route: Game.Query.write(Route),
          pilot: Game.Query.write(Autopilot),
        },
        with: [Traffic],
      }),
      vehicles: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          vehicle: Game.Query.read(Vehicle),
          chassis: Game.Query.read(Chassis),
        },
      }),
      trains: Game.Query({
        selection: { motion: Game.Query.read(TrainMotion), train: Game.Query.read(Train) },
      }),
      people: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          dead: Game.Query.optional(Dead),
        },
        with: [Person],
        without: [Driving],
      }),
      animals: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          animal: Game.Query.read(Animal),
          footing: Game.Query.read(Footing),
          dead: Game.Query.optional(Dead),
        },
      }),
      player: playerPose(),
    },
    resources: {
      rng: Game.System.writeResource(Rng),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      handling: Game.System.readResource(Handling),
      weather: Game.System.readResource(Weather),
      clock: Game.System.readResource(GameClock),
      crossings: Game.System.thisTick(Game.System.readResource(LevelCrossings)),
    },
    events: {
      honk: Game.System.writeEvent(Honk),
      airBrake: Game.System.writeEvent(AirBrake),
    },
  },
  ({ queries, resources, events }) => {
    const { step } = resources.time.get(),
      handling = resources.handling.get(),
      weather = resources.weather.get(),
      { seconds } = resources.clock.get(),
      under = underfoot(weather, airAt(seconds, weather), snowAspect(seconds))
    const random = Random.draw(resources.rng)
    const states = resources.crossings.get()
    const trains = queries.trains.each().map(({ entity, data }) => ({
      id: entity.id as number,
      motion: data.motion.get(),
      model: data.train.get().model,
    }))
    const busy = busyBoxes(trains)
    // The vehicles as the crossing rules see them (footprints and speeds), and their pitched levels.
    const occupants: ReadonlyArray<Occupant & { readonly level: Level }> = queries.vehicles
      .each()
      .map(({ entity, data }) => {
        const { model } = data.vehicle.get(),
          { length, width } = VEHICLES[model],
          pose = data.pose.get(),
          { vx, vy } = data.motion.get()
        return {
          id: entity.id,
          ...pose,
          long: length / 2,
          wide: width / 2,
          speed: Math.sqrt(vx * vx + vy * vy),
          level: pitched(model, pose, data.chassis.get()),
        }
      })
    const drivers = queries.cars
      .each()
      .map(({ entity, data }) => ({ id: entity.id, pose: data.pose.get() }))
    // Each obstacle's footprint, half its length and half its width (a person or an animal a circle), whether it moves on (the
    // living do, and a train; a body lying dead is waited for no longer than a parked car, not queued behind until it is gone), its
    // level (a vehicle's pitched one, a train's rail head, a person's or an animal's Footing) and whether it is a
    // train's car: an obstacle only to a car on its level.
    const obstacles: ReadonlyArray<{
      readonly id: number
      readonly x: number
      readonly y: number
      readonly angle: number
      readonly long: number
      readonly wide: number
      readonly movesOn: boolean
      readonly level: Level
      readonly train: boolean
    }> = [
      ...occupants.map((o) => ({ ...o, movesOn: false, train: false })),
      ...trainCars(trains).map((car) => ({
        id: car.train,
        x: car.x,
        y: car.y,
        angle: car.angle,
        long: car.length / 2,
        wide: car.width / 2,
        movesOn: true,
        level: car.z,
        train: true,
      })),
      ...queries.people.each().map(({ entity, data }) => {
        const pose = data.pose.get()
        return {
          id: entity.id,
          ...pose,
          long: PERSON_RADIUS,
          wide: PERSON_RADIUS,
          movesOn: !data.dead.present,
          level: data.footing.get().z,
          train: false,
        }
      }),
      // An animal, standing or knocked down in the road, is waited for as a person is: it usually moves on.
      ...queries.animals.each().map(({ entity, data }) => {
        const { species, size } = data.animal.get(),
          r = FAUNA[species].radius * size,
          pose = data.pose.get()
        return {
          id: entity.id,
          ...pose,
          long: r,
          wide: r,
          movesOn: !data.dead.present,
          level: data.footing.get().z,
          train: false,
        }
      }),
    ]
    /** How far `other`'s footprint reaches along a heading of (fx, fy) and across it, m. */
    const reach = (other: (typeof obstacles)[number], fx: number, fy: number) => {
      const along = Math.abs(Ops.cos(other.angle) * fx + Ops.sin(other.angle) * fy),
        across = Math.sqrt(Math.max(0, 1 - along * along))
      return {
        along: along * other.long + across * other.wide,
        across: across * other.long + along * other.wide,
      }
    }
    const player = queries.player.each()[0]?.data.pose.get()
    const busesAtStops = queries.cars
      .each()
      .filter(({ data }) => step < data.pilot.get().leaves)
      .map(({ entity, data }) => ({ id: entity.id, pose: data.pose.get() }))
    for (const { entity, data } of queries.cars.each()) {
      const pose = data.pose.get()
      if (!inReach(pose, player)) continue
      const { model } = data.vehicle.get()
      const spec = VEHICLES[model]
      const speed = forwardSpeed(data.motion.get(), pose.angle)
      // Its wheels' ground under its middle.
      const chassis = data.chassis.get(),
        ground = wheelsAt(spec, chassis)
      let route = data.route.get()
      let pilot = data.pilot.get()
      if (distanceToEdge(route.edge, pose.x, pose.y) > LOST) {
        const edge = usableByClass[spec.laneClass].nearest(pose.x, pose.y)
        const forward = roadOf(edge).oneway === true || facesForward(edge, pose.angle)
        const after = nextTrafficEdge(endNode(edge, forward), edge, model, random)
        route = { edge, forward, side: laneSide({ edge, forward }, model) }
        pilot = { ...pilot, turning: 0, next: after.edge, nextForward: after.forward }
      }
      // Whether it has come to a dead end, its way on the way back.
      let deadEnd = false
      let lane = laneOf(route.edge, route.forward)
      let along = alongLane(lane, pose.x, pose.y)
      for (let hop = 0; hop < 2 && arrived(lane, along, pose, route.edge, pilot.next); hop++) {
        const after = nextTrafficEdge(
          endNode(pilot.next, pilot.nextForward),
          pilot.next,
          model,
          random,
        )
        deadEnd = pilot.next === route.edge
        route = {
          edge: pilot.next,
          forward: pilot.nextForward,
          side: laneSide({ edge: pilot.next, forward: pilot.nextForward }, model),
        }
        pilot = { ...pilot, next: after.edge, nextForward: after.forward }
        lane = laneOf(route.edge, route.forward)
        along = alongLane(lane, pose.x, pose.y)
      }
      // The share of its dry grip the road leaves (wet or snowy): it drives, follows and backs up that much more carefully.
      const grip = weatherFactor(under(pose.x, pose.y, ground), handling.weatherGrip)
      const canTurn = !LANE_CLASS_SPECS[spec.laneClass].loopsOnly && roomToTurn(route.edge)
      const spot = () => ({
        edge: route.edge,
        ground,
        others: obstacles.filter(
          (o) =>
            o.id !== entity.id &&
            Vec2.distance(o, pose) < TURN_REACH + o.long &&
            onOneLevel(ground, o.level, pose),
        ),
        bend:
          Ops.tan(steerLimit(rigFor(model, handling), TURN_SPEED, grip)) / RIGS[model].wheelbase,
      })
      const headingOf = (to: Lane) => Ops.atan2(to.dy, to.dx)
      /** The move it starts turning round to the way of `to` with: 0 where the road has no room for it. */
      const turnTo = (to: Lane, back: boolean) =>
        canTurn ? turnFrom(model, pose, spot(), headingOf(to), back) : 0
      if (deadEnd) pilot = { ...pilot, turning: turnTo(lane, false) }
      if (pilot.turning !== 0) {
        const move = canTurn
          ? turnStep(model, pose, spot(), headingOf(lane), pilot.turning, speed, chassis)
          : undefined
        if (move === undefined) pilot = { ...pilot, turning: 0, stuck: 0 }
        else {
          const stuck =
            Math.abs(speed) < STUCK_SPEED / 2
              ? pilot.stuck + 1
              : Math.abs(speed) > STUCK_SPEED
                ? 0
                : pilot.stuck
          if (stuck === HONK_STEPS && pilot.stuck < HONK_STEPS)
            events.honk.emit({ car: entity.id, model, x: pose.x, y: pose.y })
          data.input.set(move.input)
          data.route.set(route)
          // On to the next move at this one's end, or where it gets nowhere; with no way on, or held up for long, it backs out of it.
          data.pilot.set(
            move.shut || stuck >= STUCK_STEPS
              ? {
                  ...pilot,
                  stuck: 0,
                  tries: pilot.tries + 1,
                  turning: 0,
                  reverseUntil: step + REVERSE_STEPS,
                }
              : {
                  ...pilot,
                  stuck,
                  turning:
                    move.over || stuck === HONK_STEPS ? swapped(pilot.turning) : pilot.turning,
                },
          )
          continue
        }
      }
      const next = laneOf(pilot.next, pilot.nextForward)
      const ahead = Math.max(0, along) + LOOK_BASE + Math.max(0, speed) * LOOK_TIME
      const nextSide = laneSide({ edge: pilot.next, forward: pilot.nextForward }, model),
        onLane = (at: number) =>
          at <= lane.length
            ? lanePoint(lane, at, route.side)
            : lanePoint(next, Math.min(next.length, at - lane.length), nextSide)
      // As far ahead as it can go straight there: short of a bend with a wall or a drop on its inside.
      const from = Math.max(0, along),
        { at: aim, walled } = aimAlong(pose, ground, spec.width / 2, along, ahead, onLane),
        target = onLane(aim)
      const error = wrapAngle(Ops.atan2(target.y - pose.y, target.x - pose.x) - pose.angle)
      const steer = Math.max(-1, Math.min(1, error * 2.5))
      const fx = Ops.cos(pose.angle),
        fy = Ops.sin(pose.angle)
      const driver = { ...pose, ground },
        onPath = (
          other: Level,
          front: number,
          across: number,
          off: number,
          wide: number,
          circle = 0,
        ) => onPathLevel(driver, { front, across, off, wide, circle }, other)

      if (step < pilot.reverseUntil) {
        // Backing up, the tail aims at a point behind on the lane (steering works mirrored in reverse). With anything close behind the
        // tail (the car queued there, a person) it stops instead of backing into it; with anything alongside it backs straight, so the
        // swinging nose does not sweep into it.
        const behind = lanePoint(lane, along - LOOK_BASE, route.side)
        const tail = wrapAngle(
          Ops.atan2(behind.y - pose.y, behind.x - pose.x) - pose.angle - Math.PI,
        )
        let back = REVERSE_SPEED,
          beside = false
        for (const other of obstacles) {
          if (other.id === entity.id) continue
          const rx = other.x - pose.x,
            ry = other.y - pose.y,
            front = rx * fx + ry * fy,
            extent = reach(other, fx, fy)
          const across = ry * fx - rx * fy,
            clear = Math.abs(across) - extent.across - spec.width / 2
          // Behind the tail: slower the nearer it is, as when following forward, stopping `BACK_GAP` short of it. Its level is asked
          // only of what would slow it or keep its wheel straight, as going forward, so nothing far behind reads the ground.
          const slower = -Math.max(
              0,
              (-front - extent.along - spec.length / 2 - BACK_GAP) * 0.8 * grip,
            ),
            behind = front < 0 && clear < CONE_CLEARANCE && slower > back,
            alongside = Math.abs(front) < spec.length / 2 + extent.along && clear < ALONGSIDE
          if (
            (!behind && !alongside) ||
            !onPath(other.level, front, across, Math.abs(across), extent.across)
          )
            continue
          if (behind) back = slower
          if (alongside) beside = true
        }
        // Never back onto a line's track at a level crossing that is not open (stuck in the queue past one it has cleared).
        const room = backRoom(
          { x: pose.x, y: pose.y, angle: pose.angle, length: spec.length, width: spec.width },
          states,
        )
        back = Math.max(back, -Math.max(0, room * 0.8 * grip))
        // Nor off the road's edge, which may bend away behind it.
        const curve = Ops.tan(chassis.steer) / RIGS[model].wheelbase
        back = Math.max(
          back,
          -speedBack(model, pose, { edge: route.edge, ground, others: [] }, curve),
        )
        const held = back > -0.5 && Math.abs(speed) < 0.5
        data.input.set(
          held
            ? { throttle: 0, steer: 0, handbrake: true }
            : {
                throttle: throttleFor(back, speed),
                steer: beside ? 0 : Math.max(-1, Math.min(1, -tail * 2.5)),
                handbrake: false,
              },
        )
        data.route.set(route)
        data.pilot.set(pilot)
        continue
      }

      const cruise = cruiseFor(roadOf(route.edge), model)
      const sharp = (1 - (lane.dx * next.dx + lane.dy * next.dy)) / 2
      let want = Math.min(
        cruise,
        Math.max(CORNER_MIN, cruise * (1 - 1.2 * sharp)) +
          CORNER_RAMP * Math.max(0, lane.length - along),
      )
      // Pointing away from the target (turning round, a corner gone wide): corner speed, for the tightest circle.
      want = Math.min(want, CORNER_MIN + (cruise - CORNER_MIN) * Math.max(0, Ops.cos(error)))
      // Aiming short of a wall or a drop: no faster than the way it sees, or it slides wide of its aim into the wall or over the drop.
      if (aim < ahead)
        want = Math.min(
          want,
          Math.max(walled ? CORNER_MIN : DROP_MIN, (aim - from - NEAREST) / LOOK_TIME),
        )
      // Wet or snowy road: slower by the square root of the grip left, as the speed a curve allows goes.
      want = Math.min(want * Math.sqrt(grip), comfortSpeed(model, steer, speed, handling, grip))
      const range = coneRange(speed, grip, spec.brakes.decel)
      // The path the front wheels steer: a circle of radius `radius` m, its centre to the left (+) or right; nearly straight, a line (0).
      const bend = Ops.tan(chassis.steer) / RIGS[model].wheelbase,
        radius = Math.abs(bend) < 1e-3 ? 0 : 1 / bend
      // The carriageway or its verge, where walkers keep (`walkSide`).
      const inWay = (edge: number, p: { readonly x: number; readonly y: number }) =>
        distanceToEdge(edge, p.x, p.y) <
        Math.max(roadOf(edge).w / 2, walkSide(roadOf(edge))) + PERSON_RADIUS
      const onRoad = (p: { readonly x: number; readonly y: number }) =>
        inWay(route.edge, p) || inWay(pilot.next, p)
      // Whether the nearest thing held back for is a living person or animal in the way (ahead of the bumper, on the carriageway or
      // its verge), or a train across it, which moves on.
      let forPerson = false
      for (const other of obstacles) {
        if (other.id === entity.id) continue
        const rx = other.x - pose.x,
          ry = other.y - pose.y
        const front = rx * fx + ry * fy,
          extent = reach(other, fx, fy)
        if (front <= 0 || front > range + extent.along) continue
        const across = ry * fx - rx * fy,
          off =
            radius === 0
              ? Math.abs(across)
              : Math.abs(Ops.hypot(front, across - radius) - Math.abs(radius))
        if (off - extent.across >= spec.width / 2 + CONE_CLEARANCE) continue
        // A bent cone reaches `range` round its arc, as the path its axis is: what stands by the circle's far side, a few metres
        // ahead along the heading but up to 2 km across, lies half a turn round it (and its level would be read all the way there).
        if (
          radius !== 0 &&
          Math.abs(radius * Ops.atan2(radius * front, radius * (radius - across))) >
            range + extent.along
        )
          continue
        const limit = followSpeed(
          front - spec.length / 2 - extent.along - GAP,
          grip,
          spec.brakes.decel,
        )
        if (limit < want && onPath(other.level, front, across, off, extent.across, radius))
          [want, forPerson] = [
            limit,
            other.movesOn && front > spec.length / 2 && (other.train || onRoad(other)),
          ]
      }
      // The level crossings: a stop for a box not open, or to keep one or the junction before it clear; patience at a closed one.
      const was = data.input.get()
      const crossing = atCrossings(
        {
          id: entity.id,
          x: pose.x,
          y: pose.y,
          angle: pose.angle,
          speed,
          length: spec.length,
          width: spec.width,
          side: route.side,
          route,
          next: { edge: pilot.next, forward: pilot.nextForward },
          lane,
          along,
          grip,
          braking: was.throttle < 0 || was.handbrake,
        },
        occupants,
        states,
        busy,
        step,
      )
      want = Math.min(want, crossing.limit)
      let dwells = step < pilot.leaves
      const { stop, served } =
        spec.kind !== "bus" || dwells
          ? { stop: undefined, served: pilot.stop }
          : stopFor(
              stopAhead(route, { edge: pilot.next, forward: pilot.nextForward }, along, range),
              pilot.stop,
            )
      if (served !== pilot.stop) pilot = { ...pilot, stop: served }
      if (stop !== undefined && Math.abs(stop.gap) <= OVERSHOOT && Math.abs(speed) < 0.5) {
        const wait = DWELL[0] + Math.round(random.next() * (DWELL[1] - DWELL[0]))
        pilot = { ...pilot, stop: stop.id, leaves: step + wait }
        events.airBrake.emit({ car: entity.id, x: pose.x, y: pose.y })
        dwells = true
      } else if (stop !== undefined)
        want = Math.min(want, followSpeed(stop.gap, grip, spec.brakes.decel))
      if (dwells) want = 0
      const queued = busesAtStops.some(
        (bus) => bus.id !== entity.id && queuedBehind(bus.pose, pose, QUEUE_REACH),
      )

      const holding = want < 0.5 && Math.abs(speed) < 0.5,
        slow = Math.abs(speed) < 0.5
      data.input.set(
        leans(model, chassis)
          ? { throttle: slow ? 0 : throttleFor(0, speed), steer: slow ? 0 : steer, handbrake: slow }
          : holding
            ? { throttle: 0, steer, handbrake: true }
            : { throttle: throttleFor(want, speed), steer, handbrake: false },
      )

      // Stopped (or grinding along a wall) counts up, waiting for a living person or animal (or a train) in the way only every
      // PERSON_PATIENCE steps, and not at all waiting at a closed level crossing, at a stop or behind a bus there; only real
      // progress resets it.
      const counts =
        !crossing.patient && !dwells && !queued && (!forPerson || step % PERSON_PATIENCE === 0)
      const stuck =
        Math.abs(speed) < STUCK_SPEED
          ? pilot.stuck + (counts ? 1 : 0)
          : Math.abs(speed) > MOVING_SPEED
            ? 0
            : pilot.stuck
      if (stuck >= HONK_STEPS && pilot.stuck < HONK_STEPS)
        events.honk.emit({ car: entity.id, model, x: pose.x, y: pose.y })
      if (stuck < STUCK_STEPS) pilot = { ...pilot, stuck }
      else {
        pilot = { ...pilot, stuck: 0, tries: pilot.tries + 1 }
        const back = { edge: route.edge, forward: !route.forward },
          facing = lane.dx * fx + lane.dy * fy
        // Lined up with its lane, and the last of its queue, it may turn back, never on a oneway road; askew, or half-way round, it
        // comes round to its lane.
        const turns =
          roadOf(route.edge).oneway !== true &&
          facing > LINED_UP &&
          !drivers.some((o) => o.id !== entity.id && queuedBehind(pose, o.pose, TAIL_REACH)) &&
          (pilot.tries >= TURN_TRIES || (!leadsToDeadEnd(back, model) && random.next() < 0.5))
        const move =
          facing < LINED_UP
            ? turnTo(lane, true)
            : turns
              ? turnTo(laneOf(back.edge, back.forward), true)
              : 0
        pilot =
          move === 0
            ? { ...pilot, reverseUntil: step + REVERSE_STEPS }
            : { ...pilot, turning: move }
        if (move !== 0 && turns) {
          route = { ...route, forward: back.forward, side: laneSide(back, model) }
          const after = nextTrafficEdge(
            endNode(route.edge, route.forward),
            route.edge,
            model,
            random,
          )
          pilot = { ...pilot, next: after.edge, nextForward: after.forward }
        }
      }
      data.route.set(route)
      data.pilot.set(pilot)
    }
  },
)
