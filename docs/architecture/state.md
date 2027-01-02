# Where state lives

## Components

Saved world state (in snapshots), declared in `src/sim/schema.ts` (`BodyDrag` and `Insulted` in
`src/sim/interaction-state.ts`, `Guns` and `Aiming` in `src/sim/gun-state.ts`, and the fights' in
`src/sim/combat-state.ts`):

| Component | On | Holds |
|---|---|---|
| `Pose`, `PrevPose` | every body | x, y (m, east/north from the map origin), angle (rad CCW from east) |
| `Motion` | every body | velocity vx, vy (m/s) and spin (rad/s) |
| `Player` | the player | tag |
| `Person` | player, pedestrians | look and build (immutable): skin, hair, shirt and `pants` colours, age group (`kid`, `adult`, `elder`), sex, outfit (`trousers`, `shorts`, `skirt`, `dress`), hairdo (`short`, `long`, `bun`, `bald`, `cap`), height (m) |
| `Fighter` | people and animals who have fought, been burnt or been shot | health, which blows, a wildfire's flames and bullets take, in a game with guns the step they were last hurt (`hit`), and the hand for their next light punch; absent means full health and left hand |
| `CombatMove` | people in a combat pose | current wind-up, recovery, guard, dodge, counter, stagger or fall, with its timing in simulation steps |
| `Guns` | the player, in a game with guns | the four slots (a key of `GUNS` and the rounds in its magazine, or empty), the slot in hand and the one held before (−1 hands free), each class's stock of rounds, the step of the last shot, the wheel of guns while it is open and the aim's lock while the pad's stick picks |
| `Rocket` | a launcher's round in flight, an entity of its own | where it left the muzzle, the way and climb it flies, how far it has flown of its range, and the point aimed at |
| `Aiming` | the player while their gun can be used | how far it is raised and whether it is held up, what the spread is open by (`heat`), the way it points and how fast that has been turning, the steps of a pull not yet answered and of a reload's end, and the crosshair: its place, the height a bullet passes at there, the ground under it and whether a person the player can see stands in it |
| `Grudge` | engaged pedestrians | the player's handle and the reaction and expiry steps; removed when the fight ends |
| `BodyDrag` | the player while grabbing a body | the victim's pedestrian handle, the grab step and the living victim's escape step; one relation owns the whole interaction |
| `Insulted` | pedestrians who have been provoked | personality, offence count, previous insult and reply, the simulation step `spokenAt` audio consumes once, and the end of the reaction gesture |
| `Pedestrian` | pedestrians | mood (`walk`, `errand`, `chat`, `look`, `shock`, `gather`, `flee`, and a passenger's `wait`, `board` and `alight`), the step it ends (for a walk, the end of its cooldown; 0 for a passenger's), the point (fx, fy) it is about (the track it faces, the door it walks to, a point of the way off), steps blocked |
| `Passenger` | pedestrians waiting for a train, walking to its door or leaving the platform | the station (an index into `MAP.railway.stations`) and whether it is `leaving` it, off a train or knocked down there (immutable, replaced); removed at the street, when it gives up or lies dead, and despawned as it gets in or goes home |
| `Follows` | a party's kids, partner, dog on a lead | handle of the leader (a pedestrian), and the place beside it: `side` m to its right, `back` m behind |
| `Witness` | pedestrians | tag: saw a person killed or came on a body; its shock ends in the choice to gather or run |
| `Down` | knocked-down and dead people and animals | step at which they get up; for the `Dead`, the step they died, and `Recover` never lifts them |
| `Dead` | the killed, or the player at zero health | step of death or knockout (`since`); always with `Down`; the player respawns |
| `Footing` | the player, pedestrians and animals, from their spawn | the ground it stands on, m a.s.l., where its pose is at the end of the step (`FindFooting`), kept on the level it was on; swimming, where its feet hang in the water (0.7 of its height under the surface, never under the bed); for the player driving, the ground under the car on its wheels' ground or the rail head under the train's cab. Spawned on its first footing (`firstFooting` in `footing.ts`: its `Route`'s road where that is a deck or a tunnel's floor, else at the terrain's level). The movers, `Wade` (one not yet in the water meets it on its level), the contacts, the railway's rules and `Perceive` read it, getting out stands the player beside the vehicle on its level, the render stands each figure on its level at its drawn place (`footY`, through `settleFooting`), the audio voices each on it (the player's ears too), and `PlayerView.z` is the player's, for the camera |
| `Animal` | animals | species (`dog`, `cat`, `cow`, `pig`), coat and patch colours, size × the species' usual (immutable) |
| `InWater` | the player on foot, pedestrians, animals in a river, a stream, a lake or the sea | `swimming`: off its feet; while it has it, it is in the water under a bridge, not on its deck |
| `Roam` | animals | mood (`idle`, `walk`, `flee`), the step it ends, home (hx, hy), and the point (tx, ty) it walks to or runs from |
| `Vehicle` | vehicles | model and paint colour (immutable) |
| `CarInput` | vehicles, trains | throttle, steer, handbrake for this step; a train's lever is the throttle (along its motion power, against it the brake, from rest backwards) and its handbrake the emergency brake |
| `Chassis` | vehicles | centre-of-mass elevation and vertical speed, pitch and roll with their rates, road-wheel steering angle, gear, step the current shift ends |
| `Damage` | vehicles | share of its durability its crashes used up (0 as new, 1 destroyed); its latest crash's hardest hit (barrier-equivalent m/s), first step and what it struck (another vehicle's or an animal's entity id, −1 a wall or the ground); the step its fire blows it up (`fuse`) and whether it has (`exploded`); whether water over its air intake drowned its engine for good (`drowned`, set by `VehiclePhysics`) |
| `Traffic` | AI vehicles | tag |
| `Route` | traffic, pedestrians | current graph edge, direction, lateral offset (a follower's is its leader's) |
| `Autopilot` | traffic | next edge, stuck counter, reverse end step, unstick tries, the move it is on while it turns round (`turning`: ±1 forward, ±2 backing, + to the left, 0 none); a bus's last stop and the step it pulls away |
| `Stolen` | vehicles, trains | tag: already entered once by the player |
| `Frozen` | vehicles | tag: stood frozen beyond the player's reach since it last stepped; `VehiclePhysics` sets it, and back in reach floats the vehicle on the water risen meanwhile and takes it off |
| `Parked` | parked cars never entered | the spot it holds (`spot`, an index into `MAP.spawns.parked`; immutable): the spot counts as taken while it stands, and while it is still as it was parked it goes beyond 400 m; wrecked (destroyed or drowned), it goes out of view and the spot stays taken (`Parking.wrecked`). `EnterExit` removes it, so the spot fills again; the Carabinieri's cars have none |
| `Driving` | the player | handle of the vehicle or train being driven, with the intent `CarInput` (both carry it): a system resolves it through a query that selects `CarInput` (`PlayerDrive` one for both; `EnterExit`, `RideAlong` and `PlayerView` one for vehicles, one for trains), and the hosts compare `Game.Entity.id` |
| `Train` | trains | model (`atr220`, immutable) |
| `TrainMotion` | trains | its line (an index into `LINES`), the arc length `s` of its active cab's nose and `prev`, its s at the step's start (every writer that moves it at once sets both), speed `v` toward +s (m/s), which way the active cab faces (`facing`, ±1: the body runs back from s to s − facing × its length), its eased `power` (−1…1, + toward the facing) and `brake` (0…1 of the emergency rate) |
| `TrainRun` | AI trains | the way it runs along its line (`dir`, ±1), the station it calls at next (`stop`, an index into `MAP.railway.stations`, −1 past its last), and its `state` and `until` which step: `run`, `dwell` there until it leaves, or held by something on the track ahead: `braking` to a stand, `horn` until it creeps on, then `creep`; running, braking and creeping, `until` is the step its next alarm is due from |

## Bundles and levels

`Schema.requires` enforces the bundles: a `Player` has a pose, previous pose, motion, look and
`Footing`; a `Pedestrian` the same and a `Route`; an `Animal` a pose, previous pose, motion, `Roam`
and `Footing`; a `Fighter` and a `CombatMove` a pose, motion and `Footing`; a `Grudge` is on a
`Pedestrian`, a `BodyDrag` and `Guns` on the `Player`, `Aiming` beside `Guns`, an `Insulted` and a
`Passenger` on a `Pedestrian`; a follower a pose, previous pose and motion; a `Witness` is a
`Pedestrian`; a `Vehicle` has a pose, previous pose, motion, `CarInput`, `Chassis` and `Damage`;
`Traffic` also needs `Route` and `Autopilot`; `Parked` is on a `Vehicle`; the `Dead` are always
`Down`; `InWater` needs a pose and motion; a `Train` has a `TrainMotion` and a `CarInput`, and a
`TrainRun` is on a `Train`. Trains have no `Pose` or `Motion`: a 55 m articulated body along a line
is no point body, so no system that moves, touches or hears point bodies takes them in. The systems
that meet trains (`TrafficAI`, `TrainAI`'s look-out, `Pedestrians` through `Perceive`, `Animals`,
`TrainContacts`) take each car as a capsule moving with its train (`trainCars`, `rail/bodies.ts`),
and only on one level with the rail head. One rule says what is on one level (`onOneLevel`,
`src/sim/one-level.ts`): two levels within 2 m (`ONE_LEVEL` in `map/kinds.ts`). A person's or an
animal's level is its `Footing`, a train car's its rail head, a wall's its own; a road vehicle's is
pitched (`pitched`: the ground under its middle, `wheelsAt`, and its pitch), read toward where it
meets the other: along its pitch out to its bumpers, and past a bumper rolled on along its heading
(`rolledTo`), never sideways. Getting into a vehicle (`vehicleInReach`), what `TrafficAI` brakes
for, what `Contacts` and `TrainContacts` let touch, the walls a body meets (`meets`) and the
vehicles `Perceive` and `Animals` take in all ask it. Spawns put a vehicle on its springs at rest on
the ground (`settle` in `src/sim/chassis.ts`), in the gear for its speed, undamaged. No save is ever
persisted, so the new and reshaped state (`Chassis`, `Damage`, `Dead`, the wider `Person` and
`Pedestrian`, `Handling` with its `weatherGrip` knob, `GameClock`, `WeatherRng`, `Weather`, `Rivers`
and `InWater`, the trains, `RailRng`, `Railway`, `LevelCrossings`, `Footing`, `Parked`, `Frozen`,
`Parking` and `Passenger`) needs no snapshot migration, and every person and animal of a save has a
`Footing`.

## Resources

Saved resources:

| Resource | Holds |
|---|---|
| `Time` | the fixed step's count and length (Ritmo's clock) |
| `Rng` | the world's random stream: traffic, people and animals |
| `WeatherRng` | the weather's own random stream: the storm cell and lightning (its first state is the weather seed) |
| `RailRng` | the railway's own random stream: which way each line's first train runs where either way passes the start, the dwells and the layovers |
| `GunRng` | the guns' own random stream: where in the spread each bullet goes |
| `Parking` | `seed`, the game's seed (never changed): with a spot's place it hashes whether the spot holds a car, its model and its paint; `wrecked`, the spots whose car was wrecked (destroyed or drowned) and has gone, in the order they went, which hold no car again |
| `Breaches` | the gaps vehicles and blasts left in fences and hedges, each `x`, `y` and radius `r` (m; 0 where a blast took only trees), the step it was made at (`since`) and the `trees` a blast felled, in that order; one goes once the player is more than 400 m from it and no vehicle stands in it (`Mend`) |
| `Wildfire` | the fires' cells of 4 m, `i` east and `j` north: `burning`, each alight from step `lit` to `out` with the way its fire may still go (`left`, m), and `burnt`; those more than 400 m from the player go ([Wildfires](../gameplay/wildfire.md#wildfires)) |
| `Score` | `stolen` (vehicles and trains), and `knocked`: people the player's car or train knocked down or killed |
| `View` | `turns`, the net quarter turns of the camera; driving, the seat nearest the car's heading |
| `Handling` | the 16 handling knobs ([gameplay.md](../gameplay/handling.md#handling)) |
| `GameClock` | `seconds`, the game time in whole Unix UTC seconds, and `rate`, the game seconds each step adds: 1 in play (a game minute per real second, a 24-minute day), 0 standing still, up to 3600 from the dev debug menu |
| `Rivers` | the catchments' water, mm over them: `snow` lying, `soil` moisture, `low` its lowest level this dry season (the woods' drought reads it), `quick` runoff and `slow` groundwater in store; every river and stream runs at the discharge per km² they give (`specificDischarge`) times its own catchment ([water.md](../water.md)). A new game's comes from the year before its start under the weather seed's plans (`initialRivers`) |
| `Railway` | per line (`LINES`), the step its next train may enter (`due`; null while one runs on it, or with no service) and the end it enters from (`from`: 0 the line's start, 1 its end) |
| `LevelCrossings` | per crossing (`CROSSINGS`), its `phase` since step `since`, its arms' share down then (`from`, 0 up … 1 down, read only while they lower or rise), and the last step a train `demanded` it |
| `Weather` | the weather `seed` (never changed); the `regime` it moves toward and whether it is `forced`; the eased `cloud`, `precip` (mm/h at sea level), `storm`, `wind` (at 10 m on low ground, up to 98 m a.s.l.) and `windAngle`, `gust`, `fog` and temperature `anomaly`; the ground's `wet` and `snowLine` (m a.s.l.); the storm cell's centre (`cellX`, `cellY`); and the day's `plan` (its Rome `day`, whether `drawn`, `from` when it holds, `wet`, a wet day's `event`, `intensity`, `start`, `end` and `precip`, the `sky`, a dry day's `fog` until `lift` and strong wind from `windyFrom` to `windyTo`, and the `airMass`; times in seconds since the Rome day's midnight) |

`Input` is transient: it is rebuilt every step and never saved. So is `Gunplay`, whether the game
has guns, which `makeRuntime` sets and `SpawnWorld` reads.

## Events

Events are transient too. `Impact` (a vehicle hit a wall, another vehicle, a person, an animal or
the ground: where, which is the contact point for a wall, a vehicle or the ground, how hard, with
how much mass in tonnes, for the ground which face of the body struck, and for a person or an animal
whether it killed them, `fatal`; a train striking a person or an animal is such a hit with the train
as its `car`, a vehicle and a train meeting a `train` hit, `fatal` when it wrecks the vehicle, two
trains meeting a `train` hit with the striking train as `car` and the struck one as `other`, and the
player's train striking its buffer stop a `wall` hit with the train as `car`), `Skid` (a tyre slid
this step: where, how fast, how far past its grip, on what surface, how snow-covered), `Honk` (an AI
driver held up sounds the horn), `AirBrake` (a bus's brakes vented air as it came to stand at a bus
stop: which, where), `Cry` (a person or an animal cried out: who, where, and in `fright`, `shock`,
`anger` or `surprise`), `Lightning` (a thunderstorm's flash this step: a ground strike or a flash in
the cloud at x, y, its power 0…1, the seed of its bolt and its thunder, its step), `Explosion` (a
burning wreck or a rocket blew up: which, the wreck's model, where), `RocketBurst` (a rocket burst:
which, where, on which vehicle), `MeleeSound` (a punch swung, landed or met a
guard: `kind`, `heavy`, where, at torso height), `Shot` (a gun fired: which, who by, from where, and
where each bullet or pellet ended, on what, and what it went through), `Whistle` (an AI train sounded its horn at its nose: entering
a long tunnel, or `urgent`) and `DoorsOpen` (an AI train came to a stand at its station: which
train, which station) carry moments. `VehiclePhysics`, `TrainPhysics`, `Contacts`, `TrainContacts`,
`TrafficAI`, `AdvanceWeather`, `Explode`, `Melee` and `TrainAI` emit the hits, skids, horns, air
brakes, flashes, blasts, melee cues and whistles; `Perceive`, `Animals` and `Startle` emit `Cry`;
`Shoot` emits `Shot` and `FlyRockets` `RocketBurst`, which `Explode` reads in the same step. The audio schedule reads all of these
([audio.md](../audio/data-flow.md#data-flow): a whistle plays the AI train's horn, and a hit with a
train in it crashes as steel), and the render schedule reads `Skid` (tyre marks and smoke),
`Lightning` (the bolt and the flash), `Explosion` (the blast) and `Shot` (the flash, the streak,
the mark and the blood). In `update`, `Wound` reads `Shot` and `CrashDamage` `Impact` later in the
same step, `Perceive` this step's `Impact`, `Honk` and `Whistle` events, `Startle` this step's `Impact`
events and `Animals` this step's `Whistle` events and the `Honk` events since its last run, and
`Passengers` this step's `DoorsOpen`, which `TrainAI` emits and nothing outside the sim reads: these
are the only traces an event leaves in the components (`Damage`, and the moods and `Witness`es it
sets). An in-cloud flash may lie off the map; a bolt never does.

`Jump` (the player was put somewhere else at once, from `x`, `y`, where they stood) is the
simulation's own: `ApplyPlayer` emits it for each `SetPlayer` it applies and `Respawn` when the
player comes back at the start, and `PopulateParked` reads it later in the same step to park the
spots out of the view the player jumped from
([Parked cars](../gameplay/population-traffic.md#after-a-jump)). No host reads it.

## Host requests

Five events are host intents, which no system emits and the host sends
with `runtime.send`:

- `SetHandling` (set one handling knob to a value): the host's handling store
  (`src/hud/handling.ts`) sends it for the settings and the dev debug menu; `ApplyHandling` reads
  it.
- `SetClock` (set the game time and/or its rate): the host sends it to hold the clock behind the
  title card (`holdClock`, see [Host loop](host-loop.md#host-loop)), and the dev sky store for the debug menu;
  `ApplyClock` reads it.
- `SetWeather` (force a regime, or `null` to hand the weather back to the day's plan, `settle` to
  jump to its steady state): the dev sky store sends it; `ApplyWeather` reads it.
- `SetTrains` (`call`: a train due now on every line no AI train runs on, `takesCall`): the tests
  send it, and the dev trains store for the debug menu's Trains area and `gta.trains.call()`;
  `ApplyTrains` reads it.
- `SetPlayer` (`x`, `y`, `angle`: put the player there, standing still): the tests send it, and in
  dev builds `gta.teleport(x, y, angle)`, which the playtest's `drive` calls, and a click on the
  full map; `ApplyPlayer` reads it. The step that applies it reads the map at the target, so the
  host sends it only once every listed tile over [target ± `STEP_REACH`]² is in memory.
- `GiveGun` (`gun`: put it in the player's slots, loaded, with two magazines): the tests send it,
  and in dev builds `gta.gun(name)`; `HandleGuns` reads it.

## Snapshots and events

Snapshots hold no events: `Wound` reads each `Shot`, `CrashDamage`, `Perceive` and `Startle` each
`Impact`, `Perceive` each `Honk`, `Perceive` and `Animals` each `Whistle`, `PopulateParked` each `Jump`, and `Passengers`
each `DoorsOpen`, in the step it is emitted (`thisTick`), so a snapshot between steps loses none and
a restored save plays on alike.
