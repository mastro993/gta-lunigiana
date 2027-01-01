import { Clock } from "@typeonce/ritmo"
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { clearOf, crossesAny, walkBy, wallsAlong, wrapAngle } from "../body.ts"
import type { Breach } from "../breaches.ts"
import type { Segment } from "../map/index.ts"
import { WALL } from "../map/wall-list.ts"
import { meleeVelocity } from "../melee.ts"
import { MEAN_HEIGHT } from "../population/looks.ts"
import { towardStairs } from "../rail/platforms.ts"
import {
  alongLane,
  byRailing,
  endNode,
  inFile,
  insideRailing,
  type Lane,
  laneOf,
  lanePoint,
  nextWalkEdge,
  roadOf,
  walkPoint,
  walkSide,
} from "../route.ts"
import {
  CombatMove,
  Dead,
  BodyDrag,
  Down,
  Follows,
  Footing,
  Game,
  Grudge,
  InWater,
  type Look,
  Motion,
  Passenger,
  Pedestrian,
  type PedestrianValue,
  Person,
  Player,
  Pose,
  type PoseValue,
  Rivers,
  Rng,
  Route,
  type RouteValue,
  STEP,
  Time,
  Breaches,
} from "../schema.ts"
import { PERSON_RADIUS } from "../tuning.ts"
import { FLOW, specificDischarge } from "../water/flow.ts"
import { waterUnder, walkDry } from "../water/rivers.ts"
import { outOfDepth, STROKE, waterVelocity } from "../water/swim.ts"
import { slide } from "./foot.ts"
import { personBuild } from "./water.ts"

/**
 * Comfortable walking pace by age group, men then women, m/s: Bohannon & Andrews 2011 ("Normal walking speed: a descriptive
 * meta-analysis", Physiotherapy 97(3), 23,111 people) measured 1.36–1.43 for men and 1.31–1.39 for women from their 20s to
 * their 50s, and 1.34/1.24 in their 60s, 1.26/1.13 in their 70s. A child's own pace is an estimate: children walk at a grown-up's
 * side, and keep it only when left alone.
 */
const WALK_PACE = { kid: [1.2, 1.2], adult: [1.4, 1.35], elder: [1.25, 1.15] } as const
/** A taller person strides longer: the pace scales with height over its group's mean, within this share either way. */
const HEIGHT_SPREAD = 0.1
/** Running pace by age group, m/s (TUNED): a grown-up's flight, a child's run, an elder's hurry. */
const RUN_PACE = { kid: 3.5, adult: 4.5, elder: 2.5 } as const

/** A person's walking and running pace, m/s. */
export const paceOf = (look: Look): { readonly walk: number; readonly run: number } => {
  const sex = look.female ? 1 : 0
  const scale = Math.min(
    1 + HEIGHT_SPREAD,
    Math.max(1 - HEIGHT_SPREAD, look.height / MEAN_HEIGHT[look.age][sex]),
  )
  return { walk: WALK_PACE[look.age][sex] * scale, run: RUN_PACE[look.age] * scale }
}

/** How long a scared pedestrian runs. */
export const FLEE_TIME = Clock.duration(STEP, 4)
/** Walkers aim this far ahead along their lane, m. */
const LOOK = 1.5
/** Making less than this share of the wanted speed along its way counts as blocked. */
const PROGRESS = 0.5
/** Every this long blocked, a walker tries the other verge, then turns back. */
const BLOCKED_STEPS = Clock.steps(Clock.duration(STEP, 0.5))
/** Blocked this long, a walker out of sight is despawned (Populate). */
export const GIVE_UP_STEPS = Clock.steps(Clock.duration(STEP, 5))
/** Someone who stops to talk or watch slows at this rate, m/s² (TUNED: about half a second from a walk). */
const STOP = 3
/**
 * A person changes velocity at most this fast, m/s² (estimate: an untrained adult starts into a 4.5 m/s run in about 1.3 s), so
 * someone startled by a car needs time to get out of its way.
 */
export const ACCEL = 3.5
/** Turning on the spot to face something, rad/s (TUNED: a half turn in about half a second). */
const TURN = 6
/** Moving slower than this (m/s), a person faces what it attends to rather than where it drifts. */
const STILL = 0.3
/**
 * Gatherers stand from GATHER_NEAR to GATHER_NEAR + GATHER_SPREAD m from the victim, each at its own distance, so a crowd
 * forms a loose ring; a child stays close, KID_BESIDE m. Within ARRIVED m of its spot a gatherer stands.
 */
const GATHER_NEAR = 2
const GATHER_SPREAD = 0.8
const KID_BESIDE = 1
const ARRIVED = 0.1
/** A follower closes on its place beside the leader at this rate (1/s, TUNED), up to its running pace. */
const FOLLOW_GAIN = 2
/** Farther than this from its place (m), a follower heads for the leader itself, whose path is walkable, not a spot past a wall. */
const CATCH_UP = 3

/** The same verge of `route`, travelled the other way. */
const turnBack = (route: RouteValue): RouteValue => ({
  ...route,
  forward: !route.forward,
  side: -route.side,
})

/** `route` turned, if need be, so that it leads from `at` away from `threat` (keeping to the same verge). */
export const runFrom = (route: RouteValue, at: Vec2.Vec2, threat: Vec2.Vec2): RouteValue => {
  const lane = laneOf(route.edge, route.forward)
  return lane.dx * (threat.x - at.x) + lane.dy * (threat.y - at.y) > 0 ? turnBack(route) : route
}

/** Where a follower walks: `side` m to the right of `leader` and `back` m behind it, in the leader's heading frame. */
export const placeBeside = (leader: PoseValue, side: number, back: number): Vec2.Vec2 => {
  const fx = Ops.cos(leader.angle),
    fy = Ops.sin(leader.angle)
  return { x: leader.x + side * fy - back * fx, y: leader.y - side * fx - back * fy }
}

/** How far down `lane` someone `along` m down it aims: LOOK m on, kept within the lane and short of `most` m along it. */
const aimFrom = (lane: Lane, along: number, most = lane.length): number =>
  Math.max(0, Math.min(lane.length, most, along + LOOK))

/** How much of its verge's distance off the middle a walker keeps, tried in turn: the most that leaves the way ahead clear. */
const VERGE_SHARES = [1, 0.5, 0] as const
/** A walker's way is tried every this far for the walls beside it, m: under its own radius, so no wall falls between two tries. */
const WAY_STEP = 0.25
/** How far short of a bridge someone goes back at most to get round its railing's end, m. */
const ROUND = 2
/** A walker sliding along a wall stands this much nearer it than its radius at most, m. */
const TOUCHING = 0.05

/** How near the line of a bridge's railing a walker's way goes, m: clear of the railing as drawn (0.35 m thick). */
const RAIL_GAP = 0.2

/**
 * The railings within `reach` m of (x, y) on the level of someone standing at `z` (m a.s.l.), for a walker on `edge`: the parapets,
 * which the map holds as walls for the cars alone, each at its deck's level, open where a road joins on the deck. They stop nobody
 * on foot, who may climb one, but nobody walks through one by choice.
 */
const railingsNear = (
  edge: number,
  { x, y }: Vec2.Vec2,
  reach: number,
  z: number | undefined,
): ReadonlyArray<Segment> =>
  byRailing(edge)
    ? wallsAlong("drive", x, y, 0, 0, reach, z).filter(
        ({ level, flags }) => level !== undefined && (flags & WALL.walk) === 0,
      )
    : []

/** Whether a person walks straight from `from` toward `to` between `walls`, `radius` m clear of them, LOOK m on or to `to` when nearer. */
const fits = (
  walls: ReadonlyArray<Segment>,
  from: Vec2.Vec2,
  to: Vec2.Vec2,
  radius = PERSON_RADIUS,
): boolean => {
  const way = Vec2.distance(from, to),
    steps = Math.ceil(Math.min(way, LOOK) / WAY_STEP)
  for (let k = 1; k <= steps; k++) {
    const p = Vec2.lerp(from, to, Math.min(1, (k * WAY_STEP) / way))
    if (!clearOf(walls, p.x, p.y, radius, TOUCHING)) return false
  }
  return true
}

/**
 * The point a walker at `at` makes for along `route` (its lane `lane`) from `along`, standing at `z` (m a.s.l.): LOOK m on along
 * its line (`walkPoint`); where a house stands on the verge there (an alley's verge is the inside of its houses) or juts into the
 * way to it, as near the verge as the way is clear; where no such way is, the spot beside the walker, nearer the middle, from which
 * the way on is; and beside a bridge's railing, whose other side its line runs on, the way back round the railing's end.
 * `undefined` where the walls leave none of them.
 */
const clearAhead = (
  route: RouteValue,
  lane: Lane,
  along: number,
  at: Vec2.Vec2,
  z: number,
  breaches: ReadonlyArray<Breach>,
): Vec2.Vec2 | undefined => {
  // All the walls a try can meet: the spot beside the walker is a road's width off at most, the way on from it LOOK m.
  const reach = 2 * Math.abs(route.side) + LOOK + PERSON_RADIUS
  const walls = wallsAlong("walk", at.x, at.y, 0, 0, reach, z, breaches),
    railings = railingsNear(route.edge, at, reach, z)
  const clear = (from: Vec2.Vec2, to: Vec2.Vec2) =>
    fits(walls, from, to) && fits(railings, from, to, RAIL_GAP)
  const on = aimFrom(lane, along),
    ways = VERGE_SHARES.map((share) => ({ ...route, side: route.side * share }))
  for (const way of ways) {
    const ahead = walkPoint(way, lane, on)
    if (clear(at, ahead)) return ahead
  }
  for (const way of ways) {
    const beside = walkPoint(way, lane, along)
    if (clear(at, beside) && clear(beside, walkPoint(way, lane, on))) return beside
  }
  if (railings.length > 0)
    for (let back = along - 1; back > -ROUND; back--) {
      const end = walkPoint(route, lane, back)
      if (clear(at, end) && !crossesAny(railings, at, end)) return end
    }
  return undefined
}

/**
 * A follower's velocity: the leader's own plus FOLLOW_GAIN × the gap to its `place`, at most `run` m/s, so it keeps pace, catches
 * up when behind and stands when the leader stands. Farther than CATCH_UP from its place it makes for the leader itself. When
 * a wall stands in the way of either (the leader has turned a corner, or skirts one on the follower's side), it heads LOOK m on
 * along the leader's lane (`route`, the leader's), on the line through the leader rather than the verge (which may run into the
 * wall the leader slides along), and no nearer the leader than its place is: in single file round the corner. So it does too
 * where there is no room abreast (`inFile`): on a bridge the leader walks close inside the railing, so a place beside it lies in
 * the railing, or out among the cars. The walls are those the follower meets on its ground at `z` (m a.s.l.; every one when left out).
 */
export const followVelocity = (
  at: Vec2.Vec2,
  place: Vec2.Vec2,
  leader: Vec2.Vec2,
  leaderVelocity: Vec2.Vec2,
  run: number,
  route: RouteValue,
  z?: number,
  breaches?: ReadonlyArray<Breach>,
): Vec2.Vec2 => {
  const goal = Vec2.distanceSquared(at, place) > CATCH_UP ** 2 ? leader : place
  const way = Vec2.subtract(goal, at)
  const lane = laneOf(route.edge, route.forward),
    led = alongLane(lane, leader.x, leader.y)
  if (
    inFile(route, led) ||
    crossesAny(wallsAlong("land", at.x, at.y, way.x, way.y, 0, z, breaches), at, goal) ||
    crossesAny(railingsNear(route.edge, at, Vec2.length(way), z), at, goal)
  ) {
    const side = (leader.x - lane.x) * lane.rx + (leader.y - lane.y) * lane.ry
    const target = lanePoint(
      lane,
      aimFrom(lane, alongLane(lane, at.x, at.y), led - Vec2.distance(place, leader)),
      side,
    )
    const speed = Math.min(
      run,
      Vec2.length(leaderVelocity) + FOLLOW_GAIN * Vec2.distance(target, at),
    )
    return Vec2.scale(Vec2.normalizeOr(Vec2.subtract(target, at), Vec2.zero), speed)
  }
  const wish = Vec2.add(leaderVelocity, Vec2.scale(way, FOLLOW_GAIN))
  const speed = Vec2.length(wish)
  return speed > run ? Vec2.scale(wish, run / speed) : wish
}

/** `angle` turned toward `target` by at most `most` rad. */
const turnToward = (angle: number, target: number, most: number): number =>
  angle + Math.max(-most, Math.min(most, wrapAngle(target - angle)))

/** A gatherer's distance from the victim: its own, stable for its entity id. */
const gatherDistance = (id: number, look: Look): number =>
  look.age === "kid" ? KID_BESIDE : GATHER_NEAR + GATHER_SPREAD * ((id * 0.6180339887) % 1)

/**
 * One step along `route` at `speed` on ground at `z`: the velocity toward a point LOOK ahead on its verge, or as near it as the
 * walls leave clear (`clearAhead`), the route (on to a random next edge at a junction, to the other verge or back when blocked),
 * and the steps it has been getting nowhere.
 */
export const alongRoute = (
  pose: PoseValue,
  motion: Vec2.Vec2,
  start: RouteValue,
  wasBlocked: number,
  speed: number,
  random: Random.Random,
  z: number,
  breaches: ReadonlyArray<Breach>,
) => {
  let route = start
  let lane = laneOf(route.edge, route.forward)
  let along = alongLane(lane, pose.x, pose.y)
  if (along >= lane.length - 0.3) {
    const next = nextWalkEdge(endNode(route.edge, route.forward), route.edge, random)
    route = { ...next, side: (route.side < 0 ? -1 : 1) * walkSide(roadOf(next.edge)) }
    lane = laneOf(route.edge, route.forward)
    along = alongLane(lane, pose.x, pose.y)
  }
  const ahead = Math.max(0, along)
  const clear = clearAhead(route, lane, ahead, pose, z, breaches)
  const target = clear ?? walkPoint(route, lane, aimFrom(lane, ahead))
  const velocity = Vec2.scale(Vec2.normalizeOr(Vec2.subtract(target, pose), Vec2.zero), speed)
  // Motion is last step's real velocity (walls and Contacts' shoves included). Progress is measured along the way a walker has
  // clear of walls, a step aside round a corner included, else along the lane: sliding sideways along a wall that blocks the way
  // does not count.
  const way = clear === undefined ? { x: lane.dx, y: lane.dy } : velocity
  const progress = Vec2.dot(motion, way) / Math.max(1e-9, Vec2.dot(velocity, way))
  const blocked = progress < PROGRESS ? wasBlocked + 1 : 0
  if (blocked > 0 && blocked % BLOCKED_STEPS === 0)
    route = (blocked / BLOCKED_STEPS) % 2 === 1 ? { ...route, side: -route.side } : turnBack(route)
  return { velocity, route, blocked }
}

/** Whether two routes are the same, so an unchanged one is not written back. */
export const sameRoute = (a: RouteValue, b: RouteValue) =>
  a.edge === b.edge && a.forward === b.forward && a.side === b.side

/**
 * Pedestrians move as their mood (set by Perceive) says, each at its own pace (`paceOf`): walking their lane along
 * graph.walkEdges (turning at nodes toward where people live), and running along it away from a threat when fleeing (a passenger
 * on a platform left by the stairs runs for them); getting nowhere (walls, parked cars, other people) they try the other verge, then turn back. Chatting, watching or in shock they slow
 * to a stop facing what they attend to, as a passenger waiting does; gathering, they walk to a spot near the victim and stand
 * facing them; boarding or getting off a train, they walk straight to its door or along the platform to its way off. A follower
 * keeps its place beside its leader and takes the leader's route, or stays by a leader on the ground. Knocked down or dead, they
 * slide.
 * They keep out of the water unless fleeing; in it they wade on as they were, slower, or once off their feet swim for the nearer
 * bank, and the current takes the down and the dead.
 */
export const Pedestrians = Game.System(
  "Lunigiana/Pedestrians",
  {
    queries: {
      peds: Game.Query({
        selection: {
          pose: Game.Query.write(Pose),
          motion: Game.Query.write(Motion),
          route: Game.Query.write(Route),
          ped: Game.Query.write(Pedestrian),
          look: Game.Query.read(Person),
          follows: Game.Query.optional(Follows),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          wet: Game.Query.optional(InWater),
          footing: Game.Query.read(Footing),
          combat: Game.Query.optional(CombatMove),
          grudge: Game.Query.optional(Grudge),
          passenger: Game.Query.optional(Passenger),
        },
      }),
      leaders: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          route: Game.Query.read(Route),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
        },
        with: [Pedestrian],
      }),
      dragging: Game.Query({
        selection: { drag: Game.Query.read(BodyDrag) },
        with: [Player],
      }),
      opponents: Game.Query({
        selection: { pose: Game.Query.read(Pose) },
        with: [Player],
      }),
    },
    resources: {
      rng: Game.System.writeResource(Rng),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      rivers: Game.System.readResource(Rivers),
      breaches: Game.System.readResource(Breaches),
    },
  },
  ({ queries, resources }) => {
    const { dt } = resources.time.get()
    if (dt <= 0) return
    const q = specificDischarge(resources.rivers.get(), FLOW)
    const breaches = resources.breaches.get()
    const random = Random.draw(resources.rng)
    const holder = queries.dragging.singleOptional()
    const held =
      holder.ok && holder.value !== undefined
        ? Game.Entity.id(holder.value.data.drag.get().victim)
        : undefined
    // Each leader's slowest follower on its feet, by its running pace: a leader fleeing runs no faster, so no kid is left behind.
    const slowest = new Map<number, number>()
    for (const { entity, data } of queries.peds.each()) {
      const follows = data.follows.value()
      if (entity.id === held || follows === undefined || data.down.present || data.dead.present)
        continue
      const leader = Game.Entity.id(follows.leader),
        run = paceOf(data.look.get()).run
      slowest.set(leader, Math.min(run, slowest.get(leader) ?? run))
    }
    for (const { entity, data } of queries.peds.each()) {
      if (entity.id === held) continue
      const pose = data.pose.get()
      const motion = data.motion.get()
      const wet = data.wet.value(),
        water = wet === undefined ? undefined : waterUnder(pose.x, pose.y, q)
      const lying = data.down.present || data.dead.present,
        build = personBuild(data.look.get().height),
        ground = data.footing.get().z
      if (
        wet !== undefined &&
        water !== undefined &&
        (wet.swimming || lying || outOfDepth(water, build))
      ) {
        // Out of their depth: wading or swimming for the nearer bank; the down and the dead go where the current takes them.
        const look = data.look.get(),
          bank = { x: water.bankX, y: water.bankY }
        const velocity = waterVelocity(
          { x: motion.vx, y: motion.vy },
          lying ? Vec2.zero : Vec2.scale(bank, paceOf(look).walk),
          water,
          build,
          wet.swimming || lying,
          lying ? 0 : STROKE[look.age],
          ACCEL,
          dt,
        )
        const moved = walkBy(pose, Vec2.scale(velocity, dt), PERSON_RADIUS, ground, breaches)
        const real = Vec2.scale(Vec2.subtract(moved.position, pose), 1 / dt)
        const angle =
          lying || Vec2.lengthSquared(real) <= STILL * STILL
            ? pose.angle
            : Ops.atan2(real.y, real.x)
        data.pose.set({ x: moved.position.x, y: moved.position.y, angle })
        data.motion.set({ vx: real.x, vy: real.y, spin: 0 })
        continue
      }
      if (data.down.present || data.dead.present) {
        const velocity = slide({ x: motion.vx, y: motion.vy }, dt)
        const moved = walkBy(pose, Vec2.scale(velocity, dt), PERSON_RADIUS, ground, breaches)
        const angle =
          Vec2.lengthSquared(velocity) > 0.01 ? Ops.atan2(velocity.y, velocity.x) : pose.angle
        data.pose.set({ x: moved.position.x, y: moved.position.y, angle })
        data.motion.set({ vx: velocity.x, vy: velocity.y, spin: 0 })
        continue
      }
      const look = data.look.get()
      const pace = paceOf(look)
      const was = data.ped.get()
      let mood: PedestrianValue = was
      let route = data.route.get()
      const toward = Ops.atan2(mood.fy - pose.y, mood.fx - pose.x)
      const follows = data.follows.value()
      const found =
        follows === undefined || mood.mood === "gather"
          ? undefined
          : queries.leaders.getHandle(follows.leader)
      const leader =
        found?.ok === true && !found.value.data.down.present && !found.value.data.dead.present
          ? found.value.data
          : undefined
      // The heading to turn to when (all but) still; undefined: keep facing the way it moves.
      let face: number | undefined
      // Going straight to a spot, no faster than it stops by there, standing once there.
      const walkTo = (spot: Vec2.Vec2, speed = pace.walk) => {
        const gap = Vec2.distance(spot, pose)
        return gap < ARRIVED
          ? Vec2.zero
          : Vec2.scale(
              Vec2.subtract(spot, pose),
              Math.min(speed, Math.sqrt(2 * ACCEL * gap), gap / dt) / gap,
            )
      }
      let velocity: Vec2.Vec2
      const combat = data.combat.value(),
        grudge = data.grudge.value(),
        passenger = mood.mood === "flee" ? data.passenger.value() : undefined,
        refuge =
          passenger === undefined
            ? undefined
            : towardStairs(passenger.station, { pose, z: data.footing.get().z }),
        opponent = grudge?.retaliates ? queries.opponents.getHandle(grudge.attacker) : undefined,
        forced = meleeVelocity(combat, { x: motion.vx, y: motion.vy }, dt)
      const fighting = opponent?.ok === true && mood.mood !== "flee"
      if (forced !== undefined || fighting || combat?._tag === "guard") {
        const target = fighting ? opponent.value.data.pose.get() : pose
        const delta = Vec2.subtract(target, pose)
        const gap = Vec2.length(delta)
        const charge = (combat === undefined || combat._tag === "counter") && gap > 0.89
        const wanted = charge
          ? Vec2.scale(delta, Math.min(2.65, (gap - 0.89) * 6) / gap)
          : Vec2.zero
        velocity = forced ?? Vec2.moveToward({ x: motion.vx, y: motion.vy }, wanted, 15 * dt)
        const moved = walkDry(
          pose,
          Vec2.scale(velocity, dt),
          PERSON_RADIUS,
          true,
          wet !== undefined,
          q,
          ground,
          breaches,
        )
        const real = Vec2.scale(Vec2.subtract(moved.position, pose), 1 / dt)
        const angle =
          gap > 0.001 &&
          (combat === undefined || combat._tag === "guard" || combat._tag === "counter")
            ? turnToward(pose.angle, Ops.atan2(delta.y, delta.x), 12 * dt)
            : pose.angle
        data.pose.set({ ...moved.position, angle })
        data.motion.set({ vx: real.x, vy: real.y, spin: 0 })
        continue
      }
      if (follows !== undefined && leader !== undefined) {
        const at = leader.pose.get(),
          going = leader.motion.get()
        if (!sameRoute(route, leader.route.get())) route = leader.route.get()
        velocity = followVelocity(
          pose,
          placeBeside(at, follows.side, follows.back),
          at,
          { x: going.vx, y: going.vy },
          pace.run,
          route,
          ground,
          breaches,
        )
        face = mood.mood === "walk" || mood.mood === "flee" ? at.angle : toward
        mood = { ...mood, blocked: 0 }
      } else if (refuge !== undefined) {
        // Off a platform between tracks the way along its route crosses them: it runs for the stairs.
        velocity = walkTo(refuge, pace.run)
        mood = { ...mood, blocked: 0 }
      } else if (mood.mood === "walk" || mood.mood === "flee") {
        const fleeing = mood.mood === "flee"
        const run = Math.min(pace.run, slowest.get(entity.id) ?? pace.run)
        const step = alongRoute(
          pose,
          { x: motion.vx, y: motion.vy },
          route,
          mood.blocked,
          fleeing ? run : pace.walk,
          random,
          ground,
          breaches,
        )
        velocity = step.velocity
        route = step.route
        // Someone fleeing is turning and speeding up (ACCEL), which the count would take for a wall: it stays at zero, so they keep
        // to the way they chose until they walk again.
        mood = { ...mood, blocked: fleeing ? 0 : step.blocked }
      } else if (mood.mood === "gather") {
        const victim = { x: mood.fx, y: mood.fy }
        const spot = Vec2.add(
          victim,
          Vec2.scale(
            Vec2.normalizeOr(Vec2.subtract(pose, victim), { x: 1, y: 0 }),
            gatherDistance(entity.id, look),
          ),
        )
        velocity = walkTo(insideRailing(route.edge, spot))
        face = toward
        mood = { ...mood, blocked: 0 }
      } else if (mood.mood === "board" || mood.mood === "alight") {
        velocity = walkTo({ x: mood.fx, y: mood.fy })
        const stuck = Ops.hypot(motion.vx, motion.vy) < PROGRESS * Vec2.length(velocity)
        mood = { ...mood, blocked: stuck ? mood.blocked + 1 : 0 }
      } else {
        velocity = Vec2.moveToward({ x: motion.vx, y: motion.vy }, Vec2.zero, STOP * dt)
        face = toward
        mood = { ...mood, blocked: 0 }
      }

      // Wading, it keeps to what it was doing, slower and pushed by the current.
      velocity =
        water === undefined
          ? Vec2.moveToward({ x: motion.vx, y: motion.vy }, velocity, ACCEL * dt)
          : waterVelocity(
              { x: motion.vx, y: motion.vy },
              velocity,
              water,
              build,
              false,
              0,
              ACCEL,
              dt,
            )
      const moved = walkDry(
        pose,
        Vec2.scale(velocity, dt),
        PERSON_RADIUS,
        mood.mood !== "flee",
        wet !== undefined,
        q,
        ground,
        breaches,
      )
      const real = Vec2.scale(Vec2.subtract(moved.position, pose), 1 / dt)
      const still = Vec2.lengthSquared(real) <= (face === undefined ? 0.01 : STILL * STILL)
      const angle = still
        ? face === undefined
          ? pose.angle
          : turnToward(pose.angle, face, TURN * dt)
        : Ops.atan2(real.y, real.x)
      data.pose.set({ x: moved.position.x, y: moved.position.y, angle })
      data.motion.set({ vx: real.x, vy: real.y, spin: 0 })
      if (!sameRoute(route, data.route.get())) data.route.set(route)
      if (mood.blocked !== was.blocked) data.ped.set(mood)
    }
  },
)
