/**
 * Headless test kit for the simulation tests: a world inspector, a staging
 * schedule that clears the map and places exactly what a test needs, and a
 * runner over scripted controls that also collects the events the systems emit.
 *
 * @module testing
 */
import assert from "node:assert/strict"

import type { Descriptor } from "@typeonce/ritmo"
import type { InputCapture } from "@typeonce/ritmo-browser"
import { Ops, Random, Vec2 } from "@typeonce/ritmo-math"

import { clearOf, wallsAlong } from "./body.ts"
import { settle } from "./chassis.ts"
import type { PlayerControls } from "./controls.ts"
import { UNDAMAGED, type Wear } from "./damage.ts"
import { gearFor } from "./drivetrain.ts"
import type { Ground, StepResult } from "./dynamics.ts"
import { firstFooting } from "./footing.ts"
import type { HandlingValue } from "./handling.ts"
import {
  Animal,
  Autopilot,
  CarInput,
  Chassis,
  type ChassisValue,
  Cry,
  Damage,
  Dead,
  Down,
  Explosion,
  Frozen,
  Follows,
  Footing,
  Game,
  GameClock,
  Handling,
  AirBrake,
  Honk,
  Impact,
  InWater,
  Insulted,
  Lightning,
  type Look,
  makeRuntime,
  Motion,
  Parked,
  Parking,
  Passenger,
  Pedestrian,
  Person,
  Player,
  PlayerInput,
  PlayerView,
  Pose,
  type PoseValue,
  PrevPose,
  Rivers,
  type RiversValue,
  Rng,
  Roam,
  Route,
  Score,
  setup,
  Shot,
  Stolen,
  Traffic,
  Train,
  TrainMotion,
  TrainRun,
  update,
  Vehicle,
  Weather,
  Whistle,
  Witness,
} from "./index.ts"
import { graph } from "./map/index.ts"
import type { Surface } from "./map/surface.ts"
import { asParked, parkedOn } from "./population/parked.ts"
import type { trainDraft } from "./rail/service.ts"
import { noTrains, TrainWorld } from "./rail/testing.ts"
import {
  edgeIndex,
  endNode,
  facesForward,
  isTrafficEdge,
  type Lane,
  laneOf,
  lanePoint,
  laneSide,
  nextTrafficEdge,
  roadOf,
  type Step,
} from "./route.ts"
import { DRY, type GroundWeather } from "./sky/local.ts"
import {
  type animal,
  type parkedCar,
  type pedestrian,
  rollingChassis,
  trafficCar,
} from "./spawning.ts"
import { advance } from "./systems/physics.ts"
import { scripted, type Timeline } from "./testing-controls.ts"
import { PERSON_RADIUS } from "./tuning.ts"
import { VEHICLES, type VehicleModel } from "./vehicles.ts"
import { FLOW } from "./water/flow.ts"

/** The runtime's save as a host stores it, through JSON; fails the test when a schema cannot encode a value. */
export const jsonSave = <Saved>(runtime: {
  snapshot():
    | { readonly ok: true; readonly value: Saved }
    | { readonly ok: false; readonly error: unknown }
}): Saved => {
  const saved = runtime.snapshot()
  assert.ok(saved.ok, saved.ok ? "" : `the world does not save: ${JSON.stringify(saved.error)}`)
  return JSON.parse(JSON.stringify(saved.value)) as Saved
}

/** A grown man's look, for the people tests stage: what he looks like does not matter to them. */
export const LOOK: Look = {
  skin: 0xc68e6a,
  hair: 0x2b1d14,
  shirt: 0xb8312b,
  pants: 0x1d2b4f,
  age: "adult",
  female: false,
  outfit: "trousers",
  hairdo: "short",
  height: 1.75,
}

/** Everything a test asserts on, as plain data. */
export const World = Game.Inspector(
  "Test/World",
  {
    queries: {
      vehicles: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          vehicle: Game.Query.read(Vehicle),
          input: Game.Query.read(CarInput),
          chassis: Game.Query.read(Chassis),
          damage: Game.Query.read(Damage),
          traffic: Game.Query.optional(Traffic),
          stolen: Game.Query.optional(Stolen),
          frozen: Game.Query.optional(Frozen),
          parked: Game.Query.optional(Parked),
          route: Game.Query.optional(Route),
          pilot: Game.Query.optional(Autopilot),
        },
      }),
      peds: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          ped: Game.Query.read(Pedestrian),
          look: Game.Query.read(Person),
          route: Game.Query.read(Route),
          follows: Game.Query.optional(Follows),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          witness: Game.Query.optional(Witness),
          wet: Game.Query.optional(InWater),
          passenger: Game.Query.optional(Passenger),
        },
      }),
      player: Game.Query({
        selection: { wet: Game.Query.optional(InWater) },
        with: [Player],
      }),
      animals: Game.Query({
        selection: {
          pose: Game.Query.read(Pose),
          motion: Game.Query.read(Motion),
          animal: Game.Query.read(Animal),
          roam: Game.Query.read(Roam),
          follows: Game.Query.optional(Follows),
          down: Game.Query.optional(Down),
          dead: Game.Query.optional(Dead),
          wet: Game.Query.optional(InWater),
        },
      }),
    },
    resources: {
      score: Game.System.readResource(Score),
      handling: Game.System.readResource(Handling),
      clock: Game.System.readResource(GameClock),
      weather: Game.System.readResource(Weather),
      rivers: Game.System.readResource(Rivers),
      rng: Game.System.readResource(Rng),
      parking: Game.System.readResource(Parking),
    },
  },
  ({ queries, resources }) => ({
    vehicles: queries.vehicles.each().map(({ entity, data }) => ({
      id: entity.id,
      ...data.pose.get(),
      ...data.motion.get(),
      ...data.vehicle.get(),
      input: data.input.get(),
      chassis: data.chassis.get(),
      damage: data.damage.get(),
      traffic: data.traffic.present,
      stolen: data.stolen.present,
      /** Stood frozen beyond the player's reach since it last stepped (`Frozen`). */
      frozen: data.frozen.present,
      /** The parked spot it holds (`Parked`), undefined once entered or for any other vehicle. */
      parked: data.parked.value()?.spot,
      route: data.route.value(),
      pilot: data.pilot.value(),
    })),
    peds: queries.peds.each().map(({ entity, data }) => {
      const follows = data.follows.value()
      return {
        id: entity.id,
        ...data.pose.get(),
        ...data.motion.get(),
        ...data.ped.get(),
        look: data.look.get(),
        route: data.route.get(),
        leader: follows === undefined ? undefined : Game.Entity.id(follows.leader),
        down: data.down.present,
        dead: data.dead.value()?.since,
        witness: data.witness.present,
        wet: data.wet.value(),
        /** The station it waits at for a train (`Passenger`), or undefined. */
        passenger: data.passenger.value()?.station,
      }
    }),
    animals: queries.animals.each().map(({ entity, data }) => ({
      id: entity.id,
      ...data.pose.get(),
      ...data.motion.get(),
      ...data.animal.get(),
      ...data.roam.get(),
      leader:
        data.follows.value() === undefined
          ? undefined
          : Game.Entity.id(data.follows.value()!.leader),
      down: data.down.present,
      dead: data.dead.value()?.since,
      wet: data.wet.value(),
    })),
    /** The player in the water: `wading`, `swimming`, or undefined out of it. */
    water: queries.player.each().map(({ data }) => {
      const wet = data.wet.value()
      return wet === undefined ? undefined : wet.swimming ? "swimming" : "wading"
    })[0],
    score: resources.score.get(),
    handling: resources.handling.get(),
    clock: resources.clock.get(),
    weather: resources.weather.get(),
    rivers: resources.rivers.get(),
    /** The world's random stream's state: what traffic, people and animals have drawn. */
    rng: resources.rng.get(),
    parking: resources.parking.get(),
  }),
)

/** What a test puts on the cleared map. */
interface Cast {
  readonly cars?: ReadonlyArray<ReturnType<typeof parkedCar>>
  readonly traffic?: ReadonlyArray<ReturnType<typeof trafficCar>>
  readonly peds?: ReadonlyArray<ReturnType<typeof pedestrian>>
  readonly animals?: ReadonlyArray<ReturnType<typeof animal>>
  /** People and animals lying dead since the first step. */
  readonly bodies?: ReadonlyArray<ReturnType<typeof pedestrian>>
  readonly carcasses?: ReadonlyArray<ReturnType<typeof animal>>
  /** Trains (`trainDraft`), AI-driven or not. */
  readonly trains?: ReadonlyArray<ReturnType<typeof trainDraft>>
  /** Parked spots (indices into `MAP.spawns.parked`) each holding its Panda burnt out (`Parked`, a charred shell). */
  readonly wrecks?: ReadonlyArray<number>
  /** A leader (lying dead, when `dead`) and who walks with it, people and animals (a dog on a lead), each at its place (see `Follows`). */
  readonly parties?: ReadonlyArray<{
    readonly leader: ReturnType<typeof pedestrian>
    readonly dead?: boolean
    readonly people?: ReadonlyArray<{
      readonly draft: ReturnType<typeof pedestrian>
      readonly side: number
      readonly back: number
    }>
    readonly animals?: ReadonlyArray<{
      readonly draft: ReturnType<typeof animal>
      readonly side: number
      readonly back: number
    }>
  }>
}

/**
 * Moves the player (on foot) to `at`: on `footing` (m a.s.l.) when given, else keeping to their footing's level, as walking there
 * would (the step's `FindFooting` settles it).
 */
export const teleport = (at: PoseValue, footing?: number) =>
  Game.System(
    "Test/Teleport",
    {
      queries: {
        player: Game.Query({
          selection: {
            pose: Game.Query.write(Pose),
            prev: Game.Query.write(PrevPose),
            footing: Game.Query.write(Footing),
          },
          with: [Player],
        }),
      },
    },
    ({ queries }) => {
      for (const { data } of queries.player.each()) {
        data.pose.set(at)
        data.prev.set(at)
        if (footing !== undefined) data.footing.set({ z: footing })
      }
    },
  )

/** The rivers carrying `q` m³/s per km² of catchment, all of it groundwater (it drains over weeks: steady through a test). */
const riversAt = (q: number): RiversValue => ({
  snow: 0,
  soil: FLOW.capacity / 2,
  low: FLOW.capacity / 2,
  quick: 0,
  slow: (q * FLOW.slowTau) / 1000,
})

/** Sets the rivers to carry `q` m³/s per km² (`runtime.tick` it). */
export const flood = (q: number) =>
  Game.Schedule(
    Game.System(
      "Test/Flood",
      { resources: { rivers: Game.System.writeResource(Rivers) } },
      ({ resources }) => resources.rivers.set(riversAt(q)),
    ),
  )

/** Sets every vehicle's damage to `amount`, as if its crashes had used up that share of its durability (`runtime.tick` it). */
export const wear = (amount: number) =>
  Game.Schedule(
    Game.System(
      "Test/Wear",
      {
        queries: { vehicles: Game.Query({ selection: { damage: Game.Query.write(Damage) } }) },
      },
      ({ queries }) => {
        for (const { data } of queries.vehicles.each())
          data.damage.update((damage) => ({ ...damage, amount }))
      },
    ),
  )

/** Drowns every vehicle's engine, as water over its air intake does (`runtime.tick` it). */
export const drown = Game.Schedule(
  Game.System(
    "Test/Drown",
    { queries: { vehicles: Game.Query({ selection: { damage: Game.Query.write(Damage) } }) } },
    ({ queries }) => {
      for (const { data } of queries.vehicles.each())
        data.damage.update((damage) => ({ ...damage, drowned: true }))
    },
  ),
)

/** Test setup: no other vehicles, trains or pedestrians, the player at `at` on their first footing there, plus the `cast`; from the next half second `PopulateParked` parks cars 90–300 m round the player, as `Populate` brings traffic and people, unless `start` runs `alone`. The railway's service is left as setup made it: with `start`'s `trains`, setup's first trains are gone and no line has another due, so only the cast's trains run until a `SetTrains`. */
export const stage = (at: PoseValue, cast: Cast = {}) =>
  Game.Schedule(
    Game.System(
      "Test/Clear",
      {
        queries: {
          vehicles: Game.Query({ selection: { vehicle: Game.Query.read(Vehicle) } }),
          trains: Game.Query({ selection: { train: Game.Query.read(Train) } }),
          peds: Game.Query({ selection: { ped: Game.Query.read(Pedestrian) } }),
          animals: Game.Query({ selection: { animal: Game.Query.read(Animal) } }),
        },
        commands: Game.System.commands(Game.System.despawns(Vehicle, Train, Pedestrian, Animal)),
      },
      ({ queries, commands }) => {
        for (const { entity } of queries.vehicles.each()) commands.despawn(entity)
        for (const { entity } of queries.trains.each()) commands.despawn(entity)
        for (const { entity } of queries.peds.each()) commands.despawn(entity)
        for (const { entity } of queries.animals.each()) commands.despawn(entity)
      },
    ),
    teleport(at, firstFooting(at.x, at.y)),
    Game.Schedule.applyDeferred(),
    Game.System(
      "Test/Spawn",
      {
        commands: Game.System.commands(
          Game.System.spawns(
            Vehicle,
            Pose,
            PrevPose,
            Motion,
            CarInput,
            Parked,
            Traffic,
            Route,
            Autopilot,
            Pedestrian,
            Person,
            Footing,
            Animal,
            Roam,
            Follows,
            Insulted,
            Down,
            Dead,
            Train,
            TrainMotion,
            TrainRun,
          ),
        ),
      },
      ({ commands }) => {
        for (const car of cast.cars ?? []) commands.spawn(car)
        for (const train of cast.trains ?? []) commands.spawn(train)
        for (const car of cast.traffic ?? []) commands.spawn(car)
        for (const ped of cast.peds ?? []) commands.spawn(ped)
        for (const beast of cast.animals ?? []) commands.spawn(beast)
        for (const body of cast.bodies ?? [])
          commands.spawn(Game.Command.extend(body, [Down, { until: 0 }], [Dead, { since: 0 }]))
        for (const spot of cast.wrecks ?? [])
          commands.spawn(
            Game.Command.extend(
              parkedOn(spot, asParked(spot, { model: "panda", color: 0x8b8170 })),
              [Damage, { ...UNDAMAGED, amount: 1, exploded: true }],
            ),
          )
        for (const body of cast.carcasses ?? [])
          commands.spawn(Game.Command.extend(body, [Down, { until: 0 }], [Dead, { since: 0 }]))
        for (const party of cast.parties ?? []) {
          const leader = Game.Entity.handle(
            commands.spawn(
              party.dead === true
                ? Game.Command.extend(party.leader, [Down, { until: 0 }], [Dead, { since: 0 }])
                : party.leader,
            ),
            Pedestrian,
          )
          for (const { draft, side, back } of party.people ?? [])
            commands.spawn(Game.Command.extend(draft, [Follows, { leader, side, back }]))
          for (const { draft, side, back } of party.animals ?? [])
            commands.spawn(Game.Command.extend(draft, [Follows, { leader, side, back }]))
        }
      },
    ),
    Game.Schedule.applyDeferred(),
  )

/** Despawns every vehicle not in `keep`, and with `everyone` every pedestrian and animal: what Populate brings in, the step it comes. */
const keepOnly = (keep: ReadonlySet<number>, everyone: boolean) =>
  Game.Schedule(
    Game.System(
      "Test/Alone",
      {
        queries: {
          vehicles: Game.Query({ selection: { vehicle: Game.Query.read(Vehicle) } }),
          peds: Game.Query({ selection: { ped: Game.Query.read(Pedestrian) } }),
          animals: Game.Query({ selection: { animal: Game.Query.read(Animal) } }),
        },
        commands: Game.System.commands(Game.System.despawns(Vehicle, Pedestrian, Animal)),
      },
      ({ queries, commands }) => {
        for (const { entity } of [
          ...queries.vehicles.each(),
          ...(everyone ? [...queries.peds.each(), ...queries.animals.each()] : []),
        ])
          if (!keep.has(entity.id)) commands.despawn(entity)
      },
    ),
    Game.Schedule.applyDeferred(),
  )

/**
 * A runtime after setup (and `staging`, if given) driven by `timeline`: run frames, inspect the world (its trains, the railway
 * and the crossings included) and the player's view, and read every event emitted so far (`heard`, in emission order). `alone`:
 * no one else ever comes (what Populate spawns goes at once), so a staged scene plays out undisturbed by traffic and passers-by.
 * `carless`: people and animals come, but no vehicle, for a scene of who walks: the traffic takes two thirds of a step's time.
 * No train runs unless `trains` (`noTrains` ticks before setup): only the trains tests have the service, and the trains they stage
 * (with `staging`, only those: see `stage`). The game's seed is `seed`, 1 by default.
 */
export const start = (
  timeline: Timeline = [],
  staging?: readonly [PoseValue, Cast?],
  options: {
    readonly alone?: boolean
    readonly carless?: boolean
    readonly trains?: boolean
    /** Controls to play instead of `timeline`: another device's (`scripted`) or keys a test plays as it goes (`liveKeys`), both in testing-controls.ts. */
    readonly input?: InputCapture.Source<PlayerControls>
    readonly seed?: number
    /** A game with guns: the player starts with theirs drawn. */
    readonly gunplay?: boolean
  } = {},
) => {
  const made = makeRuntime({
    seed: options.seed ?? 1,
    gunplay: options.gunplay ?? false,
    services: Game.Runtime.services(
      Game.Runtime.service(PlayerInput, options.input ?? scripted(timeline)),
    ),
  })
  assert.ok(made.ok)
  const runtime = made.value
  assert.ok((options.trains === true ? runtime.tick(setup) : runtime.tick(noTrains, setup)).ok)
  if (staging !== undefined) assert.ok(runtime.tick(stage(...staging)).ok)
  const heard = {
    impacts: new Array<Descriptor.Descriptor.Value<typeof Impact>>(),
    honks: new Array<Descriptor.Descriptor.Value<typeof Honk>>(),
    cries: new Array<Descriptor.Descriptor.Value<typeof Cry>>(),
    lightning: new Array<Descriptor.Descriptor.Value<typeof Lightning>>(),
    explosions: new Array<Descriptor.Descriptor.Value<typeof Explosion>>(),
    whistles: new Array<Descriptor.Descriptor.Value<typeof Whistle>>(),
    airBrakes: new Array<Descriptor.Descriptor.Value<typeof AirBrake>>(),
    shots: new Array<Descriptor.Descriptor.Value<typeof Shot>>(),
  }
  const listen = Game.Schedule(
    Game.System(
      "Test/Listen",
      {
        events: {
          impacts: Game.System.readEvent(Impact),
          honks: Game.System.readEvent(Honk),
          cries: Game.System.readEvent(Cry),
          lightning: Game.System.readEvent(Lightning),
          explosions: Game.System.readEvent(Explosion),
          whistles: Game.System.readEvent(Whistle),
          airBrakes: Game.System.readEvent(AirBrake),
          shots: Game.System.readEvent(Shot),
        },
      },
      ({ events }) => {
        heard.impacts.push(...events.impacts.all())
        heard.honks.push(...events.honks.all())
        heard.cries.push(...events.cries.all())
        heard.lightning.push(...events.lightning.all())
        heard.explosions.push(...events.explosions.all())
        heard.whistles.push(...events.whistles.all())
        heard.airBrakes.push(...events.airBrakes.all())
        heard.shots.push(...events.shots.all())
      },
    ),
  )
  const cast = runtime.inspect(World)
  const cleared = keepOnly(
      new Set<number>([...cast.vehicles, ...cast.peds, ...cast.animals].map((body) => body.id)),
      options.alone === true,
    ),
    clears = options.alone === true || options.carless === true
  const run = (frames: number, each: (frame: number) => void = () => {}) => {
    for (let i = 0; i < frames; i++) {
      const ran = clears ? runtime.tick(update, cleared, listen) : runtime.tick(update, listen)
      assert.ok(ran.ok, JSON.stringify(ran))
      each(i)
    }
  }
  return {
    runtime,
    run,
    heard,
    world: () => ({ ...runtime.inspect(World), ...runtime.inspect(TrainWorld) }),
    view: () => runtime.inspect(PlayerView),
  }
}

const battisti = graph.trafficEdges.filter((e) => roadOf(e).name === "Via Cesare Battisti")
const inFront = edgeIndex(battisti).nearest(-412, 438)
/**
 * Via Cesare Battisti eastbound in front of the Carabinieri: the traffic edge of that road nearest
 * (-412, 438), found by geometry so the fixtures survive map rebuilds. ~40 m of clear, almost straight
 * road with the next edge (`BATTISTI_STRAIGHT`), both verges walkable.
 */
export const BATTISTI: Step = { edge: inFront, forward: facesForward(inFront, 0) }
/** The traffic edge leaving the end of `step` that carries on most nearly straight. */
export const straightOn = (step: Step): Step => {
  const node = endNode(step.edge, step.forward),
    here = laneOf(step.edge, step.forward)
  const along = (next: Step) => {
    const there = laneOf(next.edge, next.forward)
    return here.dx * there.dx + here.dy * there.dy
  }
  const options = graph
    .edgesAt(node)
    .filter((e) => e !== step.edge && isTrafficEdge(e))
    .map((e) => ({ edge: e, forward: graph.edgeA(e) === node }))
  return options.reduce((best, next) => (along(next) > along(best) ? next : best))
}

const onward = straightOn(BATTISTI)
/**
 * The ~40 m of the street along BATTISTI's edge and the next, taken as one straight lane: the street bows under a metre off it,
 * so a car driven blind down it keeps to its side, and the verges beside it are walkable.
 */
export const BATTISTI_STRAIGHT: Lane = (() => {
  const { x, y } = laneOf(BATTISTI.edge, BATTISTI.forward),
    end = endNode(onward.edge, onward.forward),
    way = { x: graph.nodeX(end) - x, y: graph.nodeY(end) - y },
    length = Vec2.length(way),
    dx = way.x / length,
    dy = way.y / length
  return { x, y, dx, dy, length, rx: dy, ry: -dx }
})()
/** The route of someone `at` m down BATTISTI's straight and `side` m right of it, whose walk goes on along the straight, not the bow of the street's edge there. */
export const alongBattisti = (at: number, side: number): Step & { readonly side: number } => {
  const step = at <= graph.edgeLength(BATTISTI.edge) ? BATTISTI : onward,
    { x, y, rx, ry } = laneOf(step.edge, step.forward),
    p = lanePoint(BATTISTI_STRAIGHT, at, side)
  return { ...step, side: (p.x - x) * rx + (p.y - y) * ry }
}
/** The start of the BATTISTI lane, heading down its straight. */
export const ON_BATTISTI = {
  ...lanePoint(BATTISTI_STRAIGHT, 0, laneSide(BATTISTI, "panda")),
  angle: Ops.atan2(BATTISTI_STRAIGHT.dy, BATTISTI_STRAIGHT.dx),
}

/** A house wall on Via Cesare Battisti, (-435.2, 453.9) -> (-424.5, 451.9), the house to its north. */
const WALL_A = { x: -435.2, y: 453.9 },
  WALL_B = { x: -424.5, y: 451.9 }
const ALONG = {
  x: (WALL_B.x - WALL_A.x) / Vec2.distance(WALL_A, WALL_B),
  y: (WALL_B.y - WALL_A.y) / Vec2.distance(WALL_A, WALL_B),
}
/** The house wall's unit normal, pointing into the house. */
export const INTO = { x: -ALONG.y, y: ALONG.x }
/** The house wall's middle. */
export const MID = { x: (WALL_A.x + WALL_B.x) / 2, y: (WALL_A.y + WALL_B.y) / 2 }
/** Signed distance from the house wall's line, m (positive inside the house). */
export const depth = (p: { readonly x: number; readonly y: number }) =>
  (p.x - MID.x) * INTO.x + (p.y - MID.y) * INTO.y
/** The point `out` metres in front of the house wall's middle. */
export const facing = (out: number) => ({ x: MID.x - INTO.x * out, y: MID.y - INTO.y * out })
/** Heading square on into the house wall. */
export const TOWARD = Ops.atan2(INTO.y, INTO.x)
/** Heading along the house wall, its left side to the wall. */
export const BESIDE = Ops.atan2(ALONG.y, ALONG.x)
/** 30 m out from the house wall: where the player watches a scene there from. */
export const FAR = { ...facing(30), angle: 0 }

/** The point beside a panda's left (driver's) or right door. */
export const door = (car: PoseValue, side: 1 | -1 = 1): PoseValue => {
  const off = side * (VEHICLES.panda.width / 2 + 0.6)
  return {
    x: car.x - Ops.sin(car.angle) * off,
    y: car.y + Ops.cos(car.angle) * off,
    angle: car.angle,
  }
}

/** Whether a person at `p` is clear of walk walls (2 cm of slack). */
export const walkClear = (p: { readonly x: number; readonly y: number }) =>
  clearOf(wallsAlong("land", p.x, p.y, 0, 0, 1), p.x, p.y, PERSON_RADIUS, 0.02)

/**
 * An unmanned vehicle at `pose` already rolling at `speed` along its heading, its controls held at `throttle` and `steer`: on the
 * level `level` (m a.s.l.: a bridge's deck), or at grade.
 */
export const rolling = (
  model: VehicleModel,
  pose: PoseValue,
  speed: number,
  throttle: number,
  steer = 0,
  level?: number,
) =>
  Game.Command.spawn(
    [Vehicle, { model, color: 0x8b8170 }],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: Ops.cos(pose.angle) * speed, vy: Ops.sin(pose.angle) * speed, spin: 0 }],
    [CarInput, { throttle, steer, handbrake: false }],
    [Chassis, rollingChassis(model, pose, speed, level)],
    [Damage, UNDAMAGED],
  )

/** A destroyed `model` parked at `pose`, burning, that blows up at step `fuse`. */
export const burning = (model: VehicleModel, pose: PoseValue, fuse: number) =>
  Game.Command.spawn(
    [Vehicle, { model, color: 0x8b8170 }],
    [Pose, pose],
    [PrevPose, pose],
    [Motion, { vx: 0, vy: 0, spin: 0 }],
    [CarInput, { throttle: 0, steer: 0, handbrake: true }],
    [Chassis, rollingChassis(model, pose, 0)],
    [Damage, { ...UNDAMAGED, amount: 1, fuse }],
  )

/** A traffic car on Via Cesare Battisti, eastbound, at `at` (the lane's start by default), standing or rolling at `speed` m/s. */
export const battistiTraffic = (color: number, at: PoseValue = ON_BATTISTI, speed = 0) =>
  trafficCar(
    "panda",
    color,
    at,
    speed,
    { ...BATTISTI, side: laneSide(BATTISTI, "panda") },
    nextTrafficEdge(
      endNode(BATTISTI.edge, BATTISTI.forward),
      BATTISTI.edge,
      "panda",
      Random.make(1),
    ),
  )

/** Step length of the headless drives, s. */
export const DT = 1 / 60
/** Level test ground at 100 m. */
export const flat: Ground = () => 100

/** A vehicle's pose, motion and chassis as `drive` steps them. */
export interface DriveState {
  readonly pose: PoseValue
  readonly motion: { readonly vx: number; readonly vy: number; readonly spin: number }
  readonly chassis: ChassisValue
}
/** A driver's controls: throttle and steer in [-1, 1], the handbrake. */
export interface Pedals {
  readonly throttle: number
  readonly steer: number
  readonly handbrake: boolean
}

/**
 * A vehicle driven by `input` for `frames` steps on `ground` (no walls, `advance` alone), starting at the origin heading east at
 * `speed`, under `handling`, on `surface` as wet and snowy as `weather` (dry when omitted), its engine
 * worn by `wear`.
 */
export const drive = (
  model: VehicleModel,
  frames: number,
  input: (frame: number, state: DriveState) => Pedals,
  options: {
    readonly speed?: number
    readonly ground?: Ground
    readonly surface?: Surface
    readonly weather?: GroundWeather
    readonly chassis?: Partial<ChassisValue>
    readonly handling?: HandlingValue
    readonly wear?: Wear
    readonly each?: (frame: number, state: DriveState, result: StepResult) => void
  } = {},
): DriveState => {
  const ground = options.ground ?? flat,
    pose = { x: 0, y: 0, angle: 0 },
    speed = options.speed ?? 0
  let state: DriveState = {
    pose,
    motion: { vx: speed, vy: 0, spin: 0 },
    chassis: {
      ...settle(model, pose, ground),
      gear: gearFor(VEHICLES[model], speed),
      ...options.chassis,
    },
  }
  for (let frame = 0; frame < frames; frame++) {
    const { body, steer, gearbox, result } = advance(
      model,
      state,
      input(frame, state),
      frame,
      DT,
      ground,
      () => options.surface ?? "asphalt",
      options.handling,
      () => options.weather ?? DRY,
      options.wear,
    )
    state = {
      pose: { x: body.x, y: body.y, angle: body.angle },
      motion: { vx: body.vx, vy: body.vy, spin: body.spin },
      chassis: {
        z: body.z,
        vz: body.vz,
        pitch: body.pitch,
        pitchRate: body.pitchRate,
        roll: body.roll,
        rollRate: body.rollRate,
        steer,
        ...gearbox,
      },
    }
    options.each?.(frame, state, result)
  }
  return state
}
/** Speed along the heading, m/s. */
export const forward = (s: DriveState) =>
  s.motion.vx * Ops.cos(s.pose.angle) + s.motion.vy * Ops.sin(s.pose.angle)
