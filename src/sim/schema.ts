import { Clock, Descriptor, Entity, Schema } from "@typeonce/ritmo"
import type { InputCapture } from "@typeonce/ritmo-browser"
import { Random } from "@typeonce/ritmo-math"
import * as v from "valibot"

import type { PlayerControls } from "./controls.ts"
import type { HandlingKey } from "./handling.ts"
import { interactionState } from "./interaction-state.ts"
import type { Surface } from "./map/surface.ts"
import { CROSSING_PHASES, RUN_STATES, TRAIN_MODELS } from "./rail/models.ts"
import { Plan } from "./sky/plan-codec.ts"
import { type Regime, REGIMES } from "./sky/regimes.ts"
import { VEHICLE_MODELS, type VehicleModel } from "./vehicles.ts"

/**
 * World conventions: x = east, y = north, metres from the map origin
 * (`MAP.origin`). Angles are radians counter-clockwise from east.
 */
export const Root = Schema.defineRoot("Lunigiana")

/** A finite number: a save is JSON, which cannot carry `NaN` or `Infinity`. */
const finite = v.pipe(v.number(), v.finite())
/** A safe integer: step counts, colours, indices. */
const integer = v.pipe(v.number(), v.safeInteger())
/** A stored entity handle, checked by Ritmo's guard (`Entity.isHandle`); it never proves the entity is alive. */
const handle = <H>(isHandle: (raw: unknown) => raw is H) => v.pipe(v.unknown(), v.guard(isHandle))

/** The one fixed step: Clock resource, FixedLoop and replays all use it. */
export const STEP = Clock.hz(60)

const PoseCodec = v.object({ x: finite, y: finite, angle: finite })

/** Where a body is and which way it faces. */
export const Pose = Descriptor.ConstructedComponent(PoseCodec)("Lunigiana/Pose")
/** Pose at the start of the current step, for render interpolation. */
export const PrevPose = Descriptor.ConstructedComponent(PoseCodec)("Lunigiana/PrevPose")
/** A Pose (or PrevPose) value. */
export type PoseValue = Descriptor.Descriptor.Value<typeof Pose>
/** World-frame velocity (m/s) and yaw rate (rad/s). */
export const Motion = Descriptor.ConstructedComponent(
  v.object({ vx: finite, vy: finite, spin: finite }),
)("Lunigiana/Motion")

/** The one human-controlled person. */
export const Player = Descriptor.Tag("Lunigiana/Player")
/** A person's age group: a child (always out with a grown-up), an adult or an elder. */
export const AGES = ["kid", "adult", "elder"] as const
/** An age group. */
export type Age = (typeof AGES)[number]
/** What a person wears below the shirt: trousers, shorts (bare shins), a skirt, or a dress (the skirt in the shirt's colour). */
const OUTFITS = ["trousers", "shorts", "skirt", "dress"] as const
/** An outfit. */
export type Outfit = (typeof OUTFITS)[number]
/** A person's hair: short, long (to the shoulders), a bun, bald (skin on top) or under a flat cap. */
const HAIRDOS = ["short", "long", "bun", "bald", "cap"] as const
/** A hairdo. */
export type Hairdo = (typeof HAIRDOS)[number]
/**
 * A person's look and build: skin, hair, shirt and `pants` (the trousers, shorts or skirt) as sRGB hex colours; age group, sex
 * (it sets the voice), outfit, hairdo, and standing height in metres.
 */
export const Person = Descriptor.ConstructedComponent(
  v.object({
    skin: integer,
    hair: integer,
    shirt: integer,
    pants: integer,
    age: v.picklist(AGES),
    female: v.boolean(),
    outfit: v.picklist(OUTFITS),
    hairdo: v.picklist(HAIRDOS),
    height: finite,
  }),
)("Lunigiana/Person", { immutable: true })
/** A Person value. */
export type Look = Descriptor.Descriptor.Value<typeof Person>
/** What a `Passenger` is doing; see `Pedestrian`. */
const PASSENGER_MOODS = ["wait", "board", "alight"] as const
/** What a pedestrian is doing; see `Pedestrian`. */
const MOODS = [
  "walk",
  "errand",
  "chat",
  "look",
  "shock",
  "gather",
  "flee",
  ...PASSENGER_MOODS,
] as const
/** A pedestrian's mood. */
export type Mood = (typeof MOODS)[number]
/**
 * A non-player person and what it is doing until step `until`, about the point (fx, fy):
 * - `walk`: along its route; it stops to chat only from step `until` on;
 * - `errand`: standing, facing (fx, fy): a shop's door, on an errand;
 * - `chat`: standing, talking with the person at (fx, fy);
 * - `look`: standing, watching (fx, fy) in alarm: a speeding car, a crash, a horn, someone running away;
 * - `shock`: frozen, hands to the head, at a death at (fx, fy);
 * - `gather`: going to stand by a victim at (fx, fy);
 * - `flee`: running along its route away from (fx, fy);
 * - `wait`: a `Passenger` standing on its platform, facing the track at (fx, fy);
 * - `board`: a `Passenger` walking to the door at (fx, fy) of the train standing at its platform;
 * - `alight`: a `Passenger` off a train, or leaving its platform, walking to (fx, fy) on the way off to its route.
 *
 * Waiting, boarding and alighting last until something changes them, as walking does: `until` is 0.
 * `blocked` counts the steps it has been getting nowhere.
 */
export const Pedestrian = Descriptor.ConstructedComponent(
  v.object({
    mood: v.picklist(MOODS),
    until: integer,
    blocked: integer,
    fx: finite,
    fy: finite,
  }),
)("Lunigiana/Pedestrian")
/** A Pedestrian value. */
export type PedestrianValue = Descriptor.Descriptor.Value<typeof Pedestrian>
/**
 * Walks with `leader`, a pedestrian, `side` m to its right and `back` m behind it: a child with a parent, a partner, a dog on a
 * lead. Its own route or roaming takes over when the leader is gone, down or dead.
 */
export const Follows = Descriptor.ConstructedComponent(
  v.object({
    leader: handle(Entity.isHandle(Root, Pedestrian)),
    side: finite,
    back: finite,
  }),
)("Lunigiana/Follows")
/**
 * A pedestrian on the platform of `station` (an index into `MAP.railway.stations`): waiting for the line's AI train or walking to
 * its door, or, `leaving`, off a train or knocked down there and walking the platform's way off (rail/passengers.ts). Taken off
 * once it has left the platform, or lies dead.
 */
export const Passenger = Descriptor.ConstructedComponent(
  v.object({ station: integer, leaving: v.boolean() }),
)("Lunigiana/Passenger", { immutable: true })
/**
 * A pedestrian who saw a person killed by a vehicle, or came on one lying dead: when its flight from the car ends it is shocked,
 * and when its shock ends it decides whether to stand by the body (`gather`, only in sight) or run (`flee`). Saved, so the
 * decision survives a save.
 */
export const Witness = Descriptor.Tag("Lunigiana/Witness")
/** Knocked to the ground until step `until` (the player, a pedestrian or an animal). */
export const Down = Descriptor.ConstructedComponent(v.object({ until: integer }))("Lunigiana/Down")
/**
 * Killed at step `since`: a pedestrian or an animal by a vehicle, anyone on foot by a train, anyone on foot near a blast, or the
 * player in the wreck, by an explosion. It lies where it fell, always `Down`, and never gets up; the player is brought back to
 * the start (`Respawn`).
 */
export const Dead = Descriptor.ConstructedComponent(v.object({ since: integer }))("Lunigiana/Dead")
const interactions = interactionState(Entity.isHandle(Root, Pedestrian), Player, Pedestrian)
/** Saved body-drag and insult state, including the exchange the audio host voices. */
export const { BodyDrag, Insulted } = interactions
const FISTS = ["left", "right"] as const
const STRIKES = [...FISTS, "heavy", "kick"] as const
/** A committed melee strike. */
export type Strike = (typeof STRIKES)[number]
/** Full health for a character who has not taken melee damage. */
export const FULL_HEALTH = 100
/** Melee health and the next light strike in the sequence; absent until first used or hit. */
export const Fighter = Descriptor.ConstructedComponent(
  v.object({
    health: v.pipe(integer, v.minValue(0), v.maxValue(FULL_HEALTH)),
    next: v.picklist([...FISTS, "kickLeft", "kickRight"]),
  }),
)("Lunigiana/Fighter")
const timing = { since: integer, until: integer }
const timed = v.object(timing)
const timedStrike = v.object({ ...timing, kind: v.picklist(STRIKES) })
/** The person's temporary combat phase, timed in fixed simulation steps. */
export const CombatMove = Descriptor.EntityState("Lunigiana/CombatMove", {
  windup: timedStrike,
  recovery: timedStrike,
  guard: timed,
  dodge: timed,
  counter: timed,
  stagger: timed,
  fall: v.object({ ...timing, fx: finite, fy: finite }),
})
/** A CombatMove value. */
export type CombatMoveValue = Descriptor.Descriptor.Value<typeof CombatMove>
/** The attacker a pedestrian remembers, its response, its first reaction step and when it gives up. */
export const Grudge = Descriptor.ConstructedComponent(
  v.object({
    attacker: handle(Entity.isHandle(Root, Player)),
    retaliates: v.boolean(),
    ready: integer,
    until: integer,
  }),
)("Lunigiana/Grudge")

/**
 * Standing or swimming in a river or stream (the player on foot, a pedestrian or an animal): `swimming` once the water lifts it
 * off its feet or the current takes them from under it, else wading. While it has this it is in the water under a bridge, not on
 * its deck. Saved; `Wade` sets it.
 */
export const InWater = Descriptor.ConstructedComponent(v.object({ swimming: v.boolean() }))(
  "Lunigiana/InWater",
)

/**
 * The ground a person or an animal stands on, m a.s.l. (GLOSSARY.md), where its pose is once the step's moves are done: kept from
 * step to step on the level it was on (`settleFooting`), so someone on the track over a road tunnel or under a road bridge is on the
 * track, and someone in the tunnel or on the bridge is not; swimming, where its feet hang in the water (`feetAfloat`). For the
 * player driving, the ground under the vehicle on its wheels'
 * ground, or the rail head under the train's active cab. Every person and animal has one from its spawn (`firstFooting`); see
 * ./footing.ts.
 */
export const Footing = Descriptor.ConstructedComponent(v.object({ z: finite }))("Lunigiana/Footing")
/** A Footing value. */
export type FootingValue = Descriptor.Descriptor.Value<typeof Footing>

/** Animal species: dogs and cats in the villages, cows and pigs on the farms. */
const SPECIES = ["dog", "cat", "cow", "pig"] as const
/** A species. */
export type Species = (typeof SPECIES)[number]
/** An animal: its species, coat and patch colours (sRGB hex; the patch is the coat on a plain coat), and size (× its species' usual). */
export const Animal = Descriptor.ConstructedComponent(
  v.object({
    species: v.picklist(SPECIES),
    coat: integer,
    patch: integer,
    size: finite,
  }),
)("Lunigiana/Animal", { immutable: true })
/** An Animal value. */
export type AnimalValue = Descriptor.Descriptor.Value<typeof Animal>
/**
 * What an animal is doing until step `until`: standing (`idle`: grazing, sniffing, sitting), walking to (tx, ty), or fleeing
 * from (tx, ty); it keeps near its home (hx, hy).
 */
export const Roam = Descriptor.ConstructedComponent(
  v.object({
    mood: v.picklist(["idle", "walk", "flee"]),
    until: integer,
    hx: finite,
    hy: finite,
    tx: finite,
    ty: finite,
  }),
)("Lunigiana/Roam")
/** A Roam value. */
export type RoamValue = Descriptor.Descriptor.Value<typeof Roam>

/** A car, van or truck of one model and paint colour. */
export const Vehicle = Descriptor.ConstructedComponent(
  v.object({ model: v.picklist(VEHICLE_MODELS), color: integer }),
)("Lunigiana/Vehicle", { immutable: true })
/**
 * What the driver of a vehicle or a train is doing this step: throttle and steer in [-1, 1] and the handbrake. A train's lever is
 * the throttle (along its motion power, against it the brake; steer unused) and its handbrake the emergency brake.
 */
export const CarInput = Descriptor.ConstructedComponent(
  v.object({ throttle: finite, steer: finite, handbrake: v.boolean() }),
)("Lunigiana/CarInput")
/**
 * A vehicle's body beyond its planar Pose and Motion: the elevation of its centre of mass (m a.s.l.)
 * and vertical speed, pitch (nose up +) and roll (left side up +) with their rates (rad, rad/s; the
 * body turns yaw, then pitch, then roll), the road wheels' steering angle (rad, left +), the gear
 * (index into the gearbox's ratios; −1 reverse) and the step at which the current shift ends.
 */
export const Chassis = Descriptor.ConstructedComponent(
  v.object({
    z: finite,
    vz: finite,
    pitch: finite,
    pitchRate: finite,
    roll: finite,
    rollRate: finite,
    steer: finite,
    gear: integer,
    shiftUntil: integer,
  }),
)("Lunigiana/Chassis")
/** A Chassis value. */
export type ChassisValue = Descriptor.Descriptor.Value<typeof Chassis>
/**
 * How wrecked a vehicle is: the share of its durability its crashes have used up (`amount`, from 0 as new to 1 destroyed: the
 * engine is dead and it burns); its latest crash: the barrier-equivalent speed of its hardest hit (m/s; 0 before any), the step of
 * its first and what it struck (another vehicle's or an animal's entity id, −1 a wall or the ground), so the further contacts of one crash cost
 * only what a harder hit adds; its fire: the step it blows up (`fuse`, 0 until it burns) and whether it has (`exploded`: a
 * charred shell); and whether water over its air intake has drowned its engine (`drowned`: hydrolocked, as dead as a destroyed
 * one's, though it does not burn). Stages, durability and what damage costs the engine are in damage.ts.
 */
export const Damage = Descriptor.ConstructedComponent(
  v.object({
    amount: finite,
    crash: finite,
    since: integer,
    struck: integer,
    fuse: integer,
    exploded: v.boolean(),
    drowned: v.boolean(),
  }),
)("Lunigiana/Damage")
/** A Damage value. */
export type DamageValue = Descriptor.Descriptor.Value<typeof Damage>
/** An AI-driven vehicle (it follows its Route). */
export const Traffic = Descriptor.Tag("Lunigiana/Traffic")
/**
 * Progress along the map graph (`graph` in ./map/index.ts): the current edge,
 * the travel direction (a -> b when `forward`), and the lateral offset from the
 * centreline in metres (positive = right of travel).
 */
export const Route = Descriptor.ConstructedComponent(
  v.object({ edge: integer, forward: v.boolean(), side: finite }),
)("Lunigiana/Route")
/** A Route value. */
export type RouteValue = Descriptor.Descriptor.Value<typeof Route>
/**
 * An AI driver's plan beyond its Route: the edge it takes after the current
 * one (a -> b when `nextForward`), the steps it has been stuck, the step
 * until which it reverses to get unstuck, how many times it has had to, and its
 * move while it turns round in the road (0 for none, ±1 forward, ±2 backing up,
 * + turning left: systems/turning.ts);
 * a bus's, the bus stop it stood at last until it is past it (its index in
 * `MAP.busStops`, −1 for none: `stopFor` in bus-stops.ts) and the step it
 * pulls away from there.
 */
export const Autopilot = Descriptor.ConstructedComponent(
  v.object({
    next: integer,
    nextForward: v.boolean(),
    stuck: integer,
    reverseUntil: integer,
    tries: integer,
    turning: v.picklist([0, 1, -1, 2, -2]),
    stop: integer,
    leaves: integer,
  }),
)("Lunigiana/Autopilot")
/** An Autopilot value. */
export type AutopilotValue = Descriptor.Descriptor.Value<typeof Autopilot>
/** A vehicle the player has already entered once (it scored a theft). */
export const Stolen = Descriptor.Tag("Lunigiana/Stolen")
/**
 * A vehicle that has stood frozen beyond the player's reach (`inReach`) since it last stepped: back in reach, `VehiclePhysics`
 * floats it on whatever water rose round it meanwhile before reading its air intake, and takes this off. Saved.
 */
export const Frozen = Descriptor.Tag("Lunigiana/Frozen")
/**
 * A car the spots' hash parked on `spot` (an index into `MAP.spawns.parked`; population/parked.ts), never entered since: the
 * spot counts as taken while it stands, and while it is as it was parked it goes once the player is far. Entering it takes this
 * off, so the spot can fill again. Immutable.
 */
export const Parked = Descriptor.ConstructedComponent(v.object({ spot: integer }))(
  "Lunigiana/Parked",
  { immutable: true },
)
/** The player is in this vehicle or train (each has the controls the player works, `CarInput`). */
export const Driving = Descriptor.ConstructedComponent(
  v.object({ vehicle: handle(Entity.isHandle(Root, CarInput)) }),
)("Lunigiana/Driving")

/** A train of one model (`TRAINS` in rail/models.ts), what it is (immutable). */
export const Train = Descriptor.ConstructedComponent(v.object({ model: v.picklist(TRAIN_MODELS) }))(
  "Lunigiana/Train",
  { immutable: true },
)
/**
 * Where a train is on its line (`LINES` in rail/lines.ts): the arc length `s` (m) of its active cab's
 * nose, `prev` its s at the start of this step (for render interpolation: every writer that moves it
 * at once sets `prev = s`), its speed `v` toward +s (m/s), which way the active cab faces (`facing`:
 * the train's body runs from s back to s − facing × its length), and its eased `power` (−1…1, + toward
 * the facing) and `brake` (0…1 of the emergency rate). Its controls are a `CarInput`.
 */
export const TrainMotion = Descriptor.ConstructedComponent(
  v.object({
    line: integer,
    s: finite,
    prev: finite,
    v: finite,
    facing: v.picklist([1, -1]),
    power: finite,
    brake: finite,
  }),
)("Lunigiana/TrainMotion")
/** A TrainMotion value. */
export type TrainMotionValue = Descriptor.Descriptor.Value<typeof TrainMotion>
/**
 * An AI train's driver: the way it runs along its line (`dir`, +1 toward +s), the station it calls at next (`stop`, an index
 * into `MAP.railway.stations`; −1 past its last), and what it is doing (`state`, rail/lookout.ts) and `until` which step:
 * dwelling at that station until it leaves, standing sounding the horn for something on the track ahead until it creeps on,
 * and otherwise (running, braking to a stand for it, creeping on) the step its next alarm is due from.
 */
export const TrainRun = Descriptor.ConstructedComponent(
  v.object({
    dir: v.picklist([1, -1]),
    stop: integer,
    state: v.picklist(RUN_STATES),
    until: integer,
  }),
)("Lunigiana/TrainRun")
/** A TrainRun value. */
export type TrainRunValue = Descriptor.Descriptor.Value<typeof TrainRun>

/** Simulation time. */
export const Time = Clock.resource("Lunigiana/Time", STEP)
/** The world's random stream (saved, so runs replay). */
export const Rng = Descriptor.ConstructedResource(Random.codec)("Lunigiana/Rng")
/**
 * The parked cars: their `seed`, the game's own (`?seed=N`), never changed, which with a spot's place decides whether the spot
 * holds a car and which (population/parked.ts), so a street looks the same each time the player comes back; and the spots whose
 * car was wrecked and has gone (`wrecked`, in the order they went), which hold no car again in this game. Saved.
 */
export const Parking = Descriptor.ConstructedResource(
  v.object({ seed: integer, wrecked: v.array(integer) }),
)("Lunigiana/Parking")
/** The gaps vehicles left in fences and hedges (`breaches.ts`), in the order they were made, until each mends. Saved. */
export const Breaches = Descriptor.ConstructedResource(
  v.array(v.object({ x: finite, y: finite, r: finite, since: integer })),
)("Lunigiana/Breaches")
/** Counts of the vehicles stolen and the people knocked down. Saved; the HUD shows neither. */
export const Score = Descriptor.ConstructedResource(
  v.object({ stolen: integer, knocked: integer }),
)("Lunigiana/Score")
/**
 * Net quarter turns of the camera to the left of its home seat (any integer, mod 4 is the heading;
 * see `screenAxes`); driving, while the camera follows the car, the seat nearest the car's heading,
 * which the player gets out to. Saved: the on-foot keys depend on it.
 */
export const View = Descriptor.ConstructedResource(v.object({ turns: integer }))("Lunigiana/View")
/**
 * Every vehicle's handling knobs (`HANDLING` in handling.ts): multipliers, shares and switches over the
 * vehicles' real data, at `DEFAULT_HANDLING` in a new game. Saved, so a run replays with the handling
 * it was played with; set only through `SetHandling`.
 */
export const Handling = Descriptor.ConstructedResource(
  v.object({
    grip: finite,
    looseGround: finite,
    weatherGrip: finite,
    power: finite,
    brakes: finite,
    drag: finite,
    abs: finite,
    stability: finite,
    selfRighting: finite,
    traction: finite,
    steering: finite,
    steeringRate: finite,
    weightTransfer: finite,
    antiRoll: finite,
    stiffness: finite,
    damping: finite,
  } satisfies Record<HandlingKey, typeof finite>),
)("Lunigiana/Handling")
/** A request to set one handling knob, sent by the host's handling store (the settings, the dev debug menu); `ApplyHandling` keeps it in range. Not saved. */
export const SetHandling = Descriptor.Event<{
  readonly key: HandlingKey
  readonly value: number
}>()("Lunigiana/SetHandling")

/**
 * The game's date and time of day: whole Unix UTC `seconds`, and the game seconds each step adds
 * (`rate`: 1 in play, a game minute per real second; 0 stands the day still; the dev menu runs it up to
 * an hour a step). Saved; set only through `SetClock`.
 */
export const GameClock = Descriptor.ConstructedResource(
  v.object({ seconds: integer, rate: integer }),
)("Lunigiana/GameClock")
/** A GameClock value. */
export type GameClockValue = Descriptor.Descriptor.Value<typeof GameClock>
/** The weather's own random stream (saved), apart from `Rng` so the weather never changes traffic, people or animals. */
export const WeatherRng = Descriptor.ConstructedResource(Random.codec)("Lunigiana/WeatherRng")
/** The railway's own random stream (saved): where the first trains stand, the dwells and the layovers, apart from `Rng` so trains never change traffic, people or animals. */
export const RailRng = Descriptor.ConstructedResource(Random.codec)("Lunigiana/RailRng")
/**
 * Each line's service (`LINES` in rail/lines.ts, in its order): the step its next train may enter (`due`; null while one runs
 * on it, or with no service) and the end it enters from (`from`: 0 the line's start, 1 its end). Saved.
 */
export const Railway = Descriptor.ConstructedResource(
  v.array(v.object({ due: v.nullable(integer), from: v.picklist([0, 1]) })),
)("Lunigiana/Railway")
/** A Railway value. */
export type RailwayValue = Descriptor.Descriptor.Value<typeof Railway>
/**
 * Each level crossing's cycle (`CROSSINGS` in rail/crossings.ts, in its order): its `phase` since step `since`, its arms' share
 * down then (`from`, 0 up … 1 down, read only while they lower or rise), and the last step a train `demanded` it. Saved;
 * `crossingAt` says what it shows.
 */
export const LevelCrossings = Descriptor.ConstructedResource(
  v.array(
    v.object({
      phase: v.picklist(CROSSING_PHASES),
      since: integer,
      from: finite,
      demanded: integer,
    }),
  ),
)("Lunigiana/LevelCrossings")
/**
 * The weather (sky/weather.ts): the weather `seed` the game drew it from (`WeatherRng`'s first state,
 * never changed; each day's plan draws from it and the day alone), the `regime` it is moving toward (the
 * day's plan's at this hour, or the one the dev menu `forced`). Then what eases toward the regime's
 * targets: the sky's `cloud` cover (0…1), `precip` (mm/h liquid-equivalent at sea level; `orographic`
 * scales it with height), `storm` (thunderstorm activity 0…1), the `wind` at 10 m on low ground (m/s;
 * up to 98 m a.s.l., where `windAt` grows it no more) and its `windAngle` (rad counter-clockwise from
 * east, where the air moves), the `gust` factor (≥ 1, peak over mean), `fog` (the regime's mist and low
 * cloud, 0…1) and the air's temperature `anomaly` (°C over the normal). Then the ground: its wetness `wet` (0…1, where no snow lies) and the `snowLine` (m
 * a.s.l., the lowest ground with snow cover; `NO_SNOW` when none lies). The thunderstorm cell's centre
 * (`cellX`, `cellY`, m; far off the map when no storm is near). Last the day's `plan`. Saved; forced only
 * through `SetWeather`.
 */
export const Weather = Descriptor.ConstructedResource(
  v.object({
    seed: integer,
    regime: v.picklist(REGIMES),
    forced: v.boolean(),
    cloud: finite,
    precip: finite,
    storm: finite,
    wind: finite,
    windAngle: finite,
    gust: finite,
    fog: finite,
    anomaly: finite,
    wet: finite,
    snowLine: finite,
    cellX: finite,
    cellY: finite,
    plan: Plan,
  }),
)("Lunigiana/Weather")
/** A Weather value. */
export type WeatherValue = Descriptor.Descriptor.Value<typeof Weather>
/**
 * What the rivers carry (water/flow.ts): the catchments' water, mm over them, as snow lying, in the soil, running off quickly and in
 * the ground, and the soil's lowest level this dry season (`low`, which the woods' drought reads). Every river and stream runs at the discharge per km² it gives (`specificDischarge`) times its own catchment. Saved.
 */
export const Rivers = Descriptor.ConstructedResource(
  v.object({
    snow: finite,
    soil: finite,
    low: finite,
    quick: finite,
    slow: finite,
  }),
)("Lunigiana/Rivers")
/** A Rivers value. */
export type RiversValue = Descriptor.Descriptor.Value<typeof Rivers>
/** A day's plan (`WeatherValue["plan"]`). */
export type PlanValue = WeatherValue["plan"]
/**
 * A request to set the game time (Unix UTC seconds) and/or its rate (game seconds per step), from two
 * senders: the host, which holds the clock at rate 0 behind the title card and sends rate 1 when the
 * player dismisses it (`holdClock`, hud/title.ts), and the dev debug menu. `ApplyClock` keeps both in
 * range. Not saved.
 */
export const SetClock = Descriptor.Event<{ readonly seconds?: number; readonly rate?: number }>()(
  "Lunigiana/SetClock",
)
/** A request from the dev debug menu to force a regime or hand the weather back to its day's plan (`regime` null), `settle` jumping straight to the targets; `ApplyWeather` checks it. Not saved. */
export const SetWeather = Descriptor.Event<{
  readonly regime: Regime | null
  readonly settle?: boolean
}>()("Lunigiana/SetWeather")

/**
 * A vehicle hit something this step: a wall, another vehicle, a person or an animal (`other`, their entity ids)
 * or the ground (landing hard, rolling over), where (the contact point on a wall, between two
 * vehicles or on the ground, the person's or animal's position), how hard (the closing speed at contact,
 * m/s) and with how much mass behind it (tonnes). A ground hit names the `face` of the body that
 * struck: the wheels bottoming out, the roof, a side, the nose or the tail. A person or animal hit is
 * `fatal` when it killed them. A train is a vehicle that strikes too: a train striking a person or an
 * animal is such a hit with the train as `car`, and a vehicle and a train meeting is a `train` hit, `car`
 * the vehicle and `other` the train, `fatal` when it wrecks the vehicle; two trains meeting are a `train`
 * hit, `car` the striking train and `other` the struck one, and a train against a buffer stop a `wall`
 * hit with the train as `car`. A `wall` hit that broke a fence or a hedge says so (`broke`): `speed` is the car's into it,
 * and `lost` what it cost the car, which its damage reads: the faster the car, the less. Not saved; the audio schedule plays it.
 */
export const Impact = Descriptor.Event<{
  readonly hit: "wall" | "car" | "person" | "animal" | "ground" | "train"
  readonly x: number
  readonly y: number
  readonly speed: number
  readonly mass: number
  readonly car: number
  readonly other?: number
  readonly face?: "under" | "roof" | "side" | "front" | "rear"
  readonly fatal?: boolean
  readonly broke?: { readonly kind: "fence" | "hedge"; readonly lost: number }
}>()("Lunigiana/Impact")
/**
 * A tyre slid this step: wheel `wheel` (index into the model's `wheels`) of vehicle `car`, at its
 * contact point (x, y, z m a.s.l.), sliding at `slip` m/s past the ground (sideways beyond its grip,
 * spinning or locked), `amount` 0…1 how far past its grip, on `surface`, how snow-covered (`snow`, 0…1)
 * the ground is there, at simulation `step`. Not saved; the render lays tyre marks and smoke from it
 * (slush ruts and white spray on snow) and the audio plays the squeal.
 */
export const Skid = Descriptor.Event<{
  readonly car: number
  readonly wheel: number
  readonly x: number
  readonly y: number
  readonly z: number
  readonly slip: number
  readonly amount: number
  readonly surface: Surface
  readonly snow: number
  readonly step: number
}>()("Lunigiana/Skid")
/**
 * An AI train sounds its horn this step at its leading nose (x, y): a moderately long whistle entering a long tunnel, or, when
 * `urgent`, the alarm at something on the track. Not saved; the audio schedule plays it.
 */
export const Whistle = Descriptor.Event<{
  readonly train: number
  readonly x: number
  readonly y: number
  readonly urgent: boolean
}>()("Lunigiana/Whistle")
/**
 * An AI train came to a stand at its station `station` (an index into `MAP.railway.stations`) this step and opens its doors:
 * its passengers for there get off (rail/passengers.ts). Not saved.
 */
export const DoorsOpen = Descriptor.Event<{ readonly train: number; readonly station: number }>()(
  "Lunigiana/DoorsOpen",
)
/** A request from the dev debug menu to call a train onto every line with no AI train on it, now (`ApplyTrains`). Not saved. */
export const SetTrains = Descriptor.Event<{ readonly call: true }>()("Lunigiana/SetTrains")
/**
 * A dev request to put the player at (x, y) facing `angle` (the dev `gta.teleport` hook, which the playtest's drives call), on
 * foot or in the vehicle they drive (`ApplyPlayer`). The step that applies it reads the map there, so the host sends it only once it holds every listed tile
 * over the target ± `STEP_REACH` (map/tiles.ts). Not saved.
 */
export const SetPlayer = Descriptor.Event<{
  readonly x: number
  readonly y: number
  readonly angle: number
}>()("Lunigiana/SetPlayer")
/**
 * The player jumped this step: put somewhere else at once, coming back at the start (`Respawn`) or by a `SetPlayer` request
 * (`ApplyPlayer`), from (x, y), where they stood before. Not saved: `PopulateParked` reads it in the same step.
 */
export const Jump = Descriptor.Event<{ readonly x: number; readonly y: number }>()("Lunigiana/Jump")
/** An AI driver held up for a while sounds the horn, once per stuck episode. Not saved; the audio schedule plays it. */
export const Honk = Descriptor.Event<{
  readonly car: number
  readonly model: VehicleModel
  readonly x: number
  readonly y: number
}>()("Lunigiana/Honk")
/** A bus came to stand at a bus stop this step, at (x, y), and its brakes vented their air: the sigh. */
export const AirBrake = Descriptor.Event<{
  readonly car: number
  readonly x: number
  readonly y: number
}>()("Lunigiana/AirBrake")
/** How someone who cries out feels; see `Cry`. */
const FEELINGS = ["fright", "shock", "anger", "surprise"] as const
/** A feeling. */
export type Feeling = (typeof FEELINGS)[number]
/**
 * Someone cried out this step: the person or animal `who` (its entity id) at (x, y), in `feeling`: `fright` (in danger: a
 * scream, "Aiuto!"; a yelp, a squeal), `shock` (at a death: "Oddio!"), `anger` (at a reckless driver or a shove: "Vai piano!";
 * a dog's bark) or `surprise` (a crash, a horn: "Mamma mia!"). Not saved; the audio schedule voices it.
 */
export const Cry = Descriptor.Event<{
  readonly who: number
  readonly x: number
  readonly y: number
  readonly feeling: Feeling
}>()("Lunigiana/Cry")
/**
 * Lightning this step: a bolt to the ground at (x, y) (m) when `bolt`, else a flash inside the cloud above
 * it; `power` 0…1; `seed` a whole number for the bolt's shape and its thunder; at simulation `step`. Not
 * saved; the render draws it and the audio thunders it.
 */
export const Lightning = Descriptor.Event<{
  readonly x: number
  readonly y: number
  readonly bolt: boolean
  readonly power: number
  readonly seed: number
  readonly step: number
}>()("Lunigiana/Lightning")
/** A Lightning event. */
export type LightningValue = Descriptor.Descriptor.Value<typeof Lightning>
/**
 * A burning wreck (`car`, of `model`) blew up this step at its centre of mass (x, y, and z m a.s.l.). Not saved; the render draws the
 * fireball and the debris, the audio plays the blast.
 */
export const Explosion = Descriptor.Event<{
  readonly car: number
  readonly model: VehicleModel
  readonly x: number
  readonly y: number
  readonly z: number
}>()("Lunigiana/Explosion")

/** Whether a committed punch swung, landed or met a guard. */
export type MeleeContact = "swing" | "hit" | "block"
/** A short positional melee cue, at torso height. */
export const MeleeSound = Descriptor.Event<{
  readonly kind: MeleeContact
  readonly heavy: boolean
  readonly x: number
  readonly y: number
  readonly z: number
}>()("Lunigiana/MeleeSound")

/** This step's controls, copied from the PlayerInput service by InputCapture. Not saved. */
export const Input = Descriptor.TransientResource<PlayerControls>()("Lunigiana/Input")
/** Any snapshot() source of the player's controls: the live devices merged (`mergeControls`, controls.ts), a scripted timeline, a replay. */
export const PlayerInput =
  Descriptor.Service<InputCapture.Source<PlayerControls>>()("Lunigiana/PlayerInput")

export const Game = Schema.bind(
  Schema.fragment({
    components: {
      Pose,
      PrevPose,
      Motion,
      Player,
      Person,
      Pedestrian,
      Follows,
      Passenger,
      Witness,
      Down,
      Dead,
      Fighter,
      CombatMove,
      Grudge,
      Footing,
      Animal,
      Roam,
      Vehicle,
      CarInput,
      Chassis,
      Damage,
      Traffic,
      Route,
      Driving,
      Autopilot,
      Stolen,
      Frozen,
      Parked,
      InWater,
      Train,
      TrainMotion,
      TrainRun,
    },
    resources: {
      Time,
      Rng,
      WeatherRng,
      RailRng,
      Parking,
      Breaches,
      Score,
      View,
      Handling,
      GameClock,
      Weather,
      Rivers,
      Railway,
      LevelCrossings,
      Input,
    },
    events: {
      Impact,
      Honk,
      AirBrake,
      Cry,
      Skid,
      Lightning,
      Explosion,
      MeleeSound,
      Whistle,
      DoorsOpen,
      SetHandling,
      SetClock,
      SetWeather,
      SetTrains,
      SetPlayer,
      Jump,
    },
    requires: [
      Schema.requires(Player, Pose, PrevPose, Motion, Person, Footing),
      Schema.requires(Pedestrian, Pose, PrevPose, Motion, Person, Route, Footing),
      Schema.requires(Animal, Pose, PrevPose, Motion, Roam, Footing),
      Schema.requires(Follows, Pose, PrevPose, Motion),
      Schema.requires(Passenger, Pedestrian),
      Schema.requires(Witness, Pedestrian),
      Schema.requires(Vehicle, Pose, PrevPose, Motion, CarInput, Chassis, Damage),
      Schema.requires(Traffic, Vehicle, Route, Autopilot),
      Schema.requires(Parked, Vehicle),
      Schema.requires(Frozen, Vehicle),
      Schema.requires(Dead, Down),
      Schema.requires(Fighter, Pose, Motion, Footing),
      Schema.requires(CombatMove, Pose, Motion, Footing),
      Schema.requires(Grudge, Pedestrian),
      Schema.requires(InWater, Pose, Motion),
      Schema.requires(Train, TrainMotion, CarInput),
      Schema.requires(TrainRun, Train),
    ],
  }),
  interactions.fragment,
  Root,
)
