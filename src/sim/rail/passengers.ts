/**
 * Passengers (`Passenger`; ./platforms.ts says where they stand and go): as many wait on a station's platform for its line's train
 * as the station's length and the hour call for, brought out of view round the player as people are; when an AI train dwells at
 * their station they walk to its nearest passenger door and get in, and when one comes to a stand there as many get off, who walk
 * off the platform (`leaving`) to the street and on as walkers, or into a stairhead (./stairheads.ts), where they are gone. Only AI trains open their doors: a train the player drives takes
 * nobody on.
 *
 * @module rail/passengers
 */
import { Clock } from "@typeonce/ritmo"
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { MAP } from "../map/index.ts"
import { lateAt } from "../population/activities.ts"
import { ELDERS, lookOf } from "../population/looks.ts"
import { type Member, partiesHome, type Sky } from "../population/outings.ts"
import { grownUpOf } from "../population/parties.ts"
import { VENUE_CLEAR } from "../population/placing.ts"
import type { When } from "../population/traffic-demand.ts"
import {
  Dead,
  DoorsOpen,
  Down,
  Footing,
  Game,
  GameClock,
  Motion,
  Passenger,
  Pedestrian,
  type PedestrianValue,
  Person,
  Player,
  Pose,
  PrevPose,
  Rng,
  Route,
  type RouteValue,
  STEP,
  Time,
  Train,
  TrainMotion,
  type TrainMotionValue,
  TrainRun,
  type TrainRunValue,
  Weather,
} from "../schema.ts"
import { romeDay } from "../sky/calendar.ts"
import { pedestrian } from "../spawning.ts"
import { GIVE_UP_STEPS } from "../systems/pedestrians.ts"
import { LASTING } from "../systems/perceive.ts"
import { FILL_NEAR, PEDESTRIANS } from "../systems/populate.ts"
import { VIEW_REACH } from "../view.ts"
import { HOLD_SPEED } from "./dynamics.ts"
import type { TrainModel } from "./models.ts"
import {
  behindLine,
  type Exit,
  exitFrom,
  exitsOf,
  middleOf,
  nearestDoor,
  onPlatform,
  platformDoors,
  type Spot,
  trackBeside,
  WAIT_OFF,
  WAIT_REACH,
  waitingAt,
  waitSpot,
} from "./platforms.ts"

const PERIOD = Clock.duration(STEP, 0.5)
/** At most this many passengers wait round the player, over every station: a junction's lines share them (an estimate). */
const MOST = 12
/** Passengers brought out a half second, at most, as `Populate` brings parties. */
const PER_TICK = 3
/**
 * A dwelling train's doors close this long before it leaves, s (the closing warning and the closing, after Rail Engineer's door
 * timings): nobody starts for them after that, and whoever has not got in waits for the next train.
 */
const CLOSING = Clock.steps(Clock.duration(STEP, 3))
/** Within this of its door, m, a passenger gets in; within this of the way off, someone off a train walks on as a walker. */
const ARRIVED = 0.5
/** People getting off at one door stand this far apart, m: one behind the other out from it, a little to either side. */
const QUEUE = 0.8

/**
 * A passenger's look `when`: a grown-up, an elder as often as among those out alone or in pairs (`ELDERS`), but an adult late at
 * night (`lateAt`), when the elders are in.
 */
export const passengerLook = (random: Random.Random, when: When) =>
  lookOf(random, grownUpOf(random, lateAt(when))(ELDERS))

/** The route of someone leaving by `exit`, its edge taken either way. */
const leaving = (random: Random.Random, exit: Exit): RouteValue => {
  const forward = random.next() < 0.5
  return { edge: exit.edge, forward, side: forward ? exit.side : -exit.side }
}

/** Waiting for the train at the platform's track beside `at`. */
const waitBy = (station: number, at: Vec2.Vec2) => {
  const track = trackBeside(station, at.x, at.y)
  return { mood: "wait", until: 0, fx: track.x, fy: track.y } as const
}

/** Walking straight to `at` on the way off a platform. */
const leaveBy = (at: Vec2.Vec2) => ({ mood: "alight", until: 0, fx: at.x, fy: at.y }) as const

/** A passenger of station `station` waiting at `spot` `when`, who leaves the platform by `exit` when it gives up. */
const waiter = (random: Random.Random, when: When, station: number, spot: Spot, exit: Exit) =>
  Game.Command.extend(
    pedestrian(
      passengerLook(random, when),
      spot.pose,
      leaving(random, exit),
      waitBy(station, spot.pose),
      spot.z,
    ),
    [Passenger, { station, leaving: false }],
  )

/** The `k`th of those getting off at `doors`, taking turns at them, one behind the other: where they stand, facing out. */
const offAt = (doors: ReadonlyArray<Spot>, k: number): Spot => {
  const { pose, z } = doors[k % doors.length]!,
    row = Math.floor(k / doors.length)
  const out = { x: Ops.cos(pose.angle), y: Ops.sin(pose.angle) },
    aside = (row % 2 === 0 ? -0.5 : 0.5) * QUEUE * Math.min(1, row)
  return {
    pose: {
      x: pose.x + out.x * row * QUEUE - out.y * aside,
      y: pose.y + out.y * row * QUEUE + out.x * aside,
      angle: pose.angle,
    },
    z,
  }
}

/** Whether a pedestrian's mood is already `b`, so an unchanged one is not written back. */
const same = (a: PedestrianValue, b: Omit<PedestrianValue, "blocked">) =>
  a.mood === b.mood && a.fx === b.fx && a.fy === b.fy

/**
 * Where someone leaving station `station`'s platform, now at `spot` in the mood `was`, walks next: along it to the way off's way
 * point, from there to the street's verge or down the stairs, and from the way point again after a reaction; `stuck` (behind
 * someone standing in its way), it goes on from where it is. Undefined once at the verge, or carried off the platform by a
 * reaction: it walks on as any walker. One who leaves by the stairs never does, as the streets lie across the tracks.
 */
const onWayOff = (
  station: number,
  spot: Spot,
  was: PedestrianValue,
  stuck: boolean,
): Vec2.Vec2 | undefined => {
  const at = spot.pose
  if (was.mood !== "alight") {
    const exit = exitFrom(station, spot)
    return exit?.stairs === true || onPlatform(station, at.x, at.y) ? exit?.via : undefined
  }
  const to = { x: was.fx, y: was.fy }
  if (Vec2.distance(at, to) >= ARRIVED && !stuck) return to
  const exit = exitsOf(station).find(({ via }) => to.x === via.x && to.y === via.y)
  if (exit !== undefined) return exit.end
  return exitsOf(station).some(({ stairs }) => stairs) ? to : undefined
}

/** Whether someone at `at` of station `station` stands under the roof of the stairs they leave by. */
const downStairs = (station: number, at: Vec2.Vec2): boolean =>
  exitsOf(station).some(({ stairs, end }) => stairs && Vec2.distance(at, end) < ARRIVED)

/** The stations' middles, where their passengers wait about. */
const MIDDLES = MAP.railway.stations.map((_, index) => middleOf(index))

const spawnsPassengers = Game.System.spawns(
  Pedestrian,
  Person,
  Pose,
  PrevPose,
  Motion,
  Route,
  Footing,
  Passenger,
)

/** The station an AI train stands at with its doors open at `step`: dwelling there, its doors not yet closing (`CLOSING`). */
const openAt = (run: TrainRunValue, motion: TrainMotionValue, step: number): number | undefined =>
  run.state === "dwell" &&
  run.until - step > CLOSING &&
  Math.abs(motion.v) < HOLD_SPEED &&
  MAP.railway.stations[run.stop]?.line === motion.line
    ? run.stop
    : undefined

/** A train calling at a station: where it stands and its model, which place its doors. */
interface Calling {
  readonly motion: TrainMotionValue
  readonly model: TrainModel
}

/**
 * Each step, after `Perceive` (whose reactions take a passenger's mood first), passengers act on their station's train: while an
 * AI train dwells standing at their station with its doors open (`CLOSING`), those waiting walk to its nearest passenger door on
 * the platform's side and get in there (despawned); with the doors shut or the train gone, those on their way step back behind
 * the yellow line (`WAIT_OFF`) and wait there. When an AI train comes to a stand at a station whose middle lies within
 * `PEDESTRIANS.despawn` of the player (`DoorsOpen`), as many as would wait there (`waitingAt`) step out at its doors, `leaving`:
 * they walk the way off to the street (`onWayOff`), then on as walkers, no longer a `Passenger`, or down the stairs, where they
 * are gone (`downStairs`); so does one knocked down there, once up. A passenger whose reaction has run out does again on its platform what it did, or, carried off it, walks on as a walker;
 * one a wall stops for `GIVE_UP_STEPS` waits where it is, or, leaving, walks on. At a station with no way off nobody waits or
 * gets off. A train's doors and a station's way off are worked out only there and at the stations of passengers, near the
 * player, so the ground they read lies within the tiles in memory (`STEP_REACH`).
 */
export const Passengers = Game.System(
  "Lunigiana/Passengers",
  {
    queries: {
      peds: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          footing: Game.Query.read(Footing),
          ped: Game.Query.write(Pedestrian),
          passenger: Game.Query.optional(Passenger),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
        },
      }),
      trains: Game.Query({
        selection: {
          motion: Game.Query.read(TrainMotion),
          train: Game.Query.read(Train),
          run: Game.Query.read(TrainRun),
        },
      }),
      player: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Player] }),
    },
    resources: {
      rng: Game.System.writeResource(Rng),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      clock: Game.System.readResource(GameClock),
      weather: Game.System.readResource(Weather),
    },
    events: { doors: Game.System.thisTick(Game.System.readEvent(DoorsOpen)) },
    commands: Game.System.commands(
      spawnsPassengers,
      Game.System.despawns(Pedestrian),
      Game.System.inserts(Passenger),
      Game.System.removes(Passenger),
    ),
  },
  ({ queries, resources, events, commands }) => {
    const { step } = resources.time.get()
    // Each train, and the one standing at each station with its doors open: an AI train dwelling there, its doors not yet closing.
    const trains = new Map<number, Calling>(),
      standing = new Map<number, Calling>()
    for (const { entity, data } of queries.trains.each()) {
      const run = data.run.get(),
        motion = data.motion.get(),
        { model } = data.train.get(),
        station = openAt(run, motion, step)
      trains.set(entity.id, { motion, model })
      if (station !== undefined) standing.set(station, { motion, model })
    }
    // The open doors at a passenger's station, each station's worked out once.
    const open = new Map<number, ReadonlyArray<Spot>>()
    const doorsOf = (station: number): ReadonlyArray<Spot> | undefined => {
      const train = standing.get(station)
      if (train === undefined) return undefined
      const doors = open.get(station) ?? platformDoors(station, train.motion, train.model)
      open.set(station, doors)
      return doors.length > 0 ? doors : undefined
    }
    for (const { entity, data } of queries.peds.each()) {
      const at = data.pose.get(),
        was = data.ped.get(),
        passenger = data.passenger.value()
      const set = (next: Omit<PedestrianValue, "blocked">) => {
        if (!same(was, next)) data.ped.set({ ...next, blocked: 0 })
      }
      if (passenger === undefined) continue
      const { station, leaving } = passenger
      if (data.dead.present) {
        commands.remove(entity, Passenger)
        continue
      }
      if (data.down.present) {
        if (!leaving) commands.insert(entity, [Passenger, { station, leaving: true }])
        continue
      }
      if ((leaving || was.mood === "flee") && downStairs(station, at)) {
        commands.despawn(entity)
        continue
      }
      if (!LASTING.has(was.mood)) continue
      const stuck = was.blocked > GIVE_UP_STEPS
      if (leaving) {
        const next = onWayOff(station, { pose: at, z: data.footing.get().z }, was, stuck)
        if (next === undefined) {
          commands.remove(entity, Passenger)
          set({ mood: "walk", until: 0, fx: at.x, fy: at.y })
        } else set(leaveBy(next))
        continue
      }
      const doors = was.mood === "walk" ? undefined : doorsOf(station)
      if (was.mood === "walk") {
        // A reaction has run out: on its platform it waits again, carried off it it gives up and walks on, or back to the stairs.
        if (onPlatform(station, at.x, at.y)) set(waitBy(station, at))
        else if (exitsOf(station).some(({ stairs }) => stairs))
          commands.insert(entity, [Passenger, { station, leaving: true }])
        else commands.remove(entity, Passenger)
      } else if (was.mood === "board" || doors !== undefined) {
        // To its door, or, with the doors shut, back behind the yellow line to wait for the next train.
        const goal =
          doors === undefined
            ? behindLine(station, at.x, at.y, WAIT_OFF[0] + ARRIVED)
            : nearestDoor(doors, at)
        if (Vec2.distance(at, goal) >= ARRIVED && !(stuck && doors === undefined))
          set({ mood: "board", until: 0, fx: goal.x, fy: goal.y })
        else if (doors === undefined) set(waitBy(station, at))
        else commands.despawn(entity)
      }
    }

    const player = queries.player.singleOptional()
    if (!player.ok || player.value === undefined) return
    const me = player.value.data.pose.get(),
      when = romeDay(resources.clock.get().seconds),
      sky = resources.weather.get()
    let random: Random.Random | undefined
    for (const { train, station } of events.doors.all()) {
      const called = trains.get(train)
      // Nobody gets off far from the player: `Populate` would take them away at once, and the ground there may be out of memory.
      if (called === undefined || Vec2.distance(MIDDLES[station]!, me) > PEDESTRIANS.despawn)
        continue
      const doors = platformDoors(station, called.motion, called.model)
      if (doors.length === 0) continue
      random ??= Random.draw(resources.rng)
      for (let k = 0; k < waitingAt(station, when, sky); k++) {
        const spot = offAt(doors, k),
          exit = exitFrom(station, spot)
        if (exit === undefined) break
        commands.spawn(
          Game.Command.extend(
            pedestrian(
              passengerLook(random, when),
              spot.pose,
              leaving(random, exit),
              leaveBy(exit.via),
              spot.z,
            ),
            [Passenger, { station, leaving: true }],
          ),
        )
      }
    }
  },
)

/** What `placePassengers` brings passengers out for: the Rome day and the sky, which set how many wait (`waitingAt`). */
interface Hour {
  readonly when: When
  readonly sky: Sky
}

/**
 * Up to `slots` passengers to bring out `band` m from the player at `at`, at the stations whose waiting falls short of what their
 * length, the hour and the weather call for (`waitingAt`) and no train stands with its doors `open` (they would get straight in,
 * and others after them), `out` already waiting there by station, and no more than `MOST` in all; each spot `VENUE_CLEAR` m clear of anyone standing at `stood` and of each other.
 */
const placePassengers = (
  random: Random.Random,
  at: Vec2.Vec2,
  band: readonly [number, number],
  { when, sky }: Hour,
  open: ReadonlySet<number>,
  out: ReadonlyMap<number, number>,
  slots: number,
  stood: ReadonlyArray<Vec2.Vec2>,
) => {
  const placed: Array<ReturnType<typeof waiter>> = [],
    taken = [...stood]
  const clear = ({ pose }: Spot) => {
    const away = Vec2.distance(pose, at)
    return (
      away >= band[0] &&
      away <= band[1] &&
      taken.every((q) => Vec2.distanceSquared(q, pose) >= VENUE_CLEAR * VENUE_CLEAR)
    )
  }
  let all = [...out.values()].reduce((a, b) => a + b, 0)
  MIDDLES.forEach((middle, station) => {
    if (open.has(station) || Vec2.distance(middle, at) > band[1] + WAIT_REACH) return
    for (let n = out.get(station) ?? 0; n < waitingAt(station, when, sky); n++) {
      if (placed.length >= slots || all >= MOST) return
      const spot = waitSpot(random, station, clear)
      const exit = spot === undefined ? undefined : exitFrom(station, spot)
      if (spot === undefined || exit === undefined) continue
      placed.push(waiter(random, when, station, spot, exit))
      taken.push(spot.pose)
      all++
    }
  })
  return placed
}

/**
 * Every half second, the stations round the player keep as many passengers waiting as their length, the hour and the weather
 * call for (`waitingAt`), at most `MOST` in all: brought out `PER_TICK` a half second, out of view (`VIEW_REACH`) and within
 * `PEDESTRIANS.despawn`, beyond which `Populate` takes them away as it does everyone, each `VENUE_CLEAR` m clear of anyone
 * standing, and none while a train stands there with its doors open. Those leaving a platform count for none waiting. When the count falls, as the hour passes or the rain comes, those out of view go home, the farthest first, as parties
 * do (`partiesHome`); in view they wait on. They count for no residents out (`peopleOut`).
 */
export const PopulatePlatforms = Game.System(
  "Lunigiana/PopulatePlatforms",
  {
    queries: {
      player: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Player] }),
      peds: Game.Query({
        selection: { pose: Game.Query.read(Pose), passenger: Game.Query.optional(Passenger) },
        with: [Pedestrian],
      }),
      trains: Game.Query({
        selection: { run: Game.Query.read(TrainRun), motion: Game.Query.read(TrainMotion) },
      }),
    },
    resources: {
      rng: Game.System.writeResource(Rng),
      time: Game.System.thisTick(Game.System.readResource(Time)),
      clock: Game.System.thisTick(Game.System.readResource(GameClock)),
      weather: Game.System.thisTick(Game.System.readResource(Weather)),
    },
    commands: Game.System.commands(spawnsPassengers, Game.System.despawns(Pedestrian)),
  },
  ({ queries, resources, commands }) => {
    if (!Clock.every(resources.time.get(), PERIOD)) return
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const at = found.value.data.pose.get(),
      hour = { when: romeDay(resources.clock.get().seconds), sky: resources.weather.get() }
    const peds = queries.peds.each(),
      byStation = new Map<number, Array<Member>>()
    for (const { entity, data } of peds) {
      const passenger = data.passenger.value()
      if (passenger === undefined || passenger.leaving) continue
      const members = byStation.get(passenger.station) ?? []
      byStation.set(passenger.station, members)
      const away = Vec2.distanceSquared(data.pose.get(), at)
      members.push({ id: entity.id, leader: entity.id, away, person: true })
    }
    const out = new Map<number, number>(),
      home = new Set<number>()
    for (const [station, members] of byStation) {
      const going = partiesHome(
        members,
        waitingAt(station, hour.when, hour.sky),
        PEDESTRIANS.unseen,
      )
      out.set(station, going.out)
      for (const id of going.home) home.add(id)
    }
    const stood: Array<Vec2.Vec2> = []
    for (const { entity, data } of peds)
      if (home.has(entity.id)) commands.despawn(entity)
      else stood.push(data.pose.get())
    const { step } = resources.time.get(),
      open = new Set<number>()
    for (const { data } of queries.trains.each()) {
      const station = openAt(data.run.get(), data.motion.get(), step)
      if (station !== undefined) open.add(station)
    }
    const band = [VIEW_REACH, PEDESTRIANS.despawn] as const
    for (const draft of placePassengers(
      Random.draw(resources.rng),
      at,
      band,
      hour,
      open,
      out,
      PER_TICK,
      stood,
    ))
      commands.spawn(draft)
  },
)

/**
 * Setup: the stations round the player's start get their passengers, from `FILL_NEAR` m of the player on; the title card hides
 * them coming.
 */
export const FillPlatforms = Game.System(
  "Lunigiana/FillPlatforms",
  {
    queries: { player: Game.Query({ selection: { pose: Game.Query.read(Pose) }, with: [Player] }) },
    resources: {
      rng: Game.System.writeResource(Rng),
      clock: Game.System.readResource(GameClock),
      weather: Game.System.readResource(Weather),
    },
    commands: Game.System.commands(spawnsPassengers),
  },
  ({ queries, resources, commands }) => {
    const found = queries.player.singleOptional()
    if (!found.ok || found.value === undefined) return
    const at = found.value.data.pose.get(),
      random = Random.draw(resources.rng)
    for (const draft of placePassengers(
      random,
      at,
      [FILL_NEAR, PEDESTRIANS.despawn],
      { when: romeDay(resources.clock.get().seconds), sky: resources.weather.get() },
      new Set(),
      new Map(),
      MOST,
      [],
    ))
      commands.spawn(draft)
  },
)
