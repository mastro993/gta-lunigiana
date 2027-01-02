import { Clock, type HostClock } from "@typeonce/ritmo"
import { InputCapture } from "@typeonce/ritmo-browser"
import { InputAxis, Random } from "@typeonce/ritmo-math"
import type { RuntimeServices } from "@typeonce/ritmo/Runtime"

import { idleControls } from "./controls.ts"
import { clampKnob, DEFAULT_HANDLING } from "./handling.ts"
import { OPEN } from "./rail/barriers.ts"
import { CROSSINGS } from "./rail/crossings.ts"
import { ApplyTrains, Dispatch, FillTrains } from "./rail/dispatch.ts"
import { LINES } from "./rail/lines.ts"
import { FillPlatforms, Passengers, PopulatePlatforms } from "./rail/passengers.ts"
import { TrainAI } from "./rail/service.ts"
import { TrainContacts } from "./rail/strikes.ts"
import { Crossings, TrainPhysics } from "./rail/systems.ts"
import {
  Driving,
  Game,
  GameClock,
  Handling,
  Input,
  Player,
  PlayerInput,
  Pose,
  PrevPose,
  Rivers,
  SetClock,
  SetHandling,
  SetWeather,
  STEP,
  Time,
  View,
  Weather,
} from "./schema.ts"
import { setClock } from "./sky/clock.ts"
import { initialWeather, setWeather } from "./sky/weather.ts"
import { Animals } from "./systems/animals.ts"
import { Contacts, Recover } from "./systems/contacts.ts"
import { CrashDamage } from "./systems/damage.ts"
import { DragReaction, GrabBody, MoveDraggedBody } from "./systems/dragging.ts"
import { PlayerDrive, RideAlong } from "./systems/drive.ts"
import { EnterExit } from "./systems/enter-exit.ts"
import { Explode, Respawn } from "./systems/explosions.ts"
import { PlayerFoot } from "./systems/foot.ts"
import { FindFooting } from "./systems/footing.ts"
import { Startle } from "./systems/fright.ts"
import { Shoot } from "./systems/guns.ts"
import { HandleGuns } from "./systems/handle-guns.ts"
import { InsultNearby } from "./systems/insults.ts"
import { Melee } from "./systems/melee.ts"
import { Mend } from "./systems/mend.ts"
import { Pedestrians } from "./systems/pedestrians.ts"
import { Perceive } from "./systems/perceive.ts"
import { VehiclePhysics } from "./systems/physics.ts"
import { FillAnimals, PopulateAnimals } from "./systems/populate-animals.ts"
import { PopulateParked } from "./systems/populate-parked.ts"
import { FillPeople, Populate } from "./systems/populate.ts"
import { ApplyPlayer, LeaveBehind } from "./systems/reach.ts"
import { FlyRockets } from "./systems/rockets.ts"
import { Scorch } from "./systems/scorch.ts"
import { AdvanceClock, AdvanceRivers, AdvanceWeather } from "./systems/sky.ts"
import { SpawnWorld } from "./systems/spawn.ts"
import { TrafficAI } from "./systems/traffic.ts"
import { Wade } from "./systems/water.ts"
import { SpreadFire } from "./systems/wildfire.ts"
import { Heal, Wound } from "./systems/wounds.ts"
import { followYaw, nearestSeat } from "./view.ts"
import { initialRivers, jumpRestartsLow } from "./water/flow.ts"

export * from "./schema.ts"
export { TrainView, type TrainViewModel } from "./rail/view.ts"
export {
  BreachesView,
  HandlingView,
  type GunViewModel,
  PlayerView,
  type PlayerViewModel,
  SkyView,
  type SkyViewModel,
  TrafficView,
} from "./views.ts"

const AdvanceTime = Clock.system(Game, { name: "Lunigiana/AdvanceTime", resource: Time })
const CaptureInput = InputCapture.system(Game, {
  name: "Lunigiana/CaptureInput",
  source: PlayerInput,
  resource: Input,
})

/** Copies each pose into PrevPose at the start of the step, for render interpolation. */
const StorePrevious = Game.System(
  "Lunigiana/StorePrevious",
  {
    queries: {
      all: Game.Query({
        selection: { prev: Game.Query.write(PrevPose), pose: Game.Query.read(Pose) },
      }),
    },
  },
  ({ queries }) => {
    for (const { data } of queries.all.each()) data.prev.set(data.pose.get())
  },
)

/**
 * The turn keys swing the view a quarter left or right; on foot, the movement keys follow it.
 * Driving, the host's view follows the car, so the keys do nothing and the view keeps the quarter
 * seat nearest the car's heading: the player gets out to that seat, and the host settles the view on
 * it.
 */
const TurnView = Game.System(
  "Lunigiana/TurnView",
  {
    queries: {
      player: Game.Query({
        selection: { pose: Game.Query.read(Pose), driving: Game.Query.optional(Driving) },
        with: [Player],
      }),
    },
    resources: { input: Game.System.readResource(Input), view: Game.System.writeResource(View) },
  },
  ({ queries, resources }) => {
    const { turns } = resources.view.get()
    const found = queries.player.singleOptional()
    if (found.ok && found.value?.data.driving.present === true) {
      // The player's pose is the car's (RideAlong).
      const seat = nearestSeat(turns, followYaw(found.value.data.pose.get().angle))
      if (seat !== turns) resources.view.set({ turns: seat })
      return
    }
    const keys = resources.input.get()
    const turn = InputAxis.axis(keys.actions.turnRight.pressed, keys.actions.turnLeft.pressed)
    if (turn !== 0) resources.view.set({ turns: turns + turn })
  },
)

/** Each `SetHandling` request sets its knob, kept inside the knob's range (a switch to 0 or 1); one that is not a number is dropped. */
const ApplyHandling = Game.System(
  "Lunigiana/ApplyHandling",
  {
    resources: { handling: Game.System.writeResource(Handling) },
    events: { requests: Game.System.readEvent(SetHandling) },
  },
  ({ resources, events }) => {
    for (const { key, value } of events.requests.all()) {
      const valid = clampKnob(key, value)
      if (valid !== undefined)
        resources.handling.update((handling) => ({ ...handling, [key]: valid }))
    }
  },
)

/** Each `SetClock` request sets the game time and/or its rate, kept in range (one with no number in it is dropped); a step back in time, or into another year, starts the rivers' season low again. */
const ApplyClock = Game.System(
  "Lunigiana/ApplyClock",
  {
    resources: {
      clock: Game.System.writeResource(GameClock),
      rivers: Game.System.writeResource(Rivers),
    },
    events: { requests: Game.System.readEvent(SetClock) },
  },
  ({ resources, events }) => {
    for (const request of events.requests.all()) {
      const before = resources.clock.get(),
        next = setClock(before, request)
      if (next === undefined) continue
      resources.clock.set(next)
      // A jump back or into another year leaves the rivers where they are, so the season's low they carry is not this date's: start it again from the soil.
      if (jumpRestartsLow(before.seconds, next.seconds))
        resources.rivers.update((rivers) => ({ ...rivers, low: rivers.soil }))
    }
  },
)

/** Each `SetWeather` request forces its regime (settled at once when asked) or hands the weather back to chance; one naming no regime is dropped. */
const ApplyWeather = Game.System(
  "Lunigiana/ApplyWeather",
  {
    resources: {
      clock: Game.System.readResource(GameClock),
      weather: Game.System.writeResource(Weather),
    },
    events: { requests: Game.System.readEvent(SetWeather) },
  },
  ({ resources, events }) => {
    for (const request of events.requests.all()) {
      const next = setWeather(resources.weather.get(), request, resources.clock.get().seconds)
      if (next !== undefined) resources.weather.set(next)
    }
  },
)

/**
 * Ticked once after the runtime is made. The first fill of trains, people and animals runs once the player stands at the start, so
 * the world is peopled from the first frame. The host's requests wait for the apply systems' first run in `update`, however many
 * render frames come first.
 */
export const setup = Game.Schedule(
  SpawnWorld,
  Game.Schedule.applyDeferred(),
  FillPeople,
  FillAnimals,
  // Last: the people and animals take the same entity ids as in a game with no trains (some of their ways hash it).
  FillTrains,
  FillPlatforms,
  Game.Schedule.applyDeferred(),
)
/** One fixed step of the game. */
export const update = Game.Schedule(
  AdvanceTime,
  CaptureInput,
  StorePrevious,
  TurnView,
  ApplyHandling,
  ApplyClock,
  ApplyWeather,
  ApplyTrains,
  ApplyPlayer,
  AdvanceClock,
  AdvanceWeather,
  AdvanceRivers,
  GrabBody,
  EnterExit,
  Game.Schedule.applyDeferred(),
  // Before the blasts, which blow what bursts this step.
  FlyRockets,
  Game.Schedule.applyDeferred(),
  Explode,
  Wade,
  Game.Schedule.applyDeferred(),
  Melee,
  Game.Schedule.applyDeferred(),
  // After this step's blows, which put the gun away and open its spread; before the walk, which faces the crosshair.
  HandleGuns,
  Game.Schedule.applyDeferred(),
  Shoot,
  // This step's shots are events, which a save drops, so they hurt in the step they are fired.
  Wound,
  Game.Schedule.applyDeferred(),
  Heal,
  PlayerFoot,
  PlayerDrive,
  // Before traffic, which obeys the arms; the AI trains read them too.
  Crossings,
  TrafficAI,
  TrainAI,
  Pedestrians,
  MoveDraggedBody,
  Animals,
  VehiclePhysics,
  TrainPhysics,
  Contacts,
  // Last of the contacts: a train is shoved by nothing, so what it strikes ends where it leaves it.
  TrainContacts,
  CrashDamage,
  RideAlong,
  // After the last move: each footing is where its body is when the hosts read it, and at most a step old for the contacts.
  FindFooting,
  Recover,
  // After the contacts: this step's hits and crashes are events, which a save drops, so they are taken in the step they happen.
  Perceive,
  // After the reactions, which take a passenger's mood before its train does; it reads this step's `DoorsOpen`.
  Passengers,
  InsultNearby,
  Startle,
  DragReaction,
  Respawn,
  // After the player's last move of the step: whoever a jump left behind goes before the next step reads the map there.
  LeaveBehind,
  Mend,
  // After the player's last move: it reads the map round where they stand now.
  SpreadFire,
  // Right after it: it hurts what stands in the cells burning now.
  Scorch,
  Dispatch,
  Populate,
  PopulatePlatforms,
  PopulateAnimals,
  // The people, animals and traffic brought out this step stand before a car is parked clear of them.
  Game.Schedule.applyDeferred(),
  PopulateParked,
  Game.Schedule.applyDeferred(),
)

/** A new game's start when the host gives none: 2026-10-22 08:00 CEST (Unix UTC seconds), so tests replay the same day. */
export const DEFAULT_START = 1792648800
/**
 * Mixed into the seed for the weather's stream. mulberry32 steps through every 32-bit state in one cycle, so `WeatherRng` and `Rng`
 * are the same sequence at an offset the seed sets. Measured over all 2³² seeds, the offset is as good as random: two streams of N
 * draws each overlap for about 2N/2³² of the seeds (1 in 2000 at a million draws); the closest is 7179 draws (seed 137 773 472), and
 * every seed from 0 to 200 000 is at least 1.2 million apart. Where they overlap the weather only repeats numbers the world drew: it
 * never changes traffic, people or animals.
 */
const WEATHER_SEED = 0x9e3779b9
/** Mixed into the seed for the railway's stream (`RailRng`), as `WEATHER_SEED` is for the weather's: trains never change what `Rng` draws. */
const RAIL_SEED = 0x7f4a7c15
/** Mixed into the seed for the guns' stream (`GunRng`), as the two above: a shot never changes what the others draw. */
const GUN_SEED = 0x94d049bb

/**
 * A new game from `seed`, starting at `start` (Unix UTC seconds, a whole number: the host's today at 08:00 in Rome;
 * `DEFAULT_START` when omitted), with guns when `gunplay` says so. The host passes every service: PlayerInput plus its own (render registries, clocks).
 */
export const makeRuntime = <const Services extends RuntimeServices>(options: {
  readonly seed: number
  readonly start?: number
  readonly gunplay?: boolean
  readonly services: Services
  readonly debug?: { readonly hostClock: HostClock.HostClock }
}) => {
  const start = options.start ?? DEFAULT_START,
    weatherSeed = Random.seed(options.seed ^ WEATHER_SEED)
  return Game.Runtime.make({
    services: options.services,
    resources: {
      Time: Clock.start(STEP),
      Rng: Random.seed(options.seed),
      WeatherRng: weatherSeed,
      RailRng: Random.seed(options.seed ^ RAIL_SEED),
      GunRng: Random.seed(options.seed ^ GUN_SEED),
      Gunplay: options.gunplay ?? false,
      Parking: { seed: Random.seed(options.seed), wrecked: [] },
      Breaches: [],
      Wildfire: { burning: [], burnt: [] },
      Score: { stolen: 0, knocked: 0 },
      View: { turns: 0 },
      Handling: DEFAULT_HANDLING,
      GameClock: { seconds: start, rate: 1 },
      Weather: initialWeather(start, weatherSeed),
      Rivers: initialRivers(start, weatherSeed),
      Railway: LINES.map(() => ({ due: 0, from: 0 }) as const),
      LevelCrossings: CROSSINGS.map(() => OPEN),
      Input: idleControls,
    },
    debug: options.debug,
  })
}
