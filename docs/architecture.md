# Architecture

The game is a Ritmo ECS simulation plus a browser host. The simulation (`src/sim`) owns every rule
that changes the world. It is headless and deterministic: no DOM, no Three.js, no wall clock, no
`Math.random`. The host (`src/main.ts`, `src/render`, `src/audio`, `src/hud`) captures input,
draws, plays the sound, and shows the HUD. It reads the world and never writes saved state: its
requests go in as events that a system applies. `SetHandling` carries the handling the player picks
in the settings or the dev debug menu, `SetClock` the game clock held behind the title card and
the time and rate set in the dev debug menu, and `SetWeather` a regime forced in the dev debug menu.
The host also decides which of the map's 2 km tiles are in memory, keeping those round the player
([Tile streaming](#tile-streaming)); the simulation's answers never depend on it.

```
keys, touch ──► KeyboardInput service ──► CaptureInput ──► Input resource ──► systems
                                                                                │
             HUD ◄── PlayerView, SkyView ◄───────────── world (components, resources, events)
             three.js nodes, sky host ◄── render schedule ◄─────┤
             speakers ◄── director ◄── audio schedule (Hear) ◄──┘
```

## Simulation

`src/sim/index.ts` is the entry. It re-exports the schema, defines the schedules, and exports
`makeRuntime({ seed, start?, services, debug? })`, which makes a runtime with the starting
resources: `Time` (60 Hz clock), `Rng` (seeded from `seed`), `WeatherRng` (seeded from
`seed ^ 0x9e3779b9`), `RailRng` (seeded from `seed ^ 0x7f4a7c15`), `Parking` (`seed` itself, as an
unsigned 32-bit integer, and no spot wrecked), `Score` (zeroed), `View`
(home view), `Handling` (a new game's knobs, `DEFAULT_HANDLING`: the Balanced preset), `GameClock`
(`start` at rate 1), `Weather` (`initialWeather(start, weatherSeed)`, `weatherSeed` being
`WeatherRng`'s first state: clear and calm, dry ground, the season's snow line, and a calm plan the
first step draws that holds clear for 90 game minutes, so the tests' first 600 steps stay
storm-free), `Rivers` (`initialRivers(start, weatherSeed)`: the year before the start run an hour
at a time under the weather seed's plans, [water.md](water.md#a-new-games-rivers)), `Railway`
(every line's next train due at step 0, from its start), `LevelCrossings` (every crossing open)
and `Input` (idle keys).

- `start` is the game time a new game begins at, in whole Unix UTC seconds: a fraction fails to
  decode and no runtime is made. Without it the game starts at `DEFAULT_START`, 1792648800
  (2026-10-22 08:00 CEST), so tests replay the same day.
- The weather draws from its own stream so that it never changes traffic, people or animals.
  mulberry32 runs through every 32-bit state in one cycle, so the two streams are one
  sequence at an offset the seed sets: at least 7,179 draws apart over all 2³² seeds, and at least
  1.2 million for seeds 0–200,000. Only the storm cell and its lightning draw from `WeatherRng`;
  each day's plan comes from the weather seed (kept in `Weather.seed`) and the day alone, so a
  storm never changes the days after it.
- The railway draws from its own stream too, `RailRng`: which way each line's first train runs, its
  dwells and the layovers ([gameplay.md](gameplay.md#trains)), so the railway's draws never change
  what traffic, people or animals draw (a train in a car's way still changes when it draws its next
  turn). Its seed is `seed ^ 0x7f4a7c15`, another offset on the same mulberry32 cycle.
- The parked cars draw from no stream: whether a spot holds a car, and which, comes from a hash of
  the spot's place and `Parking.seed` (`src/sim/population/parked.ts`), so a spot holds the same
  car each time the player comes back, whatever was drawn in between, and keeps it when a build
  adds or drops other spots ([gameplay.md](gameplay.md#parked-cars)).
- The clock, the sun and moon, the climate and the weather are pure functions in `src/sim/sky/`
  ([weather.md](weather.md)). The host calls the same functions to draw, play and show them, so the
  snow it draws is the snow the tyres feel.

### Schedules and system order

`setup` runs once after the runtime is made:

1. `SpawnWorld` (`systems/spawn.ts`): the player, the two Carabinieri cars and the parked cars
   the spots' hash gives the spots within 300 m of the start, including Cesena's reserved Panda (`PARKING`,
   [gameplay.md](gameplay.md#parked-cars)).
2. `applyDeferred`
3. `FillPeople` (`systems/populate.ts`): the first fill, as many people out around the player's
   start as `Populate` keeps at the clock's hour, from 4 m to 120 m ([gameplay.md](gameplay.md#the-first-fill)).
4. `FillAnimals` (`systems/populate-animals.ts`): the animals `PopulateAnimals` keeps there at the clock's hour. The
   farm lists of the tiles round the start are worked out by its first count of the farms there.
5. `FillTrains` (`rail/dispatch.ts`): each line's first train, dwelling at its station nearest the
   player's start that no train placed already stands on, facing the way past the line's point
   nearest the start, never toward a train placed ahead on shared track that faces it
   ([gameplay.md](gameplay.md#the-service)). It comes after the people and animals
   so they take the same entity ids as in a game without trains: a gatherer's distance from a body
   hashes its id.
6. `applyDeferred`

The apply systems run in `update` only. A request the host sends before the first `update` (the
player's stored handling at load, or the clock held behind the title card) waits for their first
run, however many render frames tick first: Ritmo keeps a sent event for a reader that has not run
yet (since 0.14).

In Node, setup runs with the start's four tiles in memory, as `boot.ts` hands them over first. It
works out the farm lists of the start's tiles alone (`farmsNear`, on `FillAnimals`' first count), so
its cost does not grow with the map's farms. A Node test reads each tile from disk the first time a
lookup needs it, read, gunzipped and decoded. The people and animals' fill draws from the world's
`Rng`, `FillTrains` from `RailRng`, and the parked cars come from `Parking.seed`, so the fill
replays with the seed.

`update` is one fixed step (`STEP = Clock.hz(60)`):

| # | System | File | Does |
|---|---|---|---|
| 1 | `AdvanceTime` | `index.ts` | advances `Time` (Ritmo `Clock.system`) |
| 2 | `CaptureInput` | `index.ts` | copies the `KeyboardInput` snapshot into `Input` |
| 3 | `StorePrevious` | `index.ts` | copies every `Pose` into `PrevPose` (for interpolation) |
| 4 | `TurnView` | `index.ts` | turn keys: the view's quarter turns (`View`); driving, the seat nearest the car's heading |
| 5 | `ApplyHandling` | `index.ts` | each `SetHandling` request sets its knob in `Handling`, kept in the knob's range |
| 6 | `ApplyClock` | `index.ts` | each `SetClock` request sets the game time and/or its rate in `GameClock`, kept in range (2000-01-01 to 2100-01-01, rate a whole 0–3600); a time set back or into another Rome year also starts `Rivers.low` again from the soil |
| 7 | `ApplyWeather` | `index.ts` | each `SetWeather` request forces a regime or hands the weather back to the day's plan, settled at once when asked, under the plan of the day the clock is on |
| 8 | `ApplyTrains` | `rail/dispatch.ts` | each `SetTrains` request makes a train due now on every line no AI train runs on (`Railway`) |
| 9 | `ApplyPlayer` | `systems/reach.ts` | each `SetPlayer` request puts the player at its pose, standing still (`Pose` and `PrevPose`, no `Motion`): on foot on the ground there at the terrain's level (`Footing`, as `Respawn` does), driving a vehicle with it, settled on its springs (`settle`), their footing under it; dropped when a number in it is not finite, it lies outside the play area (`inPlay`: inside `MAP.outline`, its edge included) or the player drives a train |
| 10 | `AdvanceClock` | `systems/sky.ts` | moves `GameClock` on by its rate (a game second a step at rate 1); at rate 0 it stands still, unwritten |
| 11 | `AdvanceWeather` | `systems/sky.ts` | over the step's game seconds, draws the day's plan from the weather seed when a new Rome day begins (at rate 0 only that), moves toward the regime it sets for the hour and eases `Weather` toward it, wetting, drying, snowing and thawing the ground; over its real time, drifts a thunderstorm's cell and emits `Lightning`, drawing from `WeatherRng` |
| 12 | `AdvanceRivers` | `systems/sky.ts` | over the step's game seconds, the weather's precipitation fills the catchments' snow, soil and stores and they drain into the rivers (`Rivers`, [water.md](water.md)); `low` follows the soil down while the woods' drought window is open and restarts from it outside |
| 12a | `GrabBody` | `systems/dragging.ts` | G grabs or releases the one pedestrian in reach; combat, guarding, the action key and entering a vehicle release a held body first, and a committed combat pose cannot start a grab |
| 13 | `EnterExit` | `systems/enter-exit.ts` | action key: enter, steal, carjack, get out; a train at its cab doors (`rail/boarding.ts`): its AI driver flees (out of the far cab where the active one has no door at grade), the far cab becomes the active one; getting out needs a stand at grade, the platforms' side first, and with none the player goes through to the far cab; out, the player stands on the ground beside it on their footing's level (`Footing`) |
| 14 | `applyDeferred` | | applies the enter/exit commands, so the blast knows who sits in which vehicle |
| 15 | `Explode` | `systems/explosions.ts` | lights a burning wreck's fuse; a wreck whose fuse has burnt down blows up (`Explosion`): hits and shoves the vehicles near it, kills, knocks down and scares the people; a vehicle beyond the player's reach (`inReach`) is left as it is: its fuse waits and no blast reaches it |
| 16 | `Wade` | `systems/water.ts` | who is in the water: every person on foot and every animal in a river, a stream, a lake or the sea gets `InWater`, swimming once off its feet, and loses it on dry ground |
| 17 | `applyDeferred` | | applies the blast's deaths and knockdowns and who is in the water, before anything moves |
| 17a | `Melee` | `systems/melee.ts` | advances strikes and NPC decisions, resolves contact, health and falls, and emits `MeleeSound` |
| 17b | `applyDeferred` | | makes new combat poses and knockdowns visible to the foot controllers |
| 18 | `PlayerFoot` | `systems/foot.ts` | player walking, sprinting, sliding when down; in the water wading or swimming with the current |
| 19 | `PlayerDrive` | `systems/drive.ts` | player keys into the driven car's or train's `CarInput` |
| 20 | `Crossings` | `rail/systems.ts` | each level crossing moves on through its cycle (`LevelCrossings`: open, warning, lowering, closed, raising) from whether a train demands it now: moving at it, standing ready (an AI train about to go, the player's with its lever forward) or on it |
| 21 | `TrafficAI` | `systems/traffic.ts` | AI drivers write their `CarInput`, braking for vehicles, people, animals and the cars of trains on their level (`onPathLevel`: the ground the driver's wheels come to rolling along its path to where each reaches into it, `rolledTo` in `map/ground.ts`, on one level with the other's there, `onOneLevel`), slower and keeping further back where the road is wet or snowy; at a level crossing (`rail/roads.ts`, reading `LevelCrossings` this step) they stop for a box not open (from the lowering on always, and short of the trains' envelope) and keep it and the junction before it clear, patient while it is closed for a train; a driver held up honks (`Honk`), and backs up rather than turn round beside a line's track; a bus brakes for the bus stop ahead on its lane and stands there 15–20 s, its brakes' air venting as it comes to stand (`AirBrake`), the cars queued behind it patient (`bus-stops.ts`); a car beyond the player's reach (`inReach`) is skipped, its route and controls kept |
| 22 | `TrainAI` | `rail/service.ts` | AI train drivers write their lever (`CarInput`): line speed, braking curves to the next station's stop point, behind a train ahead on their track (any line's, on shared track; short of where one coming at them will stand) and short of a crossing whose arms are not down, standing where they are while one within their braking distance comes down; they dwell at stations while the game clock runs (`TrainRun`), drawing from `RailRng`, and whistle entering long tunnels (`Whistle`); a person, an animal or a vehicle on the track ahead on their level, a vehicle touching their body alongside, or another train against either end, holds them (`rail/lookout.ts`): the emergency brake and the urgent whistle, the horn, then a creep on; shoved while dwelling, they pull the emergency brake |
| 23 | `Pedestrians` | `systems/pedestrians.ts` | people move as their mood says: walk their routes, keep by their leader, stop, gather, run; the down and the dead slide except the held body, whose constrained drag move runs next; out of their depth in the water they make for the bank, and the current takes the down and the dead |
| 23a | `MoveDraggedBody` | `systems/dragging.ts` | the held person's constrained follow point, swept through walk walls; releases on a stretched tether, a missing body or incompatible combat, vehicle or down/dead player state |
| 24 | `Animals` | `systems/animals.ts` | animals rest, wander (in the play area, never onto the track), keep by their walker and run from what scares them, a vehicle or a train only on their level, and this step's whistles too; free dogs bark; the down and the dead slide; out of their depth in the water they paddle for the bank; cries are `Cry` events |
| 25 | `VehiclePhysics` | `systems/physics.ts` | every vehicle moves on its springs and tyres from its `CarInput` under the `Handling`, each tyre's grip lowered by the wet and the snow under it, buoyed and dragged by a river and its engine stalled under one; wall and ground hits are `Impact` events, sliding tyres `Skid` events; a vehicle beyond the player's reach (`inReach`) is skipped, before its sleep and its water are looked at |
| 26 | `TrainPhysics` | `rail/systems.ts` | every train moves along its line from its lever: traction, brakes, running resistance, grade and curves, on rail the weather leaves wet or under snow (`TrainMotion`); the player's under SCMT to the buffer stops `buffersOf` places (`rail/collisions.ts`): at the drawn run past each terminal, or at the line's end at a terminus; any other to its run-outs' ends, which at a terminus is the terminus; trains on one track that meet go on at their common speed; a buffer struck is a `wall` `Impact`, a train struck a `train` one |
| 27 | `Contacts` | `systems/contacts.ts` | car–car, car–person, car–animal, person and animal contacts on one level (`onOneLevel`: a vehicle's level read where they touch, a body's `Footing`), knockdowns and deaths (`Down`, `Dead`); car–car hits, knockdowns, kills, a cow struck and a car stopped against a wall by a pinned person or animal (faster than `KNOCK_SPEED`) are `Impact` events; a vehicle beyond the player's reach (`inReach`) touches nothing |
| 28 | `TrainContacts` | `rail/strikes.ts` | trains strike what touches their cars on their level, shoved by nothing: vehicles shoved clear or dragged along their wall, wrecked faster than 14 m/s or dragged against a wall faster than 3 m/s (a `train` `Impact` as a contact begins, against `PrevPose` and `TrainMotion.prev`, and the wrecking blow); people and animals on their `Footing` pushed aside, or knocked down by the train's own speed into them and maybe killed by the train's death curve, the player too (`Impact` with the train as its `car`); a vehicle beyond the player's reach (`inReach`) is passed through |
| 29 | `CrashDamage` | `systems/damage.ts` | this step's `Impact` events wear the vehicles they struck (`Damage`), a train's as a wall's; a traffic car destroyed is abandoned, its driver fleeing (none beyond `PEOPLE_BEYOND` of the player: `LeaveBehind` would take him) |
| 30 | `RideAlong` | `systems/drive.ts` | the driving player takes the car's pose and motion, or the pose of a train's active cab and the train's motion |
| 31 | `FindFooting` | `systems/footing.ts` | after the last move, settles every `Footing` where its body now is (`footing.ts`): a body on foot keeps to the level it was on (the ground nearest its last, decks and tunnels out to their verges), one swimming hangs its feet 0.7 of its height under the surface (`feetAfloat` in `water/swim.ts`), the player driving stands on the ground under the car on its wheels' ground, or on the rail head under the train's active cab |
| 32 | `Recover` | `systems/contacts.ts` | knocked-down people and animals get up, never the dead or the body held by `BodyDrag`; pedestrians then flee, animals bolt |
| 33 | `Perceive` | `systems/perceive.ts` | pedestrians take in this step's hits, crashes, horns and whistles, the vehicles on their level (the cars of trains among them), bodies and people around them and the level crossings closing (`rail/senses.ts`; held there as patiently as a driver), and set their moods; cries are `Cry` events; marks `Witness`es, lets go of a leader gone or dead |
| 33a | `InsultNearby` | `systems/insults.ts` | I chooses the player's Italian line and a contextual reply by personality and target, writes the saved `Insulted` exchange for HUD and audio, and sends aggressive repeat offences into the existing `Grudge` melee AI |
| 34 | `Startle` | `systems/fright.ts` | cats and pigs run from this step's crashes and struck bodies (`Cry`) |
| 34a | `DragReaction` | `systems/dragging.ts` | an upright living victim keeps a struggle pose and periodic cries until its deterministic escape step |
| 35 | `Respawn` | `systems/explosions.ts` | the dead player comes back on foot at the start after 4 s, on the ground there (`Footing`) |
| 36 | `LeaveBehind` | `systems/reach.ts` | the people (the dead too) farther than `PEOPLE_BEYOND` (250 m) and the animals farther than `FROZEN_BEYOND` (500 m) from the player along either axis go, at the `applyDeferred` after `PopulateAnimals`: only a jump of the player (`Respawn`, `SetPlayer`) leaves anyone there, since `Populate` and `PopulateAnimals` despawn them beyond 140–180 m every 0.5 s, and a traffic wreck beyond `PEOPLE_BEYOND` is abandoned with no fleeing driver (`CrashDamage`), whom this system would take a step after `Pedestrians` had moved him; a walker's choice of its next edge reads the residents of edges up to about 300 m past its node, so people left 250–500 m out would read past the tiles in memory |
| 37 | `Dispatch` | `rail/dispatch.ts` | removes AI trains run past their line's drawn run and makes that line's next train due after a layover, drawn from `RailRng`; turns round an AI train dwelling at its line's terminus with no call left ahead (writes its `TrainMotion` to face the other way and inserts its `TrainRun` with the new direction, its driver changing ends); removes a stolen train the player has left once all of it is out of view (`VIEW_REACH`), its line's next train then due after a layover; sends a due train in at the run-out's end once its braking distance ahead (`entryClear`) and its run-out are free of any train (another line's entering that step included) and no AI train of another line would run track they share the other way from it, on it or still ahead (`headOn`, a terminus line's train counting its whole run back) |
| 38 | `Populate` | `systems/populate.ts` | every 0.5 s spawns traffic up to the traffic demand's target for the place, the Rome hour of `GameClock` and the kind of day (never within 15 m of a level crossing, nor while 220 vehicles stand), in the kinds its edge draws, and despawns it beyond 320 m or, over the target, out of view, and spawns and despawns parties of people up to the count the residents near and the Rome hour put out (the dead beyond 140 m, like the living; over the count, out of view), and removes destroyed vehicles once out of view (`VIEW_REACH`), parked cars' left to `PopulateParked` |
| 39 | `PopulateAnimals` | `systems/populate-animals.ts` | every 0.5 s spawns and despawns the free animals, cows and pigs only in the farm hours of `GameClock`'s Rome time, those out of view going in after them |
| 40 | `applyDeferred` | | applies the commands since the blast's, so `PopulateParked` parks clear of the people, animals and traffic `Populate` and `PopulateAnimals` brought out this step |
| 41 | `PopulateParked` | `systems/populate-parked.ts` | every 0.5 s parks the car the spots' hash gives each empty spot 90–300 m from the player (out of view), clear of every vehicle, person and animal, while fewer than 200 vehicles that are not traffic stand; removes a parked car still as it was parked (`Parked`, undamaged, on its spot) beyond 400 m, and a parked car's wreck once out of view, its spot kept empty for good (`Parking.wrecked`) |
| 42 | `applyDeferred` | | applies spawns, despawns, inserts and removals |

Controls, the handling, the clock, the weather, the rivers and a call for trains are settled before
movement, a blast and who is in the water are settled once getting in and out are applied and
before anything moves (the movement systems read `InWater` and the water under them this step),
all movement happens before contacts, crash damage is counted after both, from the same step's
hits, and contacts happen before the player's pose follows the car. Each footing is settled once
the player's pose has followed the car (`FindFooting`), the last move of the step, so the hosts
read every footing where its body is, and so does `Perceive` after it; the movers and the contacts
read it where the body stood at the end of the step before, one step's travel off (9 cm at the
player's sprint, 5.5 m/s), far inside the 2 m their level rules allow (`ONE_LEVEL`). The crossings
move on
before traffic and the AI train drivers, which read them that step (`thisTick`), as `Perceive` does;
the drivers write their levers and sound their whistles before `Pedestrians` and `Animals`, which
hear them in the step they sound, as `Perceive` does, and `TrainPhysics` moves the trains after the
vehicles and before the contacts; `CrashDamage` (which damages no train) and `Perceive` read its
`Impact`s in the same step. `TrainContacts` comes last of the contacts: a train is shoved by
nothing, so what it strikes ends where it leaves it, and `CrashDamage` counts its hits in the same
step. `Dispatch` takes trains off and sends them in beside `Populate`, at the `applyDeferred` after
`PopulateAnimals`, the one `PopulateParked` waits for so that it parks clear of what came out in the
step. The physics drives on the crash damage counted the step before, and on a blast's in the same
step. `Perceive` and `Startle` run after the contacts and `Recover` because they read this step's
`Impact` and `Honk` events, which a save does not keep: read a step later, a restored game would
miss them. The moods they set move people and animals from the next step. `TrafficAI` and
`VehiclePhysics` read `GameClock` and `Weather` and work out the air once a step (`airAt`), so every
wheel meets the wet and the snow this step's weather left, meltwater included. `Populate` reads
`GameClock` after `AdvanceClock` too, so the traffic it keeps follows this step's hour. Gameplay is in
[gameplay.md](gameplay.md), the weather in [weather.md](weather.md), the rivers and who meets them
in [water.md](water.md).

A step reads the map only round the player, because the host keeps only the tiles there in memory
([Tile streaming](#tile-streaming)). A vehicle farther than `FROZEN_BEYOND` (500 m) from the player
along either axis stands frozen: `Explode`, `TrafficAI`, `VehiclePhysics`, `Contacts`,
`TrainContacts` and `CrashDamage`'s abandoning of a destroyed traffic car skip it (`inReach` in
`systems/reach.ts`, against the player's `Pose`; with no player everything is in reach), so its
state stays exactly as it was until the player comes back. People and animals never get that far in
play. A car's braking cone reaches `coneRange` round the arc its wheels steer, never round to the
far side of that circle, and `TrafficAI` reads the level of what is in it only within `SIGHT`
(`STEP_REACH` − `FROZEN_BEYOND`, 100 m) of the car, so what it reads for a car stays near it, on
the tiles in memory ([gameplay.md](gameplay.md#traffic-ai)). `ApplyPlayer` moves the player with
the other host requests, before anything moves.
`LeaveBehind` comes after `Respawn`, the player's last move of the step, so whoever a jump left
behind goes at the `applyDeferred` after `PopulateAnimals`, before the next step would read the map
there: placed early in the step, it swept a man off the track before `RideAlong` had carried the
player, boarding a train far from where they were staged, to him.

### Where state lives

Saved world state (in snapshots), declared in `src/sim/schema.ts`:

| Component | On | Holds |
|---|---|---|
| `Pose`, `PrevPose` | every body | x, y (m, east/north from the map origin), angle (rad CCW from east) |
| `Motion` | every body | velocity vx, vy (m/s) and spin (rad/s) |
| `Player` | the player | tag |
| `Person` | player, pedestrians | look and build (immutable): skin, hair, shirt and `pants` colours, age group (`kid`, `adult`, `elder`), sex, outfit (`trousers`, `shorts`, `skirt`, `dress`), hairdo (`short`, `long`, `bun`, `bald`, `cap`), height (m) |
| `Fighter` | people who have fought | melee health and the hand for their next light punch; absent means full health and left hand |
| `CombatMove` | people in a combat pose | current wind-up, recovery, guard, dodge, counter, stagger or fall, with its timing in simulation steps |
| `Grudge` | engaged pedestrians | the player's handle and the reaction and expiry steps; removed when the fight ends |
| `BodyDrag` | the player while grabbing a body | the victim's pedestrian handle, the grab step and the living victim's escape step; one relation owns the whole interaction |
| `Insulted` | pedestrians who have been provoked | personality, offence count, previous insult and reply, the simulation step `spokenAt` audio consumes once, and the end of the reaction gesture |
| `Pedestrian` | pedestrians | mood (`walk`, `chat`, `look`, `shock`, `gather`, `flee`), the step it ends (for a walk, the end of its cooldown), the point (fx, fy) it is about, steps blocked |
| `Follows` | a party's kids, partner, dog on a lead | handle of the leader (a pedestrian), and the place beside it: `side` m to its right, `back` m behind |
| `Witness` | pedestrians | tag: saw a person killed or came on a body; its shock ends in the choice to gather or run |
| `Down` | knocked-down and dead people and animals | step at which they get up; for the `Dead`, the step they died, and `Recover` never lifts them |
| `Dead` | the killed, or the player at zero melee health | step of death or knockout (`since`); always with `Down`; the player respawns |
| `Footing` | the player, pedestrians and animals, from their spawn | the ground it stands on, m a.s.l., where its pose is at the end of the step (`FindFooting`), kept on the level it was on; swimming, where its feet hang in the water (0.7 of its height under the surface, never under the bed); for the player driving, the ground under the car on its wheels' ground or the rail head under the train's cab. Spawned on its first footing (`firstFooting` in `footing.ts`: its `Route`'s road where that is a deck or a tunnel's floor, else at the terrain's level). The movers, the contacts, the railway's rules and `Perceive` read it, getting out stands the player beside the vehicle on its level, the render stands each figure on its level at its drawn place (`footY`, through `settleFooting`), the audio voices each on it (the player's ears too), and `PlayerView.z` is the player's, for the camera |
| `Animal` | animals | species (`dog`, `cat`, `cow`, `pig`), coat and patch colours, size × the species' usual (immutable) |
| `InWater` | the player on foot, pedestrians, animals in a river, a stream, a lake or the sea | `swimming`: off its feet; while it has it, it is in the water under a bridge, not on its deck |
| `Roam` | animals | mood (`idle`, `walk`, `flee`), the step it ends, home (hx, hy), and the point (tx, ty) it walks to or runs from |
| `Vehicle` | vehicles | model and paint colour (immutable) |
| `CarInput` | vehicles, trains | throttle, steer, handbrake for this step; a train's lever is the throttle (along its motion power, against it the brake, from rest backwards) and its handbrake the emergency brake |
| `Chassis` | vehicles | centre-of-mass elevation and vertical speed, pitch and roll with their rates, road-wheel steering angle, gear, step the current shift ends |
| `Damage` | vehicles | share of its durability its crashes used up (0 as new, 1 destroyed); its latest crash's hardest hit (barrier-equivalent m/s), first step and what it struck (another vehicle's or an animal's entity id, −1 a wall or the ground); the step its fire blows it up (`fuse`) and whether it has (`exploded`) |
| `Traffic` | AI vehicles | tag |
| `Route` | traffic, pedestrians | current graph edge, direction, lateral offset (a follower's is its leader's) |
| `Autopilot` | traffic | next edge, stuck counter, reverse end step, unstick tries; a bus's last stop and the step it pulls away |
| `Stolen` | vehicles, trains | tag: already entered once by the player |
| `Parked` | parked cars never entered | the spot it holds (`spot`, an index into `MAP.spawns.parked`; immutable): the spot counts as taken while it stands, and while it is still as it was parked it goes beyond 400 m; destroyed, it goes out of view and the spot stays taken (`Parking.wrecked`). `EnterExit` removes it, so the spot fills again; the Carabinieri's cars have none |
| `Driving` | the player | handle of the vehicle or train being driven, with the intent `CarInput` (both carry it): a system resolves it through a query that selects `CarInput` (`PlayerDrive` one for both; `EnterExit`, `RideAlong` and `PlayerView` one for vehicles, one for trains), and the hosts compare `Game.Entity.id` |
| `Train` | trains | model (`atr220`, immutable) |
| `TrainMotion` | trains | its line (an index into `LINES`), the arc length `s` of its active cab's nose and `prev`, its s at the step's start (every writer that moves it at once sets both), speed `v` toward +s (m/s), which way the active cab faces (`facing`, ±1: the body runs back from s to s − facing × its length), its eased `power` (−1…1, + toward the facing) and `brake` (0…1 of the emergency rate) |
| `TrainRun` | AI trains | the way it runs along its line (`dir`, ±1), the station it calls at next (`stop`, an index into `MAP.railway.stations`, −1 past its last), and its `state` and `until` which step: `run`, `dwell` there until it leaves, or held by something on the track ahead: `braking` to a stand, `horn` until it creeps on, then `creep`; running, braking and creeping, `until` is the step its next alarm is due from |

`Schema.requires` enforces the bundles: a `Player` has a pose, previous pose, motion, look and
`Footing`; a `Pedestrian` the same and a `Route`; an `Animal` a pose, previous pose, motion, `Roam`
and `Footing`; a
follower a pose, previous pose and motion; a `Witness` is a `Pedestrian`; a `Vehicle` has a pose,
previous pose, motion, `CarInput`, `Chassis` and `Damage`; `Traffic` also needs `Route` and
`Autopilot`; `Parked` is on a `Vehicle`; the `Dead` are always `Down`; `InWater` needs a pose and
motion; a `Train` has a
`TrainMotion` and a `CarInput`, and a `TrainRun` is on a `Train`. Trains have no `Pose` or
`Motion`: a 55 m articulated body along a line is no point body, so no system that moves, touches
or hears point bodies takes them in. The systems that meet trains (`TrafficAI`, `TrainAI`'s
look-out, `Pedestrians` through `Perceive`, `Animals`, `TrainContacts`) take each car as a capsule
moving with its train (`trainCars`, `rail/bodies.ts`), and only on one level with the rail head.
One rule says what is on one level (`onOneLevel`, `src/sim/one-level.ts`): two levels within 2 m
(`ONE_LEVEL` in `map/kinds.ts`). A person's or an animal's level is its `Footing`, a train car's
its rail head, a wall's its own; a road vehicle's is pitched (`pitched`: the ground under its
middle, `wheelsAt`, and its pitch), read toward where it meets the other: along its pitch
out to its bumpers, and past a bumper rolled on along its heading (`rolledTo`), never sideways.
Getting into a vehicle (`vehicleInReach`), what `TrafficAI` brakes for, what `Contacts` and
`TrainContacts` let touch, the walls a body meets (`meets`) and the vehicles `Perceive` and
`Animals` take in all ask it. Spawns put a vehicle on its springs at rest on the
ground (`settle` in `src/sim/chassis.ts`), in the gear for its speed, undamaged. No save is ever
persisted, so the new and reshaped state (`Chassis`, `Damage`, `Dead`, the wider `Person` and
`Pedestrian`, `Handling` with its `weatherGrip` knob, `GameClock`, `WeatherRng`, `Weather`,
`Rivers` and `InWater`, the trains, `RailRng`, `Railway`, `LevelCrossings`, `Footing`, `Parked`
and `Parking`) needs no snapshot migration, and every person and animal of a save has a `Footing`.

Saved resources:

| Resource | Holds |
|---|---|
| `Time` | the fixed step's count and length (Ritmo's clock) |
| `Rng` | the world's random stream: traffic, people and animals |
| `WeatherRng` | the weather's own random stream: the storm cell and lightning (its first state is the weather seed) |
| `RailRng` | the railway's own random stream: which way each line's first train runs where either way passes the start, the dwells and the layovers |
| `Parking` | `seed`, the game's seed (never changed): with a spot's place it hashes whether the spot holds a car, its model and its paint; `wrecked`, the spots whose car was destroyed and has gone, in the order they went, which hold no car again |
| `Score` | `stolen` (vehicles and trains), and `knocked`: people the player's car or train knocked down or killed |
| `View` | `turns`, the net quarter turns of the camera; driving, the seat nearest the car's heading |
| `Handling` | the 16 handling knobs ([gameplay.md](gameplay.md#handling)) |
| `GameClock` | `seconds`, the game time in whole Unix UTC seconds, and `rate`, the game seconds each step adds: 1 in play (a game minute per real second, a 24-minute day), 0 standing still, up to 3600 from the dev debug menu |
| `Rivers` | the catchments' water, mm over them: `snow` lying, `soil` moisture, `low` its lowest level this dry season (the woods' drought reads it), `quick` runoff and `slow` groundwater in store; every river and stream runs at the discharge per km² they give (`specificDischarge`) times its own catchment ([water.md](water.md)). A new game's comes from the year before its start under the weather seed's plans (`initialRivers`) |
| `Railway` | per line (`LINES`), the step its next train may enter (`due`; null while one runs on it, or with no service) and the end it enters from (`from`: 0 the line's start, 1 its end) |
| `LevelCrossings` | per crossing (`CROSSINGS`), its `phase` since step `since`, its arms' share down then (`from`, 0 up … 1 down, read only while they lower or rise), and the last step a train `demanded` it |
| `Weather` | the weather `seed` (never changed); the `regime` it moves toward and whether it is `forced`; the eased `cloud`, `precip` (mm/h at sea level), `storm`, `wind` (at 10 m on low ground, up to 98 m a.s.l.) and `windAngle`, `gust`, `fog` and temperature `anomaly`; the ground's `wet` and `snowLine` (m a.s.l.); the storm cell's centre (`cellX`, `cellY`); and the day's `plan` (its Rome `day`, whether `drawn`, `from` when it holds, `wet`, a wet day's `event`, `intensity`, `start`, `end` and `precip`, the `sky`, a dry day's `fog` until `lift` and strong wind from `windyFrom` to `windyTo`, and the `airMass`; times in seconds since the Rome day's midnight) |

`Input` is transient: it is rebuilt every step and never saved.

Events are transient too. `Impact` (a vehicle hit a wall, another vehicle, a person, an animal or
the ground: where, which is the contact point for a wall, a vehicle or the ground, how hard, with
how much mass in tonnes, for the ground which face of the body struck, and for a person or an animal
whether it killed them, `fatal`; a train striking a person or an animal is such a hit with the train
as its `car`, a vehicle and a train meeting a `train` hit, `fatal` when it wrecks the vehicle, two
trains meeting a `train` hit with the striking train as `car` and the struck one as `other`, and the
player's train striking its buffer stop a `wall` hit with the train as `car`), `Skid` (a tyre slid
this step: where, how fast, how far past its grip, on what surface, how snow-covered), `Honk` (an AI
driver held up sounds the horn), `AirBrake` (a bus's brakes vented air as it came to stand at a
bus stop: which, where), `Cry` (a person or an animal cried out: who, where, and in
`fright`, `shock`, `anger` or `surprise`), `Lightning` (a thunderstorm's flash this step: a ground
strike or a flash in the cloud at x, y, its power 0…1, the seed of its bolt and its thunder, its
step), `Explosion` (a burning wreck blew up: which, of what model, where) and `Whistle` (an AI train
sounded its horn at its nose: entering a long tunnel, or `urgent`) carry moments. `VehiclePhysics`,
`TrainPhysics`, `Contacts`, `TrainContacts`, `TrafficAI`, `AdvanceWeather`, `Explode` and `TrainAI`
emit the hits, skids, horns, air brakes, flashes, blasts and whistles; `Perceive`, `Animals` and
`Startle` emit `Cry`. The audio schedule reads all eight ([audio.md](audio.md#data-flow): a whistle plays the AI
train's horn, and a hit with a train in it crashes as steel), and the render schedule reads `Skid`
(tyre marks and smoke), `Lightning` (the bolt and the flash) and `Explosion` (the blast). In
`update`, `CrashDamage` reads `Impact` later in the same step, `Perceive` this step's `Impact`,
`Honk` and `Whistle` events, `Startle` this step's `Impact` events and `Animals` this step's
`Whistle` events and the `Honk` events since its last run: these are the only traces an event leaves
in the components (`Damage`, and the moods and `Witness`es it sets). An in-cloud flash may lie off
the map; a bolt never does. Five events are host intents, which no system emits and the host sends
with `runtime.send`:

- `SetHandling` (set one handling knob to a value): the host's handling store
  (`src/hud/handling.ts`) sends it for the settings and the dev debug menu; `ApplyHandling` reads
  it.
- `SetClock` (set the game time and/or its rate): the host sends it to hold the clock behind the
  title card (`holdClock`, see [Host loop](#host-loop)), and the dev sky store for the debug menu;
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

Snapshots hold no events: `CrashDamage`, `Perceive` and `Startle` read each `Impact`, `Perceive`
each `Honk`, and `Perceive` and `Animals` each `Whistle`, in the step it is emitted (`thisTick`), so
a snapshot between steps loses none and a restored save plays on alike.

Static data is module content, not state. `MAP` (`src/sim/map/global.ts`, which
`src/sim/map/index.ts` re-exports with `graph`) is the map's global file, decoded once at load: the
roads' attributes, the rail, the graph, the railway, the aerialways (`MAP.lifts`, a key of the line
only where the map has any: on Lunigiana, Zum Zeri's), the tile list, the coarse grid and the
tables baked from the tiles' layers ([map.md](map.md#map-files)), and no vector geometry. Its JSON
line holds all but the bulk arrays and tables, which follow it as packed sections of whole numbers:
the coarse grid's heights and cover, the graph's coordinates (in decimetres), edges and traffic and
walk sets, the lanes (indices into the line's table of their distinct values) and the parked
spots (decimetres, milliradians and flags: the parkable lane classes each spot stands level for, and
a truck's).
The farms and the lamps are in the tiles that hold them ([A tile](map.md#a-tile)); the walk
edges' residents, the parked cars' rests and the farms' centres are in no file, as the game works
them out where it reads them. `decodeMap`
(`src/sim/map/format/global-file.ts`) hands them back as plain arrays and objects, every value the
double `JSON.parse` gave when they were on the line (up to format versions 5 and 6), the lanes
apart: they stay the indices the file holds, a `Uint8Array` per lane class (a `Uint16Array` past 256
distinct offsets) beside the table of offsets (`MAP.lanes`, `LaneTable` in
`src/sim/map/lane-table.ts`), since a double per lane takes eight bytes where an index takes one or
two. The line the game parses at load stays within the 8 MB issue #5 set
([map.md](map.md#the-global-file)). The
dense layers (terrain, walls, trees, land cover) and the vectors (the roads' lines, the buildings,
the water, the areas and the barriers) live in 2 km tiles, and only the tiles round the player are
in memory (`src/sim/map/tiles.ts`, the vectors' lookups in `src/sim/map/vectors.ts`): the host
hands them over and lets them go ([Tile streaming](#tile-streaming)); in Node a lookup reads a
missing tile from disk, and in the browser it throws "map tile i_j not loaded". Which tiles are in
memory is never observable: every lookup gives the same answer, in the same order, whichever tiles
are there and in whatever order they came (`tiles.test.ts`, `tiles.long-test.ts`, `vectors.test.ts`,
`ground.test.ts`, `tiles.map-test.ts`, `vectors.map-test.ts`, `seams.long-test.ts`), so a save
holds nothing of them and the tiles in memory are shared by every runtime. The edge lookups, the
per-model lane tables in `src/sim/route.ts` (read from the baked `MAP.lanes`, as indices into its
table of offsets, `offsetAt`) and the per-model rigs in `src/sim/chassis.ts` (`RIGS`: static wheel
loads, springs, inertias, steering lock, tipping threshold) are built once at load, and what a
lookup builds from a tile (its walls', trees' and buildings' broad phases, its road and river
buckets) the first time a query reaches it, dropped with the tile; none of it changes, so it is safe
to share between runtimes.
A rig under a handling off its real values (`rigFor`) is a pure function of the model and the
`Handling`, derived on first use and cached (the whole cache empties once it holds 16 rigs for
each model, 128 over the eight), so it is safe to share too. Its key, the knobs in menu order, is
kept per handling value read (a `WeakMap`): every car reads the one `Handling` each step, and
building the key for each was 5 % of a 3-minute joyride's CPU.
The railway's tables are too, built at load from `MAP.railway`: `LINES` (`src/sim/rail/lines.ts`:
each line as one polyline in arc length, run on past its terminals by its run-outs along the
map's track beyond them (`runOuts`, `src/sim/rail/run-on.ts`), straight past where that ends (a
line to a terminus, `terminus`, has none past that end), its speed limits, stations, tunnels and the track it runs on piece by piece, with a 32 m
`staticGrid` of its segments behind `linesNear`), `SHARED` (the same file: where each line runs on
another's pieces or run-out, mapping one line's s onto the other's, one stretch for as many pieces
in a row as they share), and `CROSSINGS`, `CROSSINGS_ON` and `APPROACHES`
(`src/sim/rail/crossings.ts`: each level crossing's box, built once, the lines crossing it at grade
with their s and strike-in, its stop lines and arms; per line the boxes it crosses, by s, which the
AI drivers, the crossings' demand and the traffic's busy boxes walk instead of every box; and the
traffic steps leading in, keyed by `stepKey`, each into the box it reaches first). Each box's road
line is the copy the build keeps beside the railway (`MAP.derived.crossings`), its width and class
the road's attributes in `MAP.roads`, so building them reads no tile: most boxes lie kilometres
from the start, where no tile need be in memory. The traffic edges
within 12 m of a line's track at grade, where no car turns round (`nearTrack` in
`src/sim/rail/roads.ts`), are a set built at load too. The
crossings' cycle and demand are pure functions in `src/sim/rail/barriers.ts`; boarding a train and
getting out (`src/sim/rail/boarding.ts`), the player's train's SCMT, buffer stops and trains
meeting (`src/sim/rail/collisions.ts`), what traffic does at them
(`src/sim/rail/roads.ts`), the trains as bodies and the level the world meets them on
(`src/sim/rail/bodies.ts`), the AI driver's look-out (`src/sim/rail/lookout.ts`) and what people
make of the railway (`src/sim/rail/senses.ts`) are pure functions of the trains, the crossings'
states and the map. The train models (`TRAINS` in
`src/sim/rail/models.ts`) decode no map, so the schema can import them.
The sky's tables (the national temperature normals, the odds' rows, the regimes' `REGIME_SPECS`)
are module content as well. The map's place (`place()`, `src/sim/sky/place.ts`: its origin, its
5th-percentile height and the way its ground falls) is per-load map content: the build fits it over
the heightmap of the map's listed tiles and writes it into the global file (`MAP.place`), and
`src/sim/map/global.ts` hands it over with `providePlace` once it decodes the map, as the host hands
the map file to `provideMap`; with no map loaded it is the reference site, the shipped map's place.
So the sky
modules the schema and the HUD import (`regimes`, `clock`, `calendar`, `astro`, `place`, `day`,
`climate`, `odds`, `plan`, `local`, `readout`) decode no map, and every Italian map gets its own sun
and climate (`sky/__tests__/mapfree.test.ts` asserts both); `sky/weather.ts` decodes it, for the
heights (the tiles' lowest and highest nodes, `MAP.tiles`) and the bounds.

The tables a load would otherwise work out from the tiles' layers, which the game holds only near
the player, are baked into the map files by the game's own code at build time
([map.md](map.md#the-global-file)): the lanes (`MAP.lanes`), the parked spots' level bits and the
Carabinieri's two cars' spots with their rests (`MAP.spawns.parked`, `MAP.spawns.carabinieri`; every
other rest is worked out where a car is parked, see below), the water's beds (`Water.floor`, in the
tiles with their water), the farms (`TileData.farms`) and the street lamps (`TileData.lamps`), each
in the tile that holds it with its index in the whole map's list, each by its owner module's code
(`src/tools/bake.ts` calls it, handing over the whole map's vectors joined from the tiles), and the
place. So are what readers far from the player need of the vectors (`MAP.derived`): each level
crossing's road line, each platform's rings and each station's building, which the railway and the
trains' look-out read anywhere; the bells the audio hears all over the map (`bellsOf` in
`src/tools/bells.ts`). What the game can work out where it reads it, inside `STEP_REACH`, the map
keeps no table of: a parked car's rest, a walk edge's residents and a farm's centre ([ADR
0009](adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)). Each bake is one entry of a
registry: its landing in the map and its empty value in `BAKES` (`src/tools/bake-landings.ts`), its
run under the same name in `bake.ts` ([map.md](map.md#pipeline)).
`src/tools/__tests__/bake.map-test.ts` (and `cesena-bake.map-test.ts` for Cesena, in a process of
its own) runs every bake and the place fit again, checks the railway's copies against the whole
map's vectors, and fails while one is stale; `bake.test.ts` and `cesena-bake.test.ts` do the parked
spots, water beds and farms round Monzone and Cesena's start. The land cover is read from the tiles
(`coverAt` and `coverIndexAt` in `src/sim/map/cover.ts`: each tile holds its 500 × 500 cells,
rasterised for that tile at build time), and `surfaceAt` (`src/sim/map/surface.ts`) buckets each
tile's roads in 32 m cells the first time a query reaches it. The lookups are compact static grids
(`staticGrid` in `src/sim/collide.ts`, item indices packed into one `Int32Array`, a bit per cell
for whether it holds any and the lists of those that do, the fill's scratch let go once filled),
the walls, trees
and buildings one per tile on the whole map's lattice (`src/sim/map/lattice.ts`). A grid counts its
cells from its items' lowest corner, but a lookup whose order the game draws on counts them from the
region's anchor (`ANCHOR` in `src/sim/map/index.ts`): the traffic and walk edges round a point
(`edgeIndex` in `src/sim/edges.ts`, which `Populate` picks from), the parked spots and the farms near
one. From the lowest corner, Sarzana's part, 10 km south-west, reordered the 64 traffic edges round
Monzone from the third on, so with the same draw `Populate` took another, every draw on the shared
`Rng` after it fell otherwise, and the seeded scenes round Monzone played out anew
(`route.test.ts`, `collide.test.ts`). Two lattices the game draws on still count from the lowest
corner of their items, which the build bakes in the map file, so a part that reaches farther south
or west moves them: the buildings' (`MAP.vectors.lattice.buildings`), in whose order a cat picks the
house it sits by (`buildingsNear` in `src/sim/population/farms.ts`: on a 150 m grid round Monzone,
43 of the 88 points with houses within 45 m have them in another order than on the map before
Sarzana's part), and the walls' (`MAP.walls.lattice`), so a body meets the walls round it in another
order and a collision at a corner may resolve otherwise. Counting either from the anchor moves every
seeded game once, on every map (the houses by their index alone turned the stuck car round in three
traffic scenes and let a cat into a road passage under a house in Gragnola), so the two are left to
be counted from it together. Every other lookup the sim reads in its grid's order only adds (the
residents round a point, whose sums come out the same in any order on 8,450 walk edges round
Monzone), ORs or keeps the least of what it finds, or, as `ownSide` does with the lines round a
walk, sorts it first:

- `wallsNear` (`src/sim/map/walls.ts`) indexes each tile's walls straight from its decoded flat
  arrays and its trees as points, building a tile's grids the first time a query reaches it, and
  makes each trunk's square (`pushTrunk` in `src/sim/map/kinds.ts`) only when a query reaches it. It
  walks the lattice's cells the box touches and takes each cell's items in the whole map's order
  across the tiles that hold some, so it answers exactly as one grid over the whole map did, the
  same walls in the same order ([map.md](map.md#a-tile)): the physics pushes out of walls one by one
  and keeps the first of equal-time hits, so another order would move collisions at corners. It
  reuses its answer array and the segment objects in it until the next call of the same kind: copy
  the coordinates to keep them. Each wall it hands carries its level when it has one (a bridge's
  parapet stands at its deck's top, a bore wall at its tunnel's floor, a wall under a deck at the
  ground's level there,
  [map.md](map.md#10-collision-walls-wallsts-parapetsts-bore-wallsts-deck-wallsts)), and the query
  answers every level: `wallsAlong` (`src/sim/body.ts`) keeps the walls a body meets standing at the
  level it is
  given (`meets`: a wall with no level, or one on one level with it, `onOneLevel`), every wall when
  it is given none. The physics, the contacts and the trains' strikes give a car's wheels
  (`wheelsAt`), `carClear` the level it is asked at (a traffic spawn's road surface, a parked spot's
  settled wheels, a teleport's ground), and the baked lanes their road's surface where the edge
  passes nearest a parapet. Everyone on foot gives their `Footing`: the player's step
  (`PlayerFoot`), the pedestrians' and the animals' (`walkBy`, `walkDry`, a follower's way round a
  wall), the contacts' shoves, the trains' strikes, a witness's line of sight (`inSight`) and the
  vehicle in reach (`vehicleInReach`); the doors give the player's footing in the vehicle
  (`freeDoor`), a fleeing driver's and a wreck's the vehicle's wheels, and a train's exit the ground
  beside its cab. Only the people's and animals' spawn checks still meet every wall, which only
  keeps them a little further off one.
- `buildingsIn` (`src/sim/map/vectors.ts`: each tile's buildings in 64 m cells on the buildings'
  lattice, `MAP.vectors.lattice.buildings`, handing each building's index in the whole map's list,
  the building and its box) and `treesIn` (the trees as points, `src/sim/map/walls.ts`, handing each
  tree's position, size and id: its height and crown, `treeSize` in `src/sim/map/kinds.ts`) are broad phases that call back with candidates; callers run the
  exact test. A building lies whole in every tile round it, so `buildingsIn` reads every tile its
  cells reach and marks each building by its index: it answers in the whole map's order, each
  building once, as one broad phase over the whole map did. The sim (the residents, the farms, the
  spawns' indoor checks), the renderer (the sight lines) and the audio host (streets, wall
  materials, birds) share them. `buildingsInMemory` is the host's alone: it reads the buildings of
  the tiles in memory and passes over the rest, in no set order, for the sound paths' occlusion and
  the dogs ([audio.md](audio.md)), whose answers do not depend on the order.
- `coarseHeightAt` and `coarseCoverAt` (`src/sim/map/coarse.ts`) read the global file's coarse grid
  (64 m) anywhere, for the hosts' reads far from the player (sound paths and their ground, the shadow
  fit, lightning); the sim never reads them.
- `edgeIndex` (`src/sim/edges.ts`, re-exported by `src/sim/route.ts`) answers nearest-edge and
  spawn-band lookups without scanning the whole graph. One grid stands over every edge
  (`everyEdge`), and each network is a view of it: `trafficIndex` and `walkIndex` (`view`, with
  `isTrafficEdge` and `isWalkEdge`, a byte per edge, as the test), pasture's roads out of a tunnel,
  and through `where` the `peopledIndex` and each lane class's `usableByClass`. A view gives the
  answers, in the order, of an index of its edges alone, which `route.test.ts` and
  `route.map-test.ts` check against `edgeIndex(edges)`. It reads each edge's chord and midpoint from
  the edge's two nodes (`graph.nodeX`, `graph.nodeY`) when asked, building nothing per edge
  (`distanceToEdge` goes through `distanceToSegment`). A view's `member` test is asked of every edge
  the grid visits, so it is cheap; a `where`'s `keep` may work something out, so it is asked last,
  of the edges in range only. A view asks the grid more edges than a grid of its own would
  ([Start-up](#start-up) has what they save and cost).
- `waterAt` (`src/sim/water/rivers.ts`) finds the lake, sea piece or river polygon a point lies in
  (still water first), else the nearest reach of a river or stream within its bed in 32 m buckets,
  all from the tile holding the point (`placeAt`), each reach with its two vertices' bed, depth and
  speed per unit discharge (`channelOf` in `src/sim/water/channel.ts`, from each water's baked bed,
  `Water.floor`), built from the whole pieces and areas the tile holds the first time a query
  reaches it; in a river polygon, the nearest reach of its own waterways where they run in it, each
  cut at its edge (the cut puts them in every tile the polygon lies in). It reads only the polygon's
  edges in the point's band of y and the reaches near its 32 m square, gathered on first use
  ([water.md](water.md#depth-and-current)). Of equally near reaches it
  keeps the first in (water piece, vertex) order, as one grid over the whole map did. `waterUnder`
  and `walkDry` read them the same way, and `waterIndex` builds these lookups over any water and
  areas: a test's, or the whole map's as the map checks' oracle. `initialRivers` keeps the rivers it
  has worked out for a start and seed (a pure function of them), and `petAt` the
  evapotranspiration's heat index per latitude.
- `groundZ` (`src/sim/map/ground.ts`) is where every wheel, foot, sound source and drawn actor
  stands, in m a.s.l. Its rules are the ground model's (`src/sim/map/ground-model.ts`), which reads
  no map: `ground.ts` binds it once at load to the game's ground data (a cell's nodes in whole
  decimetres, the road buckets holding a point, a road's line near it, the platforms), and the
  tests bind it to whole data (`wholeGround`), so the game and the tests read one set of rules and
  the same data gives the same answer to the bit ([ADR 0003](adr/0003-ground-model.md)). The map
  build binds it too (`src/tools/build-ground.ts`: the grid's nodes rounded to the decimetre the
  file ships, the shipped road lines, the laid platforms), for the ground under the decks, the walls
  there and the parapets, so a change to a rule reaches them at the next rebake. The ground is the
  terrain as its mesh is drawn (each 4 m cell split along its SW–NE
  diagonal), or a station platform's top where that is higher (`platformTop`, from
  `MAP.railway.platforms` and the rings `MAP.derived.platforms` keeps, so it reads no tile),
  at-grade roads `ROAD_LIFT` above their profile (blended where several overlap, so a junction's
  ground stays continuous where their profiles disagree; a road at grade meeting a deck's end or a
  road tunnel's end stops there, under the deck inside the width of any deck segment and in the bore
  inside its walls, and keeps its rounded end beside them, as the track 173044034 does at its 78°
  joint with the bridge 697036175: `underCut`, so an approach's round end lifts no wheel in a bore
  to the hill's level, issue #265; where a road
  at grade goes on in line (a turn under 30°) from a narrower one, no third road at the joint, it
  reaches behind the joint no farther than the narrower one, `behind`, so a widening starts at its
  joint; in front of a tunnel's mouth or a deck's end a road at grade over the approach's last
  segment with no junction with it is another level, and a caller keeps the surface nearer its level,
  `approachUnder`; all in `src/sim/map/ground-buckets.ts`, which builds the road segments the
  model reads),
  and bridge decks
  and tunnels kept to the level nearest the caller's previous height (a wheel on a deck or in a
  building passage `ROAD_PAD` past its carriageway, in a road tunnel's bore out to `BORE_PAD`, 0.8
  m, past its bore walls, which stand `BORE_KERB`, 1 m, past its carriageway, so a car's side in
  the kerbs, or its body's corner past the circles that meet a bore wall, its roof's as it rolls,
  stands on the floor, not on the hill over it, issue #265 (`wheelReach`); past a mouth, where its
  walls end and no other road tunnel ends or runs on through (a building passage going on or not),
  none, so the approach keeps its own level up to the mouth (past both lines across the mouth,
  square to its end segment, where its drawn bore ends, and to the way in to its vertex 5 m or more
  off in a straight line, which a portal at the mouth faces, `chordIn`, out to that reach either
  side, `pastMouth`, on each of its segments within twice the floor's reach and `ONE_LEVEL` of the
  mouth, so no segment's round end reaches past it: past a 1.4 m first segment the next one's did, a
  step over Cesena's 161037266's approach; dropped instead, the round ends at the bend of
  Lunigiana's 4 m path tunnel 1326730181, near both its mouths, left the outside of the bend no
  floor; past the end segment's line alone, a car 0.24 m inside the portal past a 0.9 m end segment
  turning 37° stood 2 m under the floor, Cesena's path tunnel 305071288, and past the chord's alone,
  where no portal stands, the hill stood up to 4.2 m over the floor inside the drawn bore,
  Lunigiana's path tunnel 1311831121; where only a building passage goes on, the floor's round end
  reached 2.5 m on into the hill beside the passage, Cesena's 1564622924); with `verges`, a deck or
  a tunnel reaching out to its walkers' verges alongside it (a road tunnel out to its floor's reach
  at least, round its ends too, so a walker inside its walls stands on its floor: cut to the
  carriageway's half past each segment's end, the outside of a bend held no one on foot, who stood
  9.4 m up on the hill round Cesena's path tunnel 615269461), and else past its ends no farther
  along it
  than a wheel's reach, so the verges at a span's end hold no walker on its level over the next
  span rising from there; where several are within `ON_DECK` of that height, a fork or the joint of
  two spans, they blend, each weighted by the square of how far inside its reach the point lies, as
  a share of that reach, and by how much nearer than `ON_DECK` it stands; with none, a caller inside
  a road tunnel's walls (`wallsOf`) less than `ONE_LEVEL` over its floor, where no road at grade is,
  stands on the floor: the hill the bore is dug through is no ground in it, where at a shallow end
  it lies lower than that, the portal's throat, as a car's wheel thrown up 0.9 m off the SR445's
  approach found it, issue #265 (a way over a tunnel stands more than `ONE_LEVEL` over its floor,
  `levels.map-test.ts`);
  `atGrade` keeps the hill there). `footZ` is where someone
  on foot stands: given their previous height, the ground nearest it with the decks out to their
  verges (what `FindFooting` keeps in `Footing`, through `settleFooting`, and where getting out of a
  train steps down, nearest the rail head); with none to go by, on a road bridge's deck or in a road
  tunnel within its reach to its verges, else the highest ground. The platforms are bucketed in 16 m
  cells at load; the road
  segments go into 16 m buckets on the origin's lattice, built from a tile's roads the first time a
  query reaches it and dropped with it, and each bucket is read from the tile holding its middle, so
  a pad across a seam reads each bucket from its own tile and the answers are the whole map's to the
  bit, junction blends included (`ground-slice-N.map-test.ts`); the model builds the buckets, by
  road then vertex, the order the blend sums in. `groundZ`, `footZ`, `drawnZ`, `atGrade`,
  `deckNear` and `surfaceAt` read the tile under the point (a box, each bucket's), which the host
  keeps in memory round the player. `roadLevel(road, x, y)`, a road's level where a vehicle or
  walker on it stands, reads the road's line from the tile under the point, so it
  answers within `HALO` (32 m) of the road and is undefined farther off, where nothing stands on it:
  a spawn or a first footing there settles at grade. The renderer converts it to render y
  (`src/render/ground.ts`).

The population's tables are static data too, pure functions of the map shared by every runtime: the
residents within 60 m of each walk edge and the walk edges people live along (`residentsAlong`,
`peopledIndex` in `src/sim/population/density.ts`), each edge's sum **worked out when read** on its
first use from the buildings of the tiles round it and kept in a memo per edge (no map file holds
them: `worked-out.test.ts` checks the sum, and `bake.map-test.ts` the farms' `rural` bit, which
reads the same sums); a parked car's rest is worked out the same way where the car is parked
(`restOn` in `src/sim/parking.ts`, called by `asParked`); the farms, each in the tile that holds its
building's centre, in a 64 m grid of the region's anchor per tile (`farmsNear` in
`src/sim/population/farms.ts`), made on first use from the tile's farms (`TileData.farms`: each
one's building and flags) and their buildings' centres (`buildingCentre`), read cell by cell over
the tiles its box reaches and answered in the whole map's order, as one grid over the whole list did
(`farm-order.ts`: a map check for every farm, a test round Monzone station); and the residents ahead
of each way out of a junction (`nextWalkEdge` in `src/sim/route.ts`), cached as walkers first reach
it. What reads the buildings round a point reads them from the tiles through `buildingsIn`, in the
whole map's order: `residentsNear` works each home's residents out from its record (`residentsOf`,
in float32, and its centre, `buildingCentre`), and the farms' ground checks (`indoors`,
`buildingsNear`, which returns the buildings themselves, ruins left out, and `pasture`'s wall check)
do the same; a farm's own building is read at its centre (`farmBuilding`, through `buildingAt`). A
sum of residents depends only on which homes it counts, so its bits never depend on which tiles are
in memory (`density.test.ts`, `density.map-test.ts`).

Host state stays in the host: which map tiles are in memory and the tile stream's downloads
(`src/stream.ts`), the camera, the render clock, the three.js scene and nodes, the streamed world's
chunks and the pieces and trees of its tiles, the minimap's tile canvases, the full map's overviews
while it is open, the tyre marks and smoke, the wrecks' smoke and flames, the level crossings' arms and lights (set every frame from the saved `LevelCrossings`), the
sky host (its lights, the eased exposure and lamps, the clouds' drift and the shared sky uniforms,
worked out again from the saved clock and weather every frame, and the shadow box's held size and
its wait to shrink, `holdBox`, which a fresh host starts on the view's own step, so a loaded save
needs nothing), the
tile worker and the tiles it is decoding (`src/tile-decoder.ts`; the worker itself keeps nothing
between two tiles), the
HUD's DOM, the player's handling (a preset's name or the knobs set by hand, kept in `localStorage`
by `src/hud/handling.ts`), the player's graphics choice (a preset's name or the switches, kept in
`localStorage` by `src/hud/graphics.ts`) and the blob shadows it shows, the combat subtitle choice
(kept in `localStorage` by `src/hud/combat-captions.ts`), the mark a failed start leaves
in `localStorage` until one succeeds (`src/cache/drop.ts`, [Repeat visits](#repeat-visits)), the dev
sky store (nothing stored), and the audio context, live voices
and the director's memory of each sound source, thunders on their way included (pruned as sources
go; see [audio.md](audio.md#where-state-lives)).

## Input

1. `src/main.ts` makes `Keyboard.actions(window, bindings)` and passes it as the `KeyboardInput`
   service. In mobile mode ([HUD](#hud)) it passes `withTouch` (`src/hud/touch.ts`) instead: the
   keyboard's snapshot with the touch controls' added. The stick holds the direction keys it leans
   more than 22.5° toward, so it has the keys' eight directions, and each button holds its key;
   every key has a button. A key is held while any of them holds it, so the sim cannot tell a tap
   from a key. A control the player's mode or vehicle hides is `null` in `Touch`'s layout, so one
   hidden under a thumb that stays down (the stick on getting in, ◀ on getting out, ◀ ▶ on
   boarding a train) lets go of its keys.
2. `CaptureInput` (Ritmo's `InputCapture.system`) copies its snapshot into the `Input` resource
   at the start of each step.
3. Systems read `Input`: `held` for movement, steering, handbrake and guard; `pressed` (once per
   press) for the action, turn and punch keys. No sim system reads `horn` (H): only the audio
   schedule does.

`bindings` in `src/sim/schema.ts` is the only list of keys. Tests and replays use the same path:
`Keyboard.scripted(bindings, timeline)` replaces the live keyboard.

## Start-up

The title card doubles as the loading screen: it says the game is in early development, downloads
the map's global file and the tiles round the start, builds in named steps, and asks for a key only
once the first frame is drawn.

1. `index.html` is static, so the card shows before any script runs. Its entry, `src/boot.ts`,
   imports the card (`src/hud/title.ts`), map selection (`src/maps.ts`), the map source
   (`src/sim/map/source.ts`, where a run gets its map files, which decodes nothing) and the
   download helpers (`src/stream.ts`, which imports no sim module), keeping simulation setup out of
   the entry module.
2. `boot.ts` validates `?map=` and fetches the selected global file, a hashed asset: `monzone.bin`
   by default, or `cesena.bin` for `?map=cesena` ("Downloading map"). It counts the bytes against
   `Content-Length` (the bar's first 22%, with "x / y MB"), gunzips with `DecompressionStream`
   while the file arrives, then decodes it itself (step 3) and hands the map to
   `provideDecodedMap`, which throws once the map is decoded (one map per process, [ADR
   0002](adr/0002-one-map-per-process.md); a host with no decode of its own hands the bytes to
   `provideMap`). The files are named `.bin`, not `.gz`: Vite's server would label a `.gz` as
   `Content-Encoding: gzip`, and the browser would then gunzip it first.
3. It imports the game in parts, with a paint between them, because each import evaluates only the
   modules the earlier ones left, and so that no piece of work holds the page for long: a task over
   50 ms is a long one, and a start's should stay under 200 ms.
   Work that would run longer runs in slices: a generator that yields at its seams, driven by
   `drive` (`src/slices.ts`), which pauses on a message (`yielded`: a timer in a background tab
   waits about a second) whenever 50 ms have passed since the last pause. "Decoding map" reads the
   global file's line (`globalHeadOf`), names the start tiles from it (`tileIndex`,
   `src/sim/map/tile-index.ts`, which `src/sim/map/tiles.ts` is built on) and starts their download
   at once, then decodes its packed sections in slices, a section at a time (`decodeMapSteps`,
   [Where state lives](#where-state-lives)). It imports `src/sim/map/index.ts`, which takes that map
   (`takeDecodedMap`), and `src/sim/map/tiles.ts`. While the start tiles' bytes come ("Downloading
   terrain", then "Planning traffic" from when they are in, whether the decode or this work is
   left, until "Decoding terrain") everything that reads the
   map but no tile is imported or built, each piece in a task of its own: `src/sim/edges.ts`'s
   indexes, `src/sim/route.ts` with each lane class's dead ends (`readyDeadEnds`, a class a
   step), the rail lines, the crossings and `src/sim/rail/roads.ts`, and which tiles each chunk of the
   world reads (`chunkTilesSteps` in `src/render/chunk-tiles.ts`, 64 chunks a step, handed to the `World` by
   `providePlan`). The modules come as `import()`s started together, so their files download at
   once, and `main.ts` is imported too: its imports evaluate and it makes the renderer and the sky
   host, then waits at `handedOver` (`src/handover.ts`) for the plan and the tiles. The start tiles
   are every listed tile over [`MAP.spawns.player` ± 1000 m]² (`tilesOver`, `NEAR`), on Lunigiana
   -1_-1, 0_-1, -1_0 and 0_0. They come in parallel, all
   their headers first, so the bar (22% to 60%, `GLOBAL` and `DOWNLOAD` in `boot.ts`, shares set by
   the bytes of the global file and its start tiles) counts the bytes against their summed
   `Content-Length` and never runs backwards. "Decoding terrain" hands each to `provideTile`. Then it
   lets `main.ts` go on (`handOver`, "Loading the game").
4. `main.ts` first makes the renderer and the sky host, every light and weather mesh in it, so they
   exist before any shader compiles; this runs while the start tiles download (step 3). Once
   `boot.ts` has handed over the tiles and the plan it builds the rest in steps with top-level
   `await`, each named on the card and each task short (`yielded`): the world ("Planting trees":
   `new World`, which reads no tile and takes the chunk plan `boot.ts` made, then `tileProvided` for
   each tile `boot.ts` handed over, a task apiece, bucketing its trees and making its buildings,
   roads and rivers into pieces) and the tile stream, then the HUD, the runtime (its making and
   `setup`, about 24 ms in Node: the farm list and the first fill, each a task of its own), the
   clock's hold and the first audio tick, then every chunk of the first view, built 40 ms at a time
   nearest first (`World.update`'s budget, as one pass would build them). Every tile the first steps
   read is in memory already: `boot.ts` handed over every tile within 1 km of the start, more than
   the 600 m round the player a step reads.
5. `main.ts` compiles every program the game draws (`view.compile` with the stand-ins, see
   [Rendering](#rendering)), runs the render schedule once (it makes a node for every actor in
   view) and draws the first frame itself, each a task: a throw there fails start-up on the card
   with the step's name (step 6), not inside the loop ([Host loop](#host-loop)).
   It then drops the presses of keys hit while loading (held keys stay held, as `pausable` does),
   starts the loop, arms M and calls `titleReady`. The card swaps the bar for "Press any key"
   ("Tap to play" in mobile mode) and hides on the next key, click or tap, which runs the game
   clock ([Host loop](#host-loop)). Once the card is up, `boot.ts` registers the service worker
   that keeps the downloaded files for the next visit ([Repeat visits](#repeat-visits)).
6. If any step throws (the download, a missing WebGL), the card keeps the step's name, shows the
   error (`role="alert"`) and a Retry button that reloads; a failed module import stays failed
   until a reload. A failure also drops the service worker's cache (`dropAssets`,
   [Repeat visits](#repeat-visits)), so the reload reads the network, unless a map file's download
   lost its connection for the first time in a row (`ConnectionError` in `src/stream.ts`). Retry
   stops Enter and Space from reaching the game's keyboard, which cancels them at the window. When
   the scripts themselves fail to load (a network error, or an `index.html` cached from before a
   deploy asking for removed assets), a small inline script in `index.html` shows the same error and
   Retry, and drops the cache the same way.

The step name is a polite live region, so screen readers hear each step; the byte count beside it
is not, so chunks stay quiet. A background tab has no animation frames and slows timers to about
one a second, so there each step yields on a `MessageChannel` message instead (the seven steps would
otherwise add ≈ 7 s), as every pause between slices does (`yielded`).

Measured with the production build in headless Chrome on an M4 Pro, 1280×720, before the day
cycle (its dev-server numbers are under [Measured](#measured)):

| Case | Before | After |
|---|---|---|
| local server | first frame at 1.9 s; JS heap after GC 117 MB | "Press any key" at 0.63 s; 88 MB |
| 4× CPU, 1.5 MB/s | the 15 MB script in at 9.8 s (a dead "Press any key" until then), one 3.5 s task, first frame at 13.5 s | map in at 4.6 s, ready at 7.1 s, longest task 0.64 s |

The limits issue #5 set on the game hold for every part: the first frame within 0.9 s and the JS
heap after GC at the start within 150 MB (issue #180's, 245 MB before it; `pnpm perf` on a
production build, three runs, standing in the part's towns too:
[map-parts.md](map-parts.md#adding-a-part)), every tile at most 0.7 MB gzipped and the global file's
JSON line at most 8,000,000 B (`src/__tests__/maps.map-test.ts`). Lunigiana holds 4 tiles at the
start, so the vectors of the others stay on the server, and the
start's four hardly change as parts join. What grows with the map at the start is what the game
holds whole: the global file, its JSON line (the roads' attributes and the POIs most of it), and
the chunk plan over the box and its apron ([Rendering](#rendering)). Fosdinovo's part took the line
past the 8 MB, which the game parses at load, so the graph, the lanes and the residents moved into
packed sections after the line (format version 6, [Where state lives](#where-state-lives)), and
Sarzana's inputs (issue #20) put the line and the largest tile past their limits again, so format
version 7 moved the parked spots, the farms, their centres and the lamps into sections after the
line and each tile's vector coordinates into a section after its own ([map.md](map.md#a-tile)).
Cesena's 255 tiles cover its region and stream around the player, so its vectors are stored with the tiles and loaded only near the player.

What the game builds at load from the whole map grows with every part as well: the road graph and
the lookups over it, and the static grids over the whole map's box. Each part from Sarzana's on
brought the start near or past the 245 MB check, and these cuts keep it compact, each answering
exactly as before (the saves of seeds 1, 7 and 42 after 3,600 steps hash the same with them and
without, SHA-256 of the save's JSON every 600 steps, and every map built with them is the build
before to the byte):

- `staticGrid` lets go of its fill's cursor once filled (the fill's arrow captured it in the scope
  the returned query closes over, so every grid kept a second cell-sized `Int32Array` alive), and
  keeps a bit per cell for whether it holds any item and the lists of those that do, where it kept
  a list start per cell: most cells of a grid over the whole box are empty. The bits, a count of
  held cells per 32 and the held cells' starts give each query the same items in the same order.
- `graph` holds the road graph in typed arrays and builds no object per node or per edge. A node is
  an index into `MAP.graph.xy` (`graph.nodeX`, `graph.nodeY`), an edge one into `MAP.graph.edges`
  (`graph.edgeA`, `edgeB`, `edgeRoad`) and a `Float64Array` of its length (`edgeLength`, the sum of
  the squares' root as before), and the edges at a node come from two `Int32Array`s, each node's
  run of edge indices in edge order (`graph.edgesAt`, which hands back an array of its own).
- `src/sim/edges.ts` reads each edge's chord and midpoint from its two nodes when asked, with the
  same arithmetic on the same doubles, instead of keeping an object of each per edge. The queries
  build nothing per edge, as they run every step.
- `isTrafficEdge` and `isWalkEdge` keep a byte per edge for the two networks, where the walkers'
  routes kept a `Set` of the walk edges and the level crossings and their traffic rules a `Set` of
  the traffic edges each.
- `edgeIndex(...).where(keep)` gives the queries over the edges `keep` holds on the grid of the set
  they come from, in its order and with the answers an index of the subset alone gave: the four
  lane classes' `usableByClass` ask `trafficIndex`, and `peopledIndex` asks `walkIndex`. A grid is a
  cell index over the whole map's box (4–5 MB) however few edges it holds.
- One table from each traffic edge to its place among the traffic edges (`trafficSlot`) reads every
  lane class's lane offsets from `MAP.lanes`, where `route.ts` copied each model's into a table over
  every edge and direction.
- A tile holds whole every river whose river polygon comes near it (Pontremoli's tiles hold the
  Magra, the Vara and their tributaries down to the sea), so what the sound and the water's lookups
  build from a tile keeps only what a lookup reading the tile can ask for (`tileRegion`,
  `placeRegion` in `src/sim/map/tiles.ts`; [audio.md](audio.md), [water.md](water.md)).
- The global file's float decoders `slice()` their arrays to their length, as `fromWords` already
  did: an array grown by pushes keeps up to half its length again spare.
- Each lane class's dead ends are bits, one per direction of every edge (`peel` returns them; `Bits`
  in `src/sim/bits.ts`), where `route.ts` kept a `Set` of each class's dead-end steps, an entry
  apiece where the bits take one bit. The tractor's class (issue #173) had taken the phone's heap
  after GC past the budget.

The render's own hold on the start heap was cut too, to make room for the ground cover and the
ambient life under the budget (issue #224, the graphics spec's slice 10). The heap reading counts
every `ArrayBuffer`'s backing store, so the cuts are typed arrays, each drawing exactly as before:
every chunk round Monzone station, Sarzana and Aulla builds the meshes the world built before them,
to the byte, tree instances included ([Start-up budgets](#start-up-budgets)).

- The world's tree buckets hold one `Int32` a tree, its index in its tile's list and which of its
  images stands in the chunk (itself, or a mirror across one or two map edges), where they held its
  x, y, size and seed as four `Float64`s; a chunk's build works the four out from it (`chunkTrees`
  in `src/render/trees.ts`). The four start tiles' 278,453 trees and mirrors took 8.9 MB and take
  1.1 MB.
- A chunk's static meshes (its terrain, solid, buried, decal, water and glow) drop their arrays once
  three has uploaded them, keeping the bounding sphere culling reads, worked out as the chunk
  builds, as the tree models do (`staticMesh` in `src/render/world.ts`): nothing on the CPU reads
  them after. A lost WebGL context takes their buffers with it, so the world then drops every chunk
  in memory (`World.contextLost`, on `webglcontextlost` in `src/main.ts`), and the restore builds
  every chunk the view shows again at once (`buildView`, which lays their ground cover too while
  its switch is on: [Ground cover](#ground-cover)), in play or behind the paused settings,
  whose frame it draws again: no frame streams them in while the game is paused, and in play the
  first frame after it would only build a few. Dropped while the context is lost, their buffers'
  deletes are no-ops, not calls on a context already back.
- The world reads the chunk plan's boxes, narrowing a chunk's to its exact box in place once its
  terrain is in, where it kept a copy: six `Float32`s for each of 145,780 chunks, 3.5 MB (`takePlan`
  hands the plan to that world alone).
- The global pieces by chunk are a map over the 867 chunks the railway, the stations and the lifts
  reach, not an array of lists over all 145,780 (`bucketPieces` in `src/render/pieces.ts`).

One way of saving more held more: `edgeIndex` copying the edges it is given into an `Int32Array`
(a dead end's steps as a byte per direction did too, before their bits). A typed array counts in the heap this check reads, and a plain array of small integers is four bytes an
entry as it is, so only a set's or an object's overhead goes. To find what grows, take heap
snapshots at the start and standing in the part's towns, or a sampling heap profile
(`HeapProfiler.startSampling`, live objects after a forced GC) on the dev server.

The desktop's first frame is mostly the global file's gunzip and decode, which grow with every
part, so the next part that pushes it past the 0.9 s budget starts there.

### Start-up budgets

A cold start has a ceiling for each number a player feels, so that a map part or a feature cannot
make the game heavier unnoticed. `pnpm perf <url>` (`src/tools/playtest-perf.ts`, run by the
playtest bot, [docs/standards/playtest.md](standards/playtest.md)) loads the page with the cache
off at 1280×720, reports one JSON line and exits 1 when a number breaks its budget:

| Number | Budget |
|---|---|
| first frame (the card's "Press any key") | 0.9 s |
| MB over the wire before it | none, reported |
| longest task before it | none, reported |
| 95th-percentile frame over 10 s after the card | 17.5 ms |
| JS heap after GC | 150 MB |

The machine and the network are as they are, and the player stands still at the spawn. The game is
not measured as a phone. Until 2026-12-28 it was, against a first frame of 6 s and a longest task of
200 ms: the "phone" in the measurements below, and across these docs, is that profile, a CPU slowed
4×, 1.5 MB/s down at a 100 ms round trip and an 844×390 screen at a pixel ratio of 3. The heap's
budget is the 150 MB issue #180 asks for (issue #5's 245 MB before it; [map
standards](standards/map.md)). A frame is due every 16.7 ms at 60 Hz.

The bytes have no ceiling on a cold start, so the game may grow: the service worker keeps the files
a player has downloaded, and a warm start is held to 0.5 MB. A file comes over the wire again when a
deploy changes it, as a new map does the global file, or when the browser drops or refuses the
storage ([Repeat visits](#repeat-visits)).
They had one of 5.0 MB from issue #180 until 2026-12-28, when the start stood at 4.995 MB and any
addition broke it. A warm start that day downloaded 0.004 MB (production build, three runs, headless
Chrome 159 on an M5 Pro). The first frame's budget is measured on a local server, so it holds the
decode of the files loaded before it, not their download.

The bytes count the document and every file whose response ended before the first frame (Resource
Timing's `transferSize`, headers included; on a [warm start](#repeat-visits) also the service
worker's own requests).

One grid of every edge (issue #187, ADR 0009's last heap cut) took the phone's heap after GC from
155–156 MB on main (after format version 8) to 144–145 MB, and the desktop's from 154 MB to
142–143 (three runs of each build in turn, production build, headless Chrome 158 on an M4 Pro,
2026-12-11): the typed arrays of the three grids it replaces held 8.6 MB in Node, and the pastures'
edge list and its grid's closures go too. The 95th-percentile frame stayed 16.8 ms. A query visits
the edges of every network that share a cell, so 20,000 `nearest` pairs round Monzone took 72–73 ms
against main's 58–59 ms, 20,000 `around` over the traffic network 36–38 ms against 24–26 ms, and
over the walk network 20 ms against 18 ms (Node, best of 7). The saves of seeds 1, 7 and 42 hash as
main's every 600 steps over 3,600 steps. The heap budget fell to 150 MB with it, the last of the
three cuts (#188, #186, #187) ADR 0009 asks for.

The first frame's budget is only meaningful under a load average below about
5: the machine's other work moves it, not the cache. The start runs in slices and overlaps its
downloads ([Start-up](#start-up)): the global file decodes a section at a time while the start
tiles download beside it, the traffic lanes (each lane class's dead ends peeled over typed arrays,
`peel` in `src/sim/lanes.ts`), the rail lines and roads and the chunk plan are
built while they download, and `main.ts` pauses between its steps. The game no longer checks the
parts' masks (a tool does, and the region test checks every region's), `rail/roads.ts` tests each
traffic edge's box against the line grid before sampling it, and `staticGrid`'s cell loops are
written out.

Measured on 2026-12-12 (production builds served by `vite preview`, headless Chrome 158 with
`--mute-audio` on an M4 Pro under a load average of 5–8, three runs each, alternating main at 8e416f9f and
the sliced start):

| | Phone first frame | Phone longest task | Bytes | Heap |
|---|---|---|---|---|
| main | 6.32, 6.18, 6.17 s | 641, 617, 609 ms | 4.9 MB | 144–145 MB |
| sliced start | 5.59, 5.52, 5.52 s | 145, 147, 142 ms | 4.9 MB | 146 MB |

Every phone budget holds, with 0.4 s to spare on the first frame and 50 ms on the longest task. A
warm start (`pnpm perf --warm`) downloads 0.003 MB. The CPU profile that guided the slicing (issue
#179, dev server, before the one grid of every edge) left, at 150–190 ms each, the grids of
`edges.ts`, the pastures' grid, `setup` and `makeRuntime`, whose cost is their own computing: the
grids' cell counts, the first fill, the river and weather spin-up.

The van's lane class (map format 12, issue #172) adds its lanes to the global file: 32 KB over the
wire (4.556 MB on main at a5697a1a, 4.588 MB with it) and 2–4 MB of heap after GC. Three phone runs
each, alternating (production builds, headless Chrome 158 on an M4 Pro, 2026-12-13, load average
3–5): heap 149, 149 and 149 MB against main's 147, 147 and 145; first frame 5.42, 5.38 and 5.37 s
against 5.35, 5.30 and 5.38; longest task 143, 147 and 151 ms against 155, 145 and 158. The desktop
holds 147 MB. Every budget holds, the heap with 1 MB to spare. A phone run on a browser and server
just started once took a 249 ms longest task; none of the six alternating runs did, on either build.

The tractor's lane class (map format 13, issue #173) took the phone's heap past its budget, as
its lanes and the farm edges first baked in the file added to it; keeping each lane class's dead
ends as bits (above) brings it back under. The farm edges are no longer in the file: they are worked
out where read ([ADR 0009](adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)), so the file
holds none. The figures measured on each build are in its pull request (#225).

The tree models (issue #147) draw each tree as one of 3–4 variants (and, until #150 merged it
into its variant, a bare twin out of leaf) and two snags, and change what a chunk's trees cost.
Three phone runs each, alternating (production
builds, headless Chrome 159 on an M4 Pro, 2026-12-15, load average 6–7, against `main` at
4e01576a): heap after GC 147, 146 and 147 MB against 146, 146 and 146; first frame 5.64, 5.66 and
5.66 s against 5.64, 5.62 and 5.62; longest task 156, 160 and 161 ms against 165, 162 and 161;
4.882 MB over the wire against 4.878 (the first run of a just started browser, on this build, read 6.11 s
and a 556 ms task and is left out). Three desktop runs each: heap 144, 144 and 144 MB
against 144, 144 and 143; first frame 0.62, 0.62 and 0.62 s against 0.60, 0.59 and 0.61; 95th
percentile frame 16.7–16.8 ms on both. A chunk's trees (`treeMeshes` over the 1,087 chunks and
278,453 trees of the four tiles by Monzone, in Node, three passes after a warm-up, the models
built) take 0.20 ms on average, 0.36 ms at the 99th percentile and 0.50–0.56 ms at most, against
`main`'s 0.135, 0.21 and 0.39–0.42 ms. Every budget holds, the phone's heap with 3 MB to spare.

The woods through the year (issue #150) draw each deciduous tree as one model holding its bare
tree inside its leafy crown, 336–516 vertices against `main`'s 90–246 in leaf and 276–354 out of
it, and carry the floor's season in one float a terrain vertex (`litter`). A first build that
carried it in four floats, and each chunk's trees in a geometry of its own, took the phone's heap
to 149 MB of its 150: a build with no `litter` at all read 147, so the floor's floats were the
cost, and the browser's heap reading counts them. Three phone runs each, alternating (production
builds, headless Chrome 159 on an M4 Pro, 2026-12-16, load average 9–21, against `main` at
cc6b55a4, with the bus and the wider Cesena map): heap after GC 147, 148 and 148 MB against 147,
147 and 147; first frame 5.85, 5.69 and 5.63 s against 5.82, 5.90 and 5.64; longest task 177, 154
and 159 ms against 159, 161 and 156; 4.915 MB over the wire against 4.913; 95th percentile frame
16.8 ms against 16.7–16.8. Three desktop runs each: heap 146, 147 and 146 MB against 145, 145 and
145; first frame 0.63–0.64 s against 0.62–0.63; 60 fps on both. A chunk's trees (`treeMeshes`, the
four tiles by Monzone, 1,024 chunks and 264,669 trees, in Node, three passes after a warm-up,
against `main` at 475c9826) take 0.19 ms on average and 0.34–0.35 ms at the 99th percentile on
both; a chunk's terrain (`terrainChunk`) 0.80–0.83 ms on average and 0.96–1.00 ms at the 99th
percentile against 0.76 and 0.88–0.90, its cells' phase heights worked out. Every budget holds,
the phone's heap with 2 MB to spare.

The snow by each crown's ground face, the summer drought and the evergreens' bow under heavy snow
(issue #150) ride in the trees' instance colour (the face in the phase's fraction, the exposure in
the season code's bits) and one uniform (`uDryness`), so they add no attribute and no buffer. Three
phone runs each, alternating (production builds, headless Chrome 159 on an M4 Pro, 2026-12-16, load
average 9–21, against the seasons on `main` at cc6b55a4): heap after GC 148, 148 and 149 MB against
147, 148 and 148; first frame 5.70, 5.64 and 5.63 s against 5.85, 5.69 and 5.63; longest task 161,
155 and 160 ms against 177, 154 and 159; 4.916 MB over the wire against 4.915; 95th percentile
frame 16.8 ms on both. Three desktop runs each: heap 146 MB in each against 146, 147 and 146; first
frame 0.62–0.65 s against 0.63–0.64; 60 fps on both. A chunk's trees (`treeMeshes`, as above, each
tree's exposure worked out) take 0.19–0.20 ms on average and 0.34–0.36 ms at the 99th percentile
against 0.19 and 0.34–0.36. Every budget holds, the phone's heap with 1 MB to spare.

The site shapes (issue #150) work out each tree's leans and flattening as its chunk builds: the
4 × 4 corners round its square, and for a wood's tree the trees within 14 m, gathered once a chunk
into a grid of 14 m cells, a tree with a neighbour in each quadrant told closed at once. A chunk's
trees (`treeMeshes`, as above, in Node, 2026-12-16, two runs each in turn under a load average of 8)
take 0.27 ms on average, 0.45–0.46 ms at the 99th percentile and 0.53–0.78 ms at most, against
0.195, 0.35–0.36 and 0.48–0.56 ms before. A chunk's base now also holds the tiles of the trees
within 14 m round its square, whose tree grids (`treesOf`, which the sim's walls and the audio
build for the tiles round the player too) it builds when first read.

The crowns' bend in the wind (`VERTEX_SWAY`, a few more operations a vertex) and the site
shapes together, with the stem broken at the crown's base (30–66 more vertices a model: a
deciduous tree's 366–582, an evergreen's 96–312), in the browser: three phone runs each,
alternating (production builds, headless Chrome 159 on an M4 Pro, 2026-12-16, load average 9–13,
against the snow and drought on `main` at cc6b55a4): heap after GC 148, 149 and 149 MB against 148
in each; first frame 5.71, 5.65 and 5.68 s against 5.74, 5.61 and 5.62; longest task 160, 155 and
155 ms against 163, 155 and 161; 4.918 MB over the wire against 4.916; 95th percentile frame
16.7–16.8 ms against 16.8, 59 fps. Three desktop runs each: heap 146, 145 and 146 MB against 147,
146 and 146; first frame 0.62–0.63 s against 0.62–0.64; 60 fps with no frame over 16.8 ms on both.
Every budget holds, the phone's heap with 1 MB to spare.

The bus's lane class and the bus stops (map format 14, issue #174) cost little: the class's lanes
are a byte or two each, indices into the one table of offsets every class shares (`lane-table.ts`),
and the stops are points in the global file, snapped to their lanes in play on the first bus's step,
not in the file. Every phone budget holds with them; the figures measured on each build are in its
pull request.

The render's heap cuts ([Start-up](#start-up), issue #224) took the phone's heap after GC from
148–149 MB to 129–130 MB, and the desktop's from 146 MB to 127 MB. Three runs of each build in
turn (production builds served by `vite preview`, headless Chrome 159 with `--mute-audio` on an M4
Pro, 2026-12-19, load average 2–4, against `main` at 6c565f9f):

| Profile | Heap (main) | First frame (main) | Longest task (main) | p95 frame (main) | Downloaded (main) |
|---|---|---|---|---|---|
| Phone at Medium | 130, 129, 130 MB (148, 149, 149) | 5.58, 5.57, 5.66 s (5.60, 5.57, 5.56) | 143, 142, 154 ms (142, 139, 142) | 16.8 ms (16.8) | 4.929 MB (4.929) |
| Desktop at High | 127 MB in each (146 in each) | 0.61, 0.62, 0.61 s (0.63, 0.64, 0.66) | 59–66 ms (58–67) | 16.7–16.8 ms (16.7–16.8) | 4.929 MB (4.929) |

Every budget holds, the phone's heap with 20 MB to spare. The cuts change nothing else: the saves
of seeds 1, 7 and 42 hash as `main`'s every 600 steps over 3,600 steps; a `World` of `main` and
one with the cuts, in one Node process, build the same 764 chunks within 400 m of Monzone station,
Sarzana and Aulla (at two view headings), the same 8,904 meshes attribute for attribute and the
same 118,381 tree instances; and a context lost (`WEBGL_lose_context`) behind the open settings
and restored 0.5 s later draws the paused frame again on its own, the same to the byte once
redrawn at Monzone station and Aulla, while in play one restored as soon as Chrome allows finds
every chunk in reach built before its first frame (headless Chrome, nothing streaming the world
but the game). `main` keeps its chunks over the loss and deletes their old buffers on the
restored context as they stream out: 266 WebGL "object does not belong to this context" warnings
over the two spots, until Chrome stops reporting them, against 12. Over the 10 s after the card
the phone's slowest frame read 100–117 ms against 67–150 ms, at 59 fps on both, and the
desktop's 16.8 ms on both, at 60 fps.

A chunk's build (`World`'s: its pieces, water, terrain, static meshes and trees), over the 992
chunks the four tiles by Monzone own and their 283,326 trees, in Node, `main`'s `World` and the
cut's in one process, a warm-up pass then five passes each in turn, two runs (the second with the
cut first), load average 3:

| | Average | 99th percentile | Most |
|---|---|---|---|
| The cut | 0.891–0.964 ms | 2.52–2.99 ms | 4.06–5.33 ms |
| `main` at 6c565f9f | 0.825–0.896 ms | 2.29–2.86 ms | 3.74–5.29 ms |

The 0.05–0.10 ms more on average, pass for pass, is the static meshes' bounding spheres, 0.068 ms a chunk on average
(0.20–0.22 ms at the 99th percentile), which three worked out on the chunk's first draw before (its
frustum test computes a missing one): the cost moved into the build, inside the frame's 4 ms of
building, rather than coming on top. Working a chunk's trees out of their codes and merging them
(`chunkTrees`) takes 0.004 ms on average against 0.001 ms for `main`'s merge alone.

### Repeat visits

A returning player's start downloads almost nothing: a service worker keeps the hashed files (the
map, its tiles, the scripts and styles) in Cache Storage and answers them from there, whatever the
browser's HTTP cache has dropped (issue #181; the 8 MB start came over the wire again once Cloudflare's
`max-age=14400` lapsed, and every tile streamed during play on each visit).

- **Built with the page.** `vite.config.ts` adds the plugin in `src/tools/vite-sw.ts`, which after a
  production build bundles `src/cache/sw.ts` into `dist/sw.js`, beside `index.html`: a worker
  controls only the folder it sits in, so under the project path of GitHub Pages
  (`pnpm build --base=./`) it must not go in `assets/`. The build's hashed files (everything under
  `assets/`) are written into it, each beside the SHA-256 of the bytes the build wrote (base64, read
  back from `dist/`), so any deploy that changes a file changes `sw.js`, which is how the browser
  finds the new worker. The dev server has no worker, and `boot.ts` registers none there.
- **The rules** (`src/cache/assets.ts`, tested in Node with a fake storage). A plain GET, with no
  query and no `Range`, of a file this deploy lists is answered cache-first: from the cache when it
  holds the file and the file's bytes match their digest, else from the network, stored behind the
  answer when it is a 200 whose bytes match. Everything else (`index.html`, `sw.js`, other origins,
  a file the deploy does not list) goes to the network as it does without a worker. A full or
  refused storage (`QuotaExceededError`, a private window, a failed `caches.open`) falls back to
  the network for that request, so the game loads as it does without the worker; so does a browser
  that cannot register one (`keepAssets` in `src/cache/register.ts` logs a warning and goes on).
- **A new deploy.** The worker calls `skipWaiting` and `claim`, so the first visit after a deploy
  already runs on the new rules, and on activating it deletes the stored files of its scope that its
  own list lacks: the old map, the old scripts, tiles whose bytes changed. Files the two deploys
  share stay (a tile no build changed keeps its hash). The cache is one for every deploy (`CACHE`),
  and another path on the same origin is left alone (only URLs under the worker's scope go).
  `index.html` is never stored, so a visit finds the new deploy's file names.
- **The first visit.** The page is not controlled by a worker yet, so the worker sees none of what
  it downloaded. After the first frame (a cold start does not wait on any of this) `keepAssets`
  registers `sw.js` and, once it is active, posts the URLs the page loaded (Resource Timing); the
  worker stores each of those it lists that its cache lacks, fetching with `cache: "force-cache"`,
  which the HTTP cache answers when it holds the file (it has just downloaded it): in the common
  case no byte is downloaded twice. Where it does not (a browser that keeps nothing in its HTTP
  cache), the files come over the wire once more after the first frame.
- **A bad stored file: the bytes are checked.** A hashed name repeats only for the same bytes, but
  a stored copy can still be damaged: cut short (at a statement, so a script still parses), a
  captive portal's page, a garbled disk, a script that throws when it runs. Each of those once left
  a start stuck on "Loading" with no Retry, and a fix that notices a failure after it happened
  cannot tell them all. So the worker checks the bytes themselves, with `crypto.subtle.digest`
  against the digest the build baked in beside the name (`checked` in `src/cache/assets.ts`):
  - before it stores a file (a network answer, or a first-visit file `keep` fetches): a file whose
    digest differs is not stored;
  - before it serves a stored file: a copy whose digest differs is deleted, and the network
    answers (stored behind the answer if that matches). A network answer that does not match is
    passed on unstored, as the browser would without the worker, and the entry stays deleted.
  A stored copy must also have status 200, and what is stored and served is rebuilt from the
  checked bytes with status 200 and the type the file's name gives (`typeOf`: `.js`, `.css`, `.png`,
  `.bin`), never the status or headers stored with them: a CDN's one answer with the right bytes and
  a wrong `Content-Type` once unstyled every visit, and a stored 404 or 500 once kept a tile from
  ever arriving. A copy that cannot be read counts as a mismatch. No bad copy reaches the page,
  whatever damaged it, so a bad stored file costs nothing, not even a failed start; it is fetched
  again once. For a failure outside the cache (a bug, a broken deploy) the failed start
  deletes the worker's whole cache with `dropAssets` (`src/cache/drop.ts`: `caches.delete`, never
  throwing where the storage is missing, blocked or refuses) once the card shows the error, and so
  does the inline script in `index.html` when a script does not load, so the reload (Retry, or the
  player's own) reads the network and stores the files again. That drop is a last resort and has a
  cost: the files come over the wire once more. A network that answers with other bytes for a file
  (a proxy that rewrites it) gets the file passed on and never stored: the game loads as without the
  worker, and starts cold.
- **A lost connection keeps the files.** A start that failed because a map file's download got no
  answer, or its body broke off (`ConnectionError` in `src/stream.ts`), drops nothing: the retry
  needs every stored file. With one 0.49 MB start tile missing (evicted, or changed by a deploy) and
  the connection lost as the start asked for it, the retry downloaded 0.491 MB and was ready in 4.3
  and 4.7 s, where the drop made it 4.999 MB and 7.8 and 8.4 s (production builds, headless Chrome
  with software WebGL on a 4-core container, 1.5 MB/s and 100 ms, the server sending `no-store`,
  2026-12-25, two runs each, alternating). Within the `max-age` of the first download the browser's
  own HTTP cache still answers and the drop costs less. Every other failure drops as before: an HTTP
  error; bytes that arrive whole and are wrong (cut short, garbled, a captive portal's page), whose
  gunzip fails with a `TypeError` like a lost connection's, so `gunzipped` notes the body's own
  error; and a script that does not load, for a lost connection too, as a browser says the same of a
  script it refuses. No stored file can be behind a `ConnectionError`: the worker answers from the
  network whatever the storage holds or refuses to do, so the page's request fails only when the
  network's does (`src/cache/__tests__/assets.test.ts` tries each kind of bad copy;
  `src/__tests__/stream.test.ts` that bytes which arrive whole and are wrong never read as one).
  Should that ever prove wrong, the files are still not kept for good: only the first failure in a
  row keeps them. A failed start leaves a mark in `localStorage` (`gta-lunigiana/start-failed`),
  which a retry in another tab finds too; the first frame clears it (`started`), and a start that
  fails while it is there, or where the browser blocks its storage, drops the files whatever the
  error. In a long outage Retry does not count as a second failure: `index.html` is never stored, so
  the browser shows its own no-connection page and the game does not start.
- **What it does not do.** It stores only what the player loads: the whole of Lunigiana's tiles and
  the overview pictures (4.8 and 7.4 MB) come to about 150 MB if a player visits every part, and a
  browser's quota may stop the storing sooner (silently: the game then downloads as before). Safari
  deletes a site's script-writable storage, Cache Storage included, after 7 days without a visit, so
  there a returning player after a longer pause downloads again. No offline play, no install.

`pnpm perf <url> --warm` measures it: it clears the origin's storage, loads the page once, waits
until Cache Storage holds every hashed file that load fetched, loads it again (the browser's HTTP
cache stays off, so only the worker can answer) and reports the second load. Resource Timing
reports 0 bytes for a file the worker fetched on the page's behalf, so the bot attaches to the
worker and adds its own requests that ended before the first frame; it fails when the worker does
not control the second load. The warm budget is under 0.5 MB before the first frame (the document
and nothing else, on 2026-12-11: 0.003 MB, against 8.0 MB cold); the cold start's first frame
is not held on a warm one, and the frames and the heap are.

The byte check costs a warm start nothing it can be told from: the worker reads each stored file
once and digests it (SHA-256, `crypto.subtle`) before answering. On 2026-12-11 the 6.1 MB global
map took 1.8 ms to read and 2.4 ms to digest on a Mac, and the 16 start files (9.2 MB) 3.8 and 3.3
ms; with the page's CPU slowed 4× (the worker's thread cannot be slowed through CDP, so this reads
the same files from the page) 21.7 and 13.9 ms. Three alternating `pnpm perf --warm` runs of this
build and of the one before the check read the phone's first frame 3.42 s against 3.42 s (3.36–3.45
against 3.38–3.42, at a load average of 5), and 0.01 MB downloaded; two earlier sets of three, at a
load average of 4–8, differed by −0.01 to +0.13 s with the order of the pair, which is the
machine's noise. The worker serves the stored response itself (the digest reads a clone of it),
so DevTools still reports a hit as answered from Cache Storage.
`node src/tools/cache-deploy.ts <old-dist> <new-dist>` checks a deploy: it serves the first build,
visits it until the worker keeps its files, swaps the served folder for the second (a build whose
map has other bytes, so another hash) and visits again, and fails unless the new map was loaded,
the old deploy's files left the cache and the files the two share stayed.

**The Cloudflare rule, a step for the repository owner.** The hashed files never change, so the
browser may keep them for a year without asking. In the Cloudflare dashboard of the site: Rules,
Transform Rules, Modify Response Header, Create rule; when the expression is
`starts_with(http.request.uri.path, "/assets/")` (or `http.request.uri.path contains "/assets/"` when
the site lives under a project path), Set static the header `Cache-Control` to
`public, max-age=31536000, immutable`; deploy it. A response header rule changes what the browser
is told, not Cloudflare's own caching (which it does not influence), and that is what is wanted
here. Never match `index.html` or `sw.js`: the page must find the new deploy's names, and the browser
must find a new worker. Check it with `curl -sI https://<site>/assets/<any hashed file>`.

## Host loop

`src/main.ts` drives everything from one `FixedLoop`: 60 Hz steps, at most 5 steps per frame, and
frames clamped to 0.25 s. Before the loop starts it ticks `setup`, holds the game clock, ticks the
`audio` schedule once, and draws the first frame (after the `render` schedule's first run, a task of its own): a system
reads the events published since its own last run, so a reader that has never run would miss the
first steps' `Impact`, `Honk`, `Cry`, `Skid`, `Lightning`, `Explosion` and `Whistle` events. Each
animation frame it:

1. reads `PlayerView` once and runs the tile stream ([Tile streaming](#tile-streaming)) for the
   player's pose after the last step: `stream.update(pose, extra, world.wanted())`, `extra` being
   `MAP.spawns.player` while the player is dead (`Respawn` brings them back there) or a dev
   teleport's goal. It then sets `waiting` while a tile the next step reads is not in memory
   (`!stream.ready(pose, extra)`; the start's tiles count only in the last second before the
   respawn, `PlayerView.respawnIn` ≤ 60 steps). This comes before the pause check, so the tiles keep
   coming in while the game is paused. A tile the stream gives up on (`gone`) puts the title card
   back up with a reload (`stopped` in `src/hud/title.ts`);
2. writes the loop's `alpha` (fraction of a step since the last one) into `RenderClock`;
3. ticks the `render` and `audio` schedules (`runtime.tick(render, audio)`); the render's `DrawSky`
   hands the sky host the clock, the weather, the steps' lightning and the cars and trains with
   lamps on, and its `FollowPlayer` hands the see-through cut the player as drawn;
4. moves and turns the camera from the `PlayerView` it read (this and step 1's tile wait and
   teleport stay in `main.ts`, not in modules of their own:
   [ADR 0001](adr/0001-camera-and-teleport-stay-in-main.md));
5. draws the sky for the moved camera (`skyHost.draw`: light, shadows, fog, rain, bolts, night
   lights; see [The sky](#the-sky)), then writes the bodies that shade the lamps and the headlights
   (`actorShadows.update`, [Night lights and glow](#night-lights-and-glow));
6. streams the static world around the camera focus ([Rendering](#rendering));
7. lays the blob shadows under the actors in view while the Shadows switch is Off
   ([Lights](#lights));
8. renders the pixel view, then updates the HUD with `PlayerView` and `SkyView` and, in mobile
   mode, the touch controls.

The game is paused while the full map or the settings are open ([HUD](#hud)) and while it is
`waiting`: the loop skips the sim's update and steps 2–7, and the sound is suspended, so nothing
reads a tile that is not there. `ready` is checked once a frame; at most 5 steps run before the next
check, moving the player a few metres (5 m at 60 m/s), well inside the 100 m between `STEP_REACH`
and `FROZEN_BEYOND`. After 300 ms of waiting the HUD shows "Loading map…" (`#hud-loading`,
`role="status"`, in the prompt's panel 120 px from the bottom, above the prompt). The stream asks for
every tile within 1 km, 400 m past what a step reads: 10 s of driving at 40 m/s. Measured in headless
Chrome (M-series Mac, the network throttled to 1.5 MB/s and 40 ms): a 2.9 km dev teleport showed the
hint at 354 ms and landed at 714 ms; with the tiles in the HTTP cache it took 172 ms, with no hint.

With the map or the settings open, a frame that leaves nothing to do is the last the page asks for:
the loop rests (`idle` in `main.ts`, `restingSource` in `src/hud/hud.ts`). Nothing is left once every
tile the player and the view need is in memory (`stream.settled()`) and no dev teleport waits to be
sent; while a tile is missing, offline too, the frames go on. `frames.wake` sets the loop going
again, and does nothing while it runs:

- when the map or the settings open or close: a `MutationObserver` watches the attributes that say
  so (`hidden` on `#hud-map`, `open` on `#settings`), the ones `mapOpen` and `settings.open` read, so
  whatever closes them (a key, a tap, a button, a script) wakes the loop with no call of its own;
- when the view behind them changes (`redrawPaused`: a resize, a turned phone, another pixel ratio, a
  graphics change, a restored WebGL context), as it may need other tiles;
- at a dev teleport.

An overlay that is added to `paused` alone never lets the loop rest, which costs frames, not a stuck
game. The first frame after a wake reports 0 ms, as the loop's first does, so it steps nothing and
the next steps one frame's time, after a second at rest or an hour; the presses made meanwhile are
dropped, as a paused step drops them. A loop that stopped for good is not woken.

The full map's marker blinks by a timer (`BLINK` in `src/hud/worldmap.ts`) for the same reason: with
a CSS animation the page drew every frame of the screen by itself, though the loop rested.

Measured in production builds in headless Chrome (a 4-core container with no GPU; five 1 s samples of
each build, in turns; median and range):

| Per second paused | Main thread before | Main thread after | Frames asked for |
|---|---|---|---|
| Settings, 1280×720 | 33 ms (32–36) | 0.8 ms (0.8–2.1) | 59 → 0 |
| Full map, 1280×720 | 99 ms (99–102) | 4.5 ms (4.2–11) | 59 → 0 |
| Settings, phone profile, CPU slowed 4x | 123 ms (111–127) | 3.3 ms (2.0–7.6) | 59 → 0 |
| Full map, phone profile, CPU slowed 4x | 906 ms (840–931) | 40 ms (38–47) | 50 → 0 |

The closed map keeps its two canvases (24 MB at 844×390 with a pixel ratio of 3). Emptying them on
closing made the map take 335 ms (272–390) to open again against 259 (198–273) with the CPU slowed
4x, so they stay.

A frame that fails stops the game for good. Ritmo lets a throw through: `runtime.tick` rethrows a
system's throw after its rollback, `FixedLoop` catches neither `update` nor `render`, and a throw
from the tick source's callback skips its next `requestAnimationFrame`, which would leave the last
frame on screen with nothing said. So `startGuardedLoop` (`src/hud/hud.ts`) catches a throw from
any frame (a sim step, the `render` or `audio` schedule, the tile stream, the camera, the HUD) and
stops the animation frames; it treats the loop's own failures (`onFailure`: a failed update
`Result`, a bad tick) the same, and halts once whichever comes first. The halt suspends the sound
(`speaker.pause(true)`), hides "Loading map…" and puts the title card back with "Stopped", "The
game stopped: " and the error's message, and a reload (`crashed` in `src/hud/title.ts`, which logs
the error once). A tile that is `gone` already put the card up with its own reason; a halt after
it keeps that reason and only logs. Once stopped, no key, click or tap hides the card (`titleReady`
ignores them while "Press any key" is hidden) and a resize redraws nothing. The first frame, drawn
before the loop starts, fails onto the start-up card instead ([Start-up](#start-up), step 6).

The seed comes from `?seed=N`, or a random 32-bit number.

A new game starts today, on the browser's local date, at 08:00 in Rome:
`start = utcFromRome(daysFromCivil(year, month, day) · DAY + 8 h)`, from the sim's calendar
(`src/sim/sky/calendar.ts`), which keeps Rome's summer time. The clock stands still behind the title
card, so the player starts at 08:00 however long the card stays up: right after `setup`,
`holdClock` (`src/hud/title.ts`) sends `SetClock { rate: 0 }`, and `titleReady` calls the release
it returns when the card hides, which sends `{ rate: 1 }`. Only the clock waits: traffic, people and
animals move on behind the card. `title.test.ts` wires it as `main.ts` does: after 300 steps on the
card the clock reads `DEFAULT_START` and the HUD 08:00, and 60 steps after the card goes it reads
`DEFAULT_START + 60` at rate 1.

## Tile streaming

The browser keeps in memory only the map tiles round the player and the view (`src/stream.ts`),
so every tile a step reads is there before the step runs; the sim never sees which are.

- **The contract** (`src/sim/map/tiles.ts`): before each step every listed tile over [player ±
  `STEP_REACH`]² (600 m) is in memory, and while the player is dead those over [`MAP.spawns.player`
  ± 600 m]² too, where `Respawn` reads the ground. Everything a step reads lies in that square:
  vehicles within `FROZEN_BEYOND` (500 m; farther ones stand frozen, see [Schedules and system
  order](#schedules-and-system-order)) and the walls round them (a wall query reads the tiles up to
  `walls.reach`, 33 m, past its box), traffic within 320 m, people within 140 m and animals within
  180 m of the player, and the spawn checks, at most 265 m out (the parked cars' fill, out to 300 m,
  settles each car on the ground at its spot, `restOn`; a herd's middle, drawn 90–140 m out, asks
  for the farms within 250 m of it, which `farmsNear` reads from the tiles its 64 m cells reach,
  454 m from the player at most). Before sending `SetPlayer` the host
  brings in the target's square too. After the step that applies a jump the old place's tiles may
  go: `LeaveBehind` has taken its people beyond 250 m (`PEOPLE_BEYOND`) and its animals beyond 500 m,
  and its vehicles are frozen (a walker's next-edge choice reads up to about 300 m past its node,
  within `STEP_REACH` from 250 m but not from 500 m; the people it leaves within 250 m are taken by
  `Populate` at its next half second, having read only tiles in memory). They go at the
  next frame's update, not the jump's: that frame's render and audio still read the ground and the
  walls where its earlier steps left events (a skid's mark, a crash's material).
- **The vectors in the tiles** (`src/sim/map/vectors.ts`): every road line, river, barrier, building
  and area lies whole, with its index in the whole map's list, in every listed tile it comes within
  `HALO` (32 m, `src/sim/map/kinds.ts`) of. That is more than any carriageway, walkers' verge or
  river bed reaches off its line (13 m at most, a river's bed; the build throws past the halo), so
  every feature that can touch a point is in the point's tile, and a lookup at a point reads that
  tile alone (`placeAt` in `src/sim/map/tiles.ts`): the ground, the surface, the water, a road's
  line, a building by its index. A box over buildings (`buildingsIn`) reads every tile its 64 m
  cells reach and answers in the whole map's order, each building once. What a lookup builds from a
  tile (a building broad phase, road and river buckets) it builds from that tile alone, on first
  use, and drops with it (a river polygon's reaches, the same from each tile that holds it, are
  worked out once for those in memory: `riversHere` in `src/sim/water/rivers.ts`), so residency
  stays unobservable: `vectors.map-test.ts` checks that each tile holds exactly the features within
  the halo of it and that `buildingsIn` answers as one broad phase over the whole map did, and
  `ground-slice-N.map-test.ts` that the ground, the surface and the water answer as the whole map's
  lookups did. A large area lies whole in every tile it comes near, so the build cuts the UCS's
  woods on 500 m squares. Readers far from the player, where no tile need be in memory, read the
  copies the global file keeps instead (`MAP.derived`, [Where state lives](#where-state-lives)).
- **What it asks for**: each animation frame `update(player, extra, wanted)` asks, most urgent
  first, for the tiles a step reads round the player and round `extra`, then every listed tile
  within `NEAR` (1000 m) of the player, the renderer's `wanted()` tiles and those within 1000 m of
  `extra`. At most 3 downloads run at once, and one more for a tile a step reads while none of them
  is one, so the player never waits for a slow download of a tile merely near. One that brings fewer
  than 16 kB (`PROGRESS`) in 15 s (`DEADLINE`) is cancelled and counts as failed, and one nothing
  needs any more is cancelled with no failure, so the urgent tiles get the slots. A failed one is
  tried again after 0.5 s, the wait doubling with each failure up to 16 s (`console.warn` names the
  tile), and a failure nothing needs any more is forgotten once its wait is over. A tile that can
  never come is `gone` and tried no more (`console.error` names it): the server has no such file
  (HTTP 404 or 410, as when a new build has replaced the site since the page loaded, every tile's
  hashed name changing with the build hash), or `provideTile` refuses it (a tile from another
  build). `main.ts` then puts the title card back up with "The map changed since this page loaded …
  reload to play on." and a reload button. At most one downloaded tile a frame goes into memory, the
  most urgent first (the next bullets); a download nothing needs any more when it lands is let go
  unread, and so is one half put together.
- **Decoding off the main thread**: decoding a tile takes 22 ms in one block (median of 142 of
  Lunigiana's tiles in Node, 29 ms at most), and 130 to 140 ms in the whole game in Chrome with the
  CPU slowed 4×, so a tile that streams in is decoded by the tile worker (`src/tile-worker.ts`,
  which the first such tile starts, never the start of the game) with the same `decodeTile`. It
  posts the tile back in parts (`split` in `src/tile-parts.ts`): the dense layers and all the
  vectors' coordinates as transferred arrays, the rest of the features as JSON text in chunks. The
  page puts the features together again (`assembled`) for 2 ms a frame (`SLICE`), or an eighth of
  the time since the last frame where they come slower, 8 ms at most, and `provideDecoded` takes the
  tile into memory. A plain structured clone would not do: the clone of a dense town's features cost
  the page nearly as much as decoding them (17.7 ms for Sarzana's tile). What comes out is
  `decodeTile`'s tile to the bit, and its objects and arrays have the same hidden classes to the
  engine: put together from mapped arrays and the clone's own objects instead, it made each step
  after a crossing about 4% slower. All of a tile's work on the page is 2.5 ms (8.3 ms at most) in
  steps of 0.3 ms. In a drive at 120 m/s in Chrome (4 cores, no GPU; medians of 5 runs or more on
  each of two lines, Sarzana and Pontremoli) the longest piece of it went from 130 and 139 ms to 8
  and 10 ms at 4×. In exchange a tile is in memory later after it lands, as its slices wait for
  frames: 0.7 s instead of 0.3 s at 4×, where a frame took about 90 ms, and 0.4 s instead of 0.1 s
  unslowed (with 2 ms a frame alone). No step waits for it (the next bullet). The longest frame of
  the drive is shorter only once the rivers' index is no block of 230 to 260 ms (#283): with that,
  at 4×, it went from 305 to 197 ms on the line through Sarzana and from 256 to 175 ms on the one
  through Pontremoli (medians of 8 runs), and the frames over 200 ms from 4 and 5 a drive to none.
  The worker holds 23 to 66 MB while it decodes and 4 MB once idle; the page's own heap stays as it
  was.
- **A tile the game stands still for** (one the next step reads round the player, or that the last
  `ready` found missing) goes to `provideTile` whole, on the page, the frame after it lands, as every
  tile did before the worker: no frame is there to spoil, and it never comes later than it did. That
  holds for one the worker is still busy with, since the page keeps the file until the tile is in.
- **When the worker fails** (no workers, none of modules, a script that does not load because the
  connection is down or a new deploy replaced it, a crash, no answer in 5 s) it is ended for the
  visit, and `provideTile` decodes every tile on the page from the files it still has; no tile is
  downloaded again for it. A file the worker could not decode goes to `provideTile` too, whose error
  alone decides whether the tile is `gone`.
- **After a dropped connection**: with no answer (the connection was down, or the server refused it)
  the browser's `online` event ends the waits: each tile that failed so may start 0.5 s after its
  last failure, with its waits counted from the first again, so a link that flaps starts a tile
  twice a second at most. The event is not to be relied on (behind a VPN or a captive portal the
  connection comes and goes without it), so a tile the next step reads, for which the game stands
  still, waits 2 s at most (`RETRY_URGENT`) after such a failure, event or not. A server that
  answers with an error (a 5xx) keeps the whole backoff through both, as `navigator.onLine` stays
  true through its outage and every player it stopped would come back at once. The stream listens
  for `online` only while a failed tile the player still needs waits, and no more once a tile is
  `gone`. Measured on the real `src/stream.ts` in simulated time over the built map's tiles (40 m/s
  from Sarzana towards Aulla, 1.5 MB/s, 100 ms), the connection refused for 60 s at 24 places (the
  renderer's own tiles left out): from its return until the player moves again took 8.3 s in the
  median and 16.1 s at most with the backoff alone; it takes 0.7 s and 1.4 s with the event, 1.3 s
  and 2.4 s without. The whole stop goes only from 35.7 to 27.9 s on average, since most of it is
  the drop itself. In the whole game in Chrome, a player sent to tiles not in memory got there 14.1
  s after a 35 s drop with the backoff alone and 1.4 s now (one run each); after a 30 s drop, whose
  end fell just before a retry, 2.9 s and 1.7 s. A 10 min outage of a server that answers 503 brings
  82 requests from a stopped player, as before; of one that refuses the connection 327, where the
  backoff alone made 82.
- **On a slow connection**: a download goes on for as long as it moves, since cancelling one throws
  away what has come. Cancelled after 15 s whatever had come, as it once was, a tile over 250 kB
  (321 of the 419) could not land while three downloads shared 50 kB/s, unless the browser kept the
  part it had and went on from there. In the whole game in Chrome, a jump into Sarzana at 50 kB/s
  with the browser's cache off had not landed after 75 s and 16 downloads, where it now takes 33 s
  and 4; with the cache on it took 38 s and 9 downloads, now 33 s and 4 (one run each). In the
  simulated drive, which keeps no part, the player stopped for good after 0.8 km, and now covers
  30.8 km of its 36, with 16 stops of 7 to 12 s. A respawn's 375 kB tile asked for 3 s into three
  slow background downloads comes after 27 s at 50 kB/s in simulated time (37 s with no fourth slot,
  never with the old cut). The bound is on the bytes, not on silence alone, as a server that sends a
  byte every 14 s would hold a slot for good: 16 kB in 15 s is 1.1 kB/s, which three downloads
  sharing 5 kB/s pass and at which the largest tile (0.7 MB) takes 11 min, the longest a slot can be
  held.
- **What it keeps and drops**: a tile goes only once it lies outside [player ± `KEEP`]² (1500 m),
  the view does not want it and it is not within 1000 m of `extra`, at two updates running (the
  frame's render and audio read the events of steps run round where the last update found the
  player), so walking back and forth over a seam never fetches a tile twice. The world hears of each
  change: `tileProvided` once a tile is in memory, `tileDropped` before `dropTile`
  ([Rendering](#rendering)). A tile in memory is its decoded arrays (walls and trees decode to
  8-byte numbers) and its vectors, plus what lookups build from it once they reach it and the
  world's pieces and tree buckets. `pnpm playtest drive` reports, for a drive across tile seams, the
  tiles in memory, the slowest frame within 1 s of each seam and the heap at its end; a PR that adds
  a part or changes the tiles quotes that drive. A seam costs no frame over 30 ms (the [render
  standard](standards/render.md)'s limit), and the heap stays under the 150 MB budget.
  Off the seams, drives before the hour's bells were picked without walking the way to every tower
  show a frame of 33–83 ms every 60 s of play, one game hour ([audio.md](audio.md#voice-caps)).
- **Unlisted tiles**: the listed tiles need not fill the box round them (a region of parts in an L
  leaves its notch unlisted, [map.md](map.md#map-files)). A terrain or land-cover lookup in an
  unlisted tile reads the nearest node or cell of the listed tiles round it, and a wall, tree or
  vector lookup over it reads them all (the build keeps there what lies in the notch: an outline
  wall on its side, a house wall over it, every vector near it; a point lookup there reads their
  vectors merged), so `tilesOver` names those for a box over it, and `isResidentAt` there answers
  whether they are all in memory. The coarse grid holds the same ground and cover there, so a host
  that falls back to it while they are not finds what the tiles give. Cesena lists every tile of its
  box. Lunigiana's parts list their tiles by rectangles, which leave notches of unlisted tiles in
  its box ([map.md](map.md#map-files)). A later part fills a notch when its rectangles cover it.
- **`ready(player, extra)`**: whether every listed tile a step reads round the player, and round
  `extra` when given, is in memory; `main.ts` pauses the game while it is not ([Host
  loop](#host-loop)).
- **`settled()`**: whether the next update for the same player, `extra` and view would do nothing:
  every tile the last one asked for is in memory or `gone`, none that arrived waits to be handed
  over, and it has none to let go. The paused loop may then rest ([Host loop](#host-loop)), so any
  other wait added between a download and `onProvided` must count here too.
- **The extras**: while the player is dead `extra` is the respawn point: its tiles download from
  the moment of death, and the game waits for them only in the last second before `Respawn`
  (`PlayerView.respawnIn`, the steps left, ≤ 60), so dying far from the start never freezes the
  death itself. A dev teleport, `gta.teleport(x, y, angle)` or a click on the full map, is the
  `extra` until the player stands within 2 m of its goal: the game waits until the goal's tiles
  are in, then moves the goal to the nearest spot within 60 m that the player, or the car they
  drive, fits clear of every wall and out of every building (`clearSpot` in `src/sim/body.ts`), so
  a teleport never leaves them inside a house; once that spot's tiles are in too (nearly always
  the same tiles) `main.ts` sends `SetPlayer`. With no such spot it is dropped, with a console
  warning.
- **Its host**: the tile store comes in through `TileStreamHost` (`tilesOver`, `residentTiles`,
  `provideTile`, `dropTile`, `STEP_REACH`, the decoder), so `src/stream.ts`
  imports no sim module: `boot.ts`
  shares its download and gunzip (`fetchFile`, `gunzipped`) before the map is loaded, and
  `src/__tests__/stream.test.ts` runs it on fakes. Each map's `tileUrl(key)` in `src/maps.ts` is a
  template, ``new URL(`./sim/map/<name>/${key}.bin`, import.meta.url)``, which Vite turns into a
  lookup over the directory's files: every tile is a hashed asset (the smallest 42 kB, past Vite's
  4 kB inline limit), and it resolves with `pnpm build --base=./`, as GitHub Pages serves the game.

## Rendering

The render schedule (`src/render/index.ts`) uses `@typeonce/ritmo-render`. Its fourteen systems
run in this order: `SyncPeople`, `SyncAnimals`, `SyncVehicles`, `SyncTrains`, `MarkDriven`,
`PlacePeople`, `PlaceAnimals`, `PlaceVehicles`, `PlaceTrains`, `SpreadPools`, `DrawCrossings`,
`DrawEffects`, `DrawSky`, `FollowPlayer`. The train, crossing and effects systems live in their own
modules (`src/render/train.ts`, `src/render/crossings.ts`, `src/render/effects.ts`), the people,
animal and vehicle registries in `src/render/registries.ts`, and `RenderClock` in
`src/render/clock.ts`, so those modules read them without importing the schedule
(`src/render/index.ts` re-exports what `main.ts` wires).

- `SyncPeople`, `SyncAnimals`, `SyncVehicles` and `SyncTrains` (`RenderSync.system`) keep one
  three.js node per entity with a `Person`, an `Animal`, a `Vehicle` or a `Train`, in the `People`,
  `Animals`, `Vehicles` and `Trains` node registries (the services `Lunigiana/PeopleNodes`,
  `Lunigiana/AnimalNodes`, `Lunigiana/VehicleNodes` and `Lunigiana/TrainNodes`, which
  `makeRegistries` makes in `main.ts`). A detached node frees what it owns: the frames it made, its
  blood pool and its x-ray proxies; a vehicle node frees only its proxy, since its body is shared per
  model and paint, and a train node only its cars' proxies, since its bodies and lamps are shared
  per model and car. A person in a car is hidden. `SyncPeople` hands
  each node the person's mood, speed (from `Motion`, so a follower catching up is drawn running)
  and the sim time, and lays it down while `Down` or `Dead`; `SyncAnimals` hands on the speed and
  lays the animal down. A vehicle that has blown up (`Damage.exploded`) shows a charred shell
  (`vehicleBody` in `src/render/actors.ts`): its body's geometry with every vertex colour turned to
  its luminance and blended 90% toward `PALETTE.outline`, cached per model and paint like the
  intact one and never disposed.
- For a `CombatMove`, `PersonNode` blends keyed box-figure poses at the interpolated simulation
  step. A melee fall eases into the lying pose without a blood pool. A pedestrian who dies
  stays down; the player respawns. The node owns and disposes its blend geometry.
- `MarkDriven` shows the x-ray silhouette (drawn only where the world hides the actor) on the
  player's car or train and no other (the driven one found by `Game.Entity.id(driving.vehicle)`,
  since `Driving` holds a `CarInput` handle for both). `SyncPeople` shows it on the player's
  figure. Its yellow is divided by the post pass's exposure, as the lamps are, so it stays the same
  yellow at night as at noon (at a night's exposure of 4 it would clip to lemon).
- `PlacePeople` and `PlaceAnimals` blend `PrevPose` → `Pose` at the render alpha, stand each figure
  on the ground under its drawn place on the level of its sim `Footing` (`footY` in
  `src/render/ground.ts`: the sim's `settleFooting` there, decks and tunnels out to their walkers'
  verges), which every person and animal has from its spawn, add the metres it covered, and show the
  frame for what it does (below). The renderer keeps no height of its own: once it stood each figure
  on the level nearest the height it last drew it at, or the highest level where it had none, so
  after a jump to the road under the SR445 viaduct west of Gragnola the player was drawn on the deck
  at 148.49 m while the sim stood them on the road at 142.41 m, where they are drawn now, and so was
  anyone appearing under a deck.
- `PlaceVehicles` puts each vehicle's node at its centre of mass from the sim, with no ground
  lookup of its own: x and y blended `PrevPose` → `Pose`, and the `Chassis` height, pitch and
  roll stepped back from the current step along their rates (`vz`, `pitchRate`, `rollRate`) by
  (1 − alpha) of a step: close to the previous step's values (within a few cm and about 1° as a
  car lands from a jump, since the physics moves them in four substeps), with no previous copy
  saved. A heading more than a quarter turn on from `PrevPose` is a tumble's angles folding
  (heading + π, pitch π − pitch, roll + π: the same body), so the blend unfolds them first.
  Rotation order YZX turns the node as the sim turns the body: heading, pitch about its right
  axis, roll about its forward axis (a positive roll tips the roof to the right). Each mesh
  stands on y = 0 at rest, centred on the centre of mass, with its wheels where `VEHICLES` puts
  them (the truck's one sim rear axle drawn as a tandem 1.3 m apart); body and x-ray proxy hang
  `cg` below the node (`VehicleNode` in `src/render/actors.ts`).
- `PlaceTrains` puts each train's cars on the rails: the train's s blended `TrainMotion.prev` → `s`
  at the render alpha, then every car from the sim's `carsOf` at that s (`src/sim/rail/consist.ts`,
  shared with the sim and the audio): its middle on the rail head (`pointAt`'s z, the profile plus
  `RAIL_LIFT`, at grade and on decks), heading, then pitch. Each pivot stands its spacing on from
  the one before along the chord, not the arc, so neighbouring cars meet at their Jacobs joint on
  any bend: placed by arc length they stood 2.6 cm apart on the kink of the crossover at Vezzano
  Ligure's west throat that the Parma–La Spezia trains take (122 m in radius over 5 m). Blending
  each car's pose instead would cut the chord inside a curve, up to 0.33 m off the rails (the
  chord's sagitta) for a 20 m step on the Lucca–Aulla line's sharpest curve (151 m in radius, at
  grade by Pian del Molino). Below, [Trains](#trains-and-crossings).
- `SpreadPools` spreads each dead body's blood pool under its node as placed this frame (below).
- `DrawEffects` reads the `Skid` and `Explosion` events since the last frame, every vehicle's
  `Damage`, and the `Vehicle`, `Pose`, `Motion` and `Chassis` of every vehicle with the `Weather`
  and `GameClock` for the trails and the ambient life round the player (below), and feeds the
  effects host (`makeEffects` in `src/render/effects.ts`, made in `main.ts`
  beside the registries, passed as the `Effects` service, and `gta.effects` in dev builds). The
  marks, the smoke, the flames, the falling leaves and the fireflies age by sim time (`Time.step`
  plus the render alpha), so they stand still while the game is paused. They are host state for the
  page's life: nothing loads a save in the browser.
  - Tyre marks (`src/render/marks.ts`): one dynamic mesh for the whole map, a ring buffer of 4,096
    quads, the oldest overwritten first. Each (car, wheel) draws a strip joining its consecutive
    steps; a step without a skid breaks it. Width by model's tread (Panda, 500 and Grande Punto
    0.18 m, Ape 0.1 m, Tipo SW 0.21 m, Duster and Giulia 0.22 m, the truck's twin tyres 0.35 m),
    rubber on asphalt and stone, an earth rut on the rest, the damp sand under a beach's
    (`sandWet`, the beaches' measured wet sand), turning to a
    dark slush rut with the snow under the wheel (`Skid.snow`), opacity by `amount`, fading out
    over 60 s. A quad lies 4 cm over the ground the event
    names or the highest road ribbon drawn within 3 m over it (`drawnZ`; on a hairpin or at a
    junction the wheels' blended ground can sit under it, while a tunnel's hill stands higher),
    which clears the centre dash (2 cm over its road), and the material is pulled towards the
    camera in depth like the decals. Only the slots written since the last
    frame are uploaded (`addUpdateRange`), plus the whole colour buffer on a fade pass every
    0.25 s of sim time (≈ 0.5 ms for a full buffer). It draws right after the blob shadows
    (render order 1), which share its material.
  - Smoke and dust (`src/render/smoke.ts`): one `InstancedMesh` of up to 256 low-poly puffs
    (an icosahedron tinted per puff, 60 % opaque), spawned at `rate` × `amount` × `slip` puffs a
    second: white-grey burnt rubber on asphalt and stone, tan dust on gravel and dirt, dark brown
    on leaves, a pale spray on sand (`sand`, the thickest: 3 puffs a second per m/s of slip, dirt
    2.5), hardly any on grass, turning to white spray with the snow (`Skid.snow`), and none from
    a wheel under water (a river's, a lake's or the sea's: `waterAt` at its contact point, in
    `DrawEffects`), which still leaves its mark, since a Panda bogged in the surf off Marinella,
    spinning its wheels on the sand under the sea, threw up a dry sand plume out of the water. A
    puff swells, rises, drifts and thins away over 1–2 s; when all 256 are in the air, the puffs owed
    meanwhile are dropped. Being transparent it draws after every opaque mesh, the x-ray
    silhouettes included, and after the marks (render order 1), and it writes no depth.
  - Trails (`src/render/trails.ts`, Weather detail; [weather.md](weather.md#what-it-looks-like)):
    each frame `DrawEffects` hands it every vehicle within the view's reach of the player that
    moves and stands on its wheels, with the ground under each wheel (`underfoot` over `airAt`,
    the grip's `groundAt`, `surfaceAt` and `waterAt`, and `groundZ`). A vehicle whose wheels'
    level (`wheelsAt`) stands over the ground under its middle by more than its springs' sag,
    where a wheel there would carry no load, is in the air: it leaves nothing, and its tracks end
    there. From Low, a wheel on ground with at least
    0.1 of snow lays a point every 0.3 m or more into a second ring of 4,096 quads in the tyre
    marks' program, a strip per wheel a tyre wide in the slush rut's colour at 0.45 × the snow's
    cover, fading over the marks' 60 s; a point over 2 m from its strip's end (a teleport, a long
    frame), bare ground or a landing starts a new strip, and a strip's end is kept as long as it takes to fade, so a
    car stopped in the snow carries its tracks on. At High, a rear wheel (behind the centre of mass)
    of a vehicle over 4 m/s throws puffs into a second pool of 256 in the smoke's program: 2.5 a
    second per m/s over 4 × the road's wet as pale spray (0.5–1 s), or off dry gravel, dirt or
    sand 1.5, 2 and 2.5 × how dry and bare it is as dust in the ground's colour (1.5–3 s); none
    from a wheel under water, and no frame throws for more than 0.25 s. Off feeds and shows
    neither; the rings keep what they hold, shown again when the level returns.
  - Marks and smoke are lit like the people and cars (the `actor` weather variant: cloud shadows,
    no snow, no wet darkening), so they are not left sunlit under an overcast sky.
  - Damaged engines (`src/render/wrecks.ts`), by the stage of damage
    ([gameplay.md](gameplay.md#damage)): white smoke from the medium stage (10 puffs a second,
    0.5–0.9 m in radius at their peak, a little bigger than a tyre's 0.4–0.8), black from the severe
    (12), and once destroyed black smoke billowing from 0.5 m over the engine (12) above flames (40
    a second). Each leaves its model's engine (`ENGINE` in `src/render/actors.ts`, just outside the
    body: over each car's bonnet, in front of the truck's grille, behind the Ape's cab), so a car
    on its side or roof smokes from over its body. Only 8 damaged engines within
    150 m of the player smoke (`PLUME_REACH`: the view reaches 90): burning wrecks first, as they
    are about to blow, then the smoking ones, white or black alike so a near one is not dropped for
    a far one, each the nearest first, and the charred shells last. The pools are sized for 8 plumes
    and fires with every puff and flame living its longest, so they always hold them in full. Each
    node keeps what it owes, so emission does not depend on the frame rate; each puff is born when
    it was due, where the engine was then, so a moving car trails its smoke, while the flames burn
    on the engine as it is placed each frame, so they stay with it as it moves, stops dead or
    tumbles. The smoke is a pool of `Smoke` puffs of its own (336), so wrecks and tyre smoke never
    starve each other. The flames are 224 small octahedra in one `InstancedMesh` with an unlit
    material, so they glow in shadow: they lick up within 0.5 m of the engine, rise 1.2–2 m/s,
    shrink and turn from yellow through orange to red over 0.35–0.7 s, their colours over 1 so they
    burn hot through the pipeline, and they draw after the smoke and write no depth, so the outline
    pass leaves their edges alone. An empty pool uploads nothing. A charred shell gives off only a
    thin dark grey smoke (`PLUMES.burnt`: 4 puffs a second, 0.3–0.5 m, rising 0.6–1 m/s for 2–3 s)
    and no flames.
  - Blasts (`src/render/blasts.ts`), from the `Explosion` events within 150 m of the player, each
    started at the drawn moment's sim time: a flash (an unlit icosahedron swelling from 1.2 to 4 m
    in radius, 2.4 to 8 m across, in 0.12 s, white-hot to yellow, gone by 0.3 s), a fireball of 40
    unlit octahedra flung out and up at 4–12 m/s (air drag 3/s, rising 4 m/s², 0.7–1.7 m in radius,
    0.6–1.2 s, white through yellow and orange to red), 30 embers (0.12–0.24 m in radius, 6–14 m/s
    under gravity, about 1 s), 24 pieces of debris (boxes 0.25–0.6 m long, lit like the cars by
    the `actor` variant, a third in the body's paint, the rest charred, thrown at 4–11 m/s and
    spinning, gone when they fall back to the ground or after 2.5 s) and 24 black puffs of its own `Smoke` pool (1.2–2.2 m in radius, rising
    1.5–2.5 m/s for 3–5 s). A falling piece's ground is where it comes down, found as it is thrown:
    where it would land on level ground at the wreck's foot, then twice more where it would land on
    the ground found the pass before, on the level nearest the wreck's (a bridge's deck, then the
    valley past its edge). Each pass only lowers it, so it is never over the wreck's foot and a bank
    across a valley does not lift it back up. On a hillside falling away at 50 % every shard lands
    within 0.35 m of the ground (with the wreck's ground alone some vanished 6 m up in the air); off
    5 bridges 6.5–24 m over their valleys, 10 blasts each, 2 of the 975 shards that came down
    vanished over 0.5 m up (514 of 1,205 with the wreck's ground alone). Each layer is one
    `InstancedMesh` sized for 4 blasts at once, dropping the pieces of any more; the fire draws over
    the smoke and writes no depth. No light: a light's count is part of every lit program's key, so
    adding one would recompile them all. All the meshes are in the scene from the first frame, so
    their programs compile behind the title card. The flash writes no depth, so the outline pass
    draws the car's edges as faint lines through it for about 0.2 s.
  - Ambient life (`src/render/ambient-life/`, its graphics switch, on from Medium;
    [the graphics spec](specs/graphics-quality.md)): two pools round the player, in the scene
    from the first frame and fed by `DrawEffects` while the switch is on (`AmbientLife`, with the
    weather, the wind and the air at the player's ground, the air as `DrawEffects` has it). Turned
    off, both pools empty and hide and nothing is worked out for them; turned on, the fireflies
    show at once for the last frame's player and time, so the frame behind the paused settings
    (`redrawPaused`) shows them, while the leaves start falling with play. The trees within 40 m
    and the firefly cells within 50 m are gathered again once the player has moved 4 m, the Rome
    day has changed or the fireflies' night has begun or ended: nothing they hold changes within a
    day.
    - Falling leaves (`leaves.ts`): each tree of a kind that drops its leaves (`SEASONAL`) within
      40 m (`treesIn`; its season as its chunk draws it, `treeSeason`, kept by id while it is near)
      gives off 0.015 leaves a second on its colouring day (`since(season.colour)`, 23 days before
      its fall), rising straight to 0.1 on its fall day, and a marcescent oak in its dead leaves
      (`Crown` "dead") a tenth of their mean from its fall to its leaf-out (`leafRate`); a gust
      rolling downwind adds a quarter of that per m/s of wind at its peak, of the crowns' first
      gust's length and pace (40 m, 1.7 rad/s) but not in step with it, and a frame stands for at
      most 0.25 s of them. A leaf is a quad 0.4 × 0.25 m, twice a
      chestnut leaf so it reads as 2–3 texels at 5–8 texels a metre, drawn on both faces in its
      tree's autumn colour (the crowns', `oakDead` for the dead leaves) × 0.85–1.15. It is born in
      the crown, 0.55–0.95 of the tree's height up (none where that spot is under the ground of a
      steep slope), falls at 0.8–1.4 m/s drifting at 0.6 of the wind, swinging 0.15–0.4 m to and
      fro at 2–4 rad/s and tumbling, until it meets the drawn ground, lies there 3 s and shrinks
      away over 0.5 s. Where it meets the ground is found as it is born: its fall is marched in
      steps of at most 0.5 s and 2 m of travel and the step that meets the ground halved six
      times, so a slope up or down the wind moves it, and a leaf still in the air 90 m from the
      player it was born for (past the farthest ground the view shows, `VIEW_REACH`) or after 60 s
      (one drifting down a slope as steep as its fall) shrinks away in the air over its last
      0.5 s. So every ground it reads stands within 90 m of the player, well inside the tiles a
      step needs in memory (`STEP_REACH`, 600 m), and the pool holds no leaf long out of view.
      128 at most: when all are out, a tree's next leaf waits. Their material is the smoke's at
      opacity 1, so its program (`weather-actor`, the blend being the GPU's state, not
      the program's), transparent at render order 2 and writing no depth, so the outline pass draws
      no line round a leaf in the air (the lines of what lies behind it still cross it, as they
      cross the smoke). It covers the colour behind it, and the target's alpha keeps the higher of
      the leaf's 1 and its own (`MaxEquation`): over the ground cover (16) or an actor (2) a leaf
      keeps their mark, so the outlines and the rain splashes leave it as they leave them, and
      over the water (under 1) it hides the mirror; over wet paving (just over 1) it keeps the
      paving's share.
    - Fireflies (`fireflies.ts`): a lattice of 8 m cells keyed to the map's anchor, each with a
      spot hashed in it, within 50 m of the player (`fireflyCells`). A cell holds one when its hash
      falls under 0.4, its spot's cover is meadow, grassland, scrub, olive grove, park or sparse
      ground, or a wood's within 8 m of one, its ground is inside the fireflies' season at its
      height (25 May to 10 July at sea level, 3.5 days later per 100 m up) and no street lamp stands
      within 25 m (`lampsIn`: the lamps come on about 10 minutes after sunset, so every one counts
      as lit through the fireflies' hours); an open meadow's 50 m holds about 49 (43 at (600, 800)
      at Mezzana). They fly only on their nights (`fireflyNight`): from an hour after sunset to
      23:30 Rome time, no rain or snow falling (under 0.01 mm/h at the player's ground), the wind
      there under 4 m/s and the air at 15 °C or more, which on a clear August night at 1,400 m
      (14–15 °C at 22:30) lets them fly on the mild ones only. The nearest 64 are unlit points of
      one texel (`Fireflies`), each drifting 0.5–2 m over its spot's ground and up to 1.5 m from
      it, flashing every 0.85–1.15 s by its seed, lit for 0.45 s in a sin² pulse (`glowOf`), and
      glowing a steady half under reduced motion. Their light, linear (2.4, 5, 0.6) × the glow ÷
      the exposure (as the lit windows'), is past full brightness, so the bloom spills a soft glow
      some 6 texels round a lit one; they draw last with the lamp beams (render order 7), added to
      the colour with the target's alpha left as it was, and write no depth, so the outline pass
      leaves them alone. Their points are the one program the slice adds.
    - Cost (2026-12-20, headless Chrome 159 with ANGLE Metal on an M4 Pro). Gathering the trees
      (`leafTrees`) takes 0.05 ms on average walking through the chestnut wood at (-1300, 8700),
      0.36 ms at the 99th percentile and 0.12 ms from cold, and the firefly cells about 0.02 ms
      (0.05 ms at the 99th; Node), at most once a Rome day, at the night's turns or every 4 m.
      Finding where a leaf comes down takes 8–11 µs a leaf (Node, the chestnut wood's 99 trees, a
      calm, the Rain regime's wind and the Windy one's). The pools cost no GPU time the timer can
      see: with them drawn and without, a frame at High reads from 0.033 ms quicker to 0.016 ms
      slower in every run (2026-12-20, each frame timed alone with the player at the spot, the
      game paused, three runs of the median of 24 rounds at 1280×720 and 12 at 3840×2160, load
      average 2–6). The fireflies, by `pnpm playtest frames` with Ambient life on against off at
      the meadow at Mezzana (600, 800) at 22:30 on 20 June, 43 in view every round: 1.340–1.375
      against 1.341–1.386 ms at 1280×720 and 1.565–1.582 against 1.579–1.587 ms at 3840×2160. The
      leaves, by their mesh shown against hidden, as turning the switch off lets them go and the
      paused game gives off no more: at a chestnut wood's edge (-2380, 10080) at noon on 5
      November, 42–65 leaves in the air, 1.286–1.322 against 1.285–1.334 ms and 1.471–1.501
      against 1.456–1.504 ms. The pools hold under 30 KB.
      `pnpm perf`, three runs of each build in turn against the merge-base (a5a12195, production
      builds), Ambient life on: the phone at Medium, under a load average of 4–14, 129–130 MB of
      heap (130), first frame 5.74–5.83 s (5.69–6.07), longest task 162–167 ms (159–178), p95 frame
      16.8 ms (16.8), 4.939 MB downloaded (4.935); the desktop at High, measured before a leaf's
      landing was marched and under a load average of 19–35 from another job on the machine,
      128–129 MB (129), first frame 0.69–0.71 s (0.69–1.36), p95 frame 16.7–16.8 ms (16.7–16.8).
      Every budget held, but for the merge-base's phone first frame in 1 run of 3 (6.07 s against
      6 s).
  - Measured in headless Chrome on an M4 Pro, 1280×720, dev server, seed 7: "Press any key" at
    ≈ 0.66–0.69 s (0.68–0.85 s before the change); JS heap after GC at the spawn 96.1–96.6 MB
    (96.0 MB before), 97.2 MB with a full ring of marks and the smoke at its cap; 60 fps and no
    frame over 16.8 ms through handbrake slides on asphalt and a dirt track, and with 4,095 marks
    and up to 256 puffs in view.
  - Measured the same way with the damaged engines' smoke and fire (a fresh Chrome profile per run):
    "Press any key" at 758–811 ms (753–764 ms before), JS heap after GC at the spawn 92.9 MB
    (92.4–92.5 MB before); with every parked car started damaged (a third each burning, at 0.5 and
    at 0.8), 8 plumes in view, 226 puffs and 64 flames in the air: 60 fps, no frame over 16.8 ms,
    94.7 MB. With the two Carabinieri cars burning by the spawn and blowing up 3 s apart, over the
    12 s around both blasts: 60 fps, no frame over 16.8 ms (as without the blasts); JS heap after
    GC 93.9 MB before them and 94.0 MB after (93.6 and 93.8 MB without).
- `DrawCrossings` sets every level crossing's arms and lights from the `LevelCrossings` resource at
  the drawn moment (below). It, the audio's `heardCrossings` and the sim's `busyBoxes` and train
  senses go over every box each frame or step, which this map's five boxes make nothing; a railway
  with hundreds would want them looked up near the view, as the traffic's queue look is.
- `DrawSky`, after the placing systems so the cars and trains stand where they are drawn, hands the
  sky host (the `Sky` service, [The sky](#the-sky)) the game time blended at the render alpha
  (`seconds + alpha · rate`), the clock's rate, the `Weather`, the sim time
  (`(Time.step + alpha) · STEP.dt`), every `Lightning` since the last frame, and how dry the woods
  are (`drynessOf` of the `Rivers`' season low, `src/sim/water/flow.ts`). Then it switches
  every car's lamps, on in traffic and in the player's car, off when parked (a destroyed traffic
  car is abandoned, so its lamps go out; `SyncVehicles` hides a charred shell's), and every train's,
  on with an AI driver or the player at the controls, off when left; and it hands the sky the cars
  and trains whose lamps are on, for the headlight beams. A train's beam starts at its leading nose
  (handed `HEAD.ahead`, 2 m, behind it, and `HEAD.rise` under its head lamps) with the train's
  entity id, and the player's takes the driven slot. They are handed after `sky.sky()`, which
  empties the sky's list of lit cars.
- `FollowPlayer`, after the placing systems, hands the see-through cut (the `Cut` service,
  [See-through cut](#see-through-cut)) the player as drawn: on foot their figure's feet and height
  (0.5 m lying), driving their car's ground (`cg` under the node) and its spec's height, driving
  a train its leading cab at the driver's place (the crew door's 2.5 m behind the nose), on the rail
  head, and the train's height; with no player it shuts the cut. Like every render system it writes
  nothing: `src/render/__tests__/index.test.ts` checks the schedule's declared access.

People and animals (`src/render/people.ts`, `src/render/animals.ts`, sharing `figure.ts` and
`blood.ts`) are low-poly box figures built from their look, one geometry per frame, made the first
time the frame is shown (`Frames`, below):

- **People** have nine frames: `stand`, `walk1`, `walk2`, `run1`, `run2`, `shock` (hands to the
  head), `talk` (a forearm raised), `swim1` and `swim2` (a crawl's two strokes). The
  proportions are stylised, since a big head reads at the
  game's pixel size: an adult's head is 0.19 of its height and its legs 0.47; a kid's head is
  0.3·√(h / 1.2) m and its legs 0.42 of its height (the artists' canon: a 6-year-old is about six
  heads tall, an adult seven and a half). Widths go as √(h / 1.75 m) (a kid's as 1.1 × h / 1.75 m,
  a little stockier); the shoulders are 0.49 m across a man and 0.42 m across a woman at 1.75 m;
  elders stoop 0.17 rad (TUNED). The arm's segments follow Drillis & Contini 1966 (upper arm 0.186
  and forearm 0.146 of the height; the hand drawn at 0.09, shorter than their 0.108). Trousers
  cover the leg, shorts leave the shins bare, a skirt flares from the waist to the knee, and a
  dress is the skirt in the shirt's colour; shoes are dark. Every elder and about a third of the
  rest wear long sleeves (0.28–0.33 measured, in a dress or not), picked from the look's colours.
  Hair is short, long (to the shoulders), a bun, bald (a horseshoe fringe round a bare crown) or
  under a flat cap in one of two tweeds with a 7 cm brim. Each frame is lowered until its lowest
  foot touches the ground, and the standing frame is the look's height within 8 cm.
- **A person's frame** (`framePerson`): lying (down or dead), the standing frame laid flat; in
  shock, hands to the head; under 0.2 m/s, standing, and a chatting person turns to the talking
  frame every other 1.1 s (TUNED) at a phase of its own, so two talkers do not gesture in step;
  fleeing, or faster than 2.42 m/s, the run frames, a frame per 0.8 × its height covered (2.42 is
  the 2.06 m/s walk-to-run transition of Hreljac 1993, raised to 1.1 × the player's 2.2 m/s walk so
  that still looks like walking); otherwise the walk cycle `walk1`, `stand`, `walk2`, `stand`, a
  frame per half step of 0.41 × its height (an estimate, as is the run's).
- **Animals** have one box model per species at size 1: a dog 0.8 m long and 0.55 m at the back, a
  cat 0.45 m long and 0.25 m tall, a cow 2.3 m long and 1.4 m at the withers with horns and an
  udder, a pig 1.2 m long and 0.7 m tall with a snout and ears; each scaled by the animal's size.
  The patch colour marks the coat: not at all on a plain coat; as a belt round a pig's shoulders
  and forelegs (the Cinta Senese); paler, on the belly, chest, socks and face; darker, as a cat's
  tabby stripes; otherwise as patches placed by a seed from the entity (a Frisona's, a calico's).
  Its frames, `stand`, `step1` and `step2`, swing the legs ±0.3 rad in diagonal pairs, a frame per
  half step of 0.8 × the leg's height (an estimate); under 0.1 m/s it stands.
- **Lying**: the node stays upright and its body turns, so the pool under it lies flat: a person
  tips forward onto its face along its heading, its feet where it stood; an animal rolls onto its
  right side.
- **Blood pools** (`src/render/blood.ts`): a dead body's pool is a flat, dark red (`PALETTE.blood`)
  fan of 9 ragged corners, its outline seeded by the entity, under a person's chest and head or an
  animal's trunk. Its radius grows as √(t / 6 s) (`SPREAD`, TUNED: a steady flow of a fixed
  thickness covers an area in proportion to the volume shed) to 0.8 m for a person, 1.1 m for a cow,
  0.6 m for a pig, 0.45 m for a dog and 0.25 m for a cat (animals × their size; TUNED); t comes from
  `Dead.since` and the sim time (`Time.step` plus the render alpha), so it stands still while the
  game is paused. Each corner lies 5 cm over the ground or road ribbon under it (`drawnY`; over the
  centre dash's 2 cm and the tyre marks' 4 cm), in `bloodMaterial`: pulled toward the camera like
  the decals, but lit by the `actor` weather variant, so it takes the clouds' shadows and no snow or
  puddles cover it. On a bridge deck or in a tunnel (the body more than `ON_DECK`, 0.5 m, off the
  ground at grade) it lies flat: its corners past a deck's edge dropped metres to the ground below
  on 32 of 47 bridges. It is redrawn only when its radius or its node moves.
- **X-ray proxies**: a node builds a proxy the first time it shows one, and only the player and
  the car they drive ever do, so no other person, animal or car builds one. The player's proxy
  fits the gait shown, so the silhouette does not jump every half step and the body's own limbs
  never poke out in front of it (they would show yellow): walking it encloses the standing and
  walk frames (x −0.44 to 0.48 m, z ±0.41 m for the player's look), running the run frames (x
  −0.63 to 0.71 m, z ±0.41 m), lying the body as it lies (y 0.15 to 0.40 m). The shock and talk
  frames, which the player never shows, are left out: one box round all seven frames reached
  0.31 m into a wall the 0.35 m body touches, where the walking box reaches 0.06 m. Every proxy
  keeps its bottom 0.15 m over the ground (`XRAY_FLOOR`).
- **Frames made when first shown**: a node makes only its standing frame; `Frames.get` makes any
  other the first time the node shows it and keeps it until the node is freed, which makes none. A
  frame depends on the look and the seed alone, so its bytes are the same whatever was shown before.
  Made all at once, a person's nine cost 1.2 ms on the tick it appeared.
- **A fright's frames made ahead**: `PlacePeople` makes at most one of `run1`, `run2` and `shock` a
  render tick, the newest person's first (nobody's in a car, down or dead), and none on a tick that
  had to make a frame people show. So a crowd that takes fright at once finds its frames made: 22
  people, the most there are, have theirs after some 70 ticks. Animals make none ahead.
- **Measured**, main against this, in Node on a 4-core container (medians of 5 and 4 rounds): carried
  through Sarzana at 14 m/s, a render tick that brings new people fell from 4.4 to 1.8 ms, and the
  drive's worst tick from 9.2 to 4.7 ms. 22 people frightened 3 s after they came out cost 1.0 ms at
  most on both (5.6–6.8 ms without the frames made ahead). A tick that makes one ahead costs 1.1 ms,
  a usual one 0.7. Calm people hold 127 KB of frames each, not 203. At 11 frames a second (Chrome,
  the CPU slowed 4x) 3 s are too few ticks: 10 and 16 frames were still missing.
- **Size**: a person (a skirt, long hair) has 192 triangles a frame, a patched cow 348. In
  headless Chrome (M4 Pro, 1280×720, dev server, seed 7, at the player's start,
  before the day cycle) the JS heap after GC is 101.1–101.5 MB
  (98.9–99.1 MB with the earlier box figures and pedestrians), and the game holds 60 fps with no
  frame over 16.8 ms for 20 s at the start and for 30 s in Gragnola's centre (19 people, 5
  animals).
- **Limit**: in the dense centres (Gragnola, Vinca) the camera sees mostly roofs, so people in the
  alleys are hidden; only the player has an x-ray silhouette and the see-through cut.

The static world (`src/render/world.ts`) is cut into 128 m chunks (`src/render/chunks.ts`), and only
the chunks around the camera exist as meshes. Their squares count from the built terrain's
south-west corner less the 192 m apron (`ORIGIN` there), so a part that grows the box west or south
moves every square against the ground by the growth modulo 128 m (a part that moves the west edge
6,200 m moves every square 56 m west), and a lake or a building that lay in one chunk may lie across
two. A test that wants a chunk of some kind finds it by its cells, not by where its square falls
(`terrain.test.ts`; `water.test.ts` takes a lake across chunks from Lago Curadi, whose 864 cells
over 124 × 169 m lie in 4 chunks and are taller than a chunk's 128 m, so across chunks wherever the
corner lies, `rail.long-test.ts` a box a chunk's side past each seam), and the cover's colours count
from the region's anchor instead (below). A built chunk has a terrain mesh, a solid mesh (buildings,
roofs, bridges, the railway's ballast bed, platforms, canopies and name boards, the level crossings'
housings and cabinets, tunnel portals, the lamps' iron, poles and lantern bodies), a buried mesh
(the road tunnels' walls: the solid's material, casting no shadow, as the terrain over them casts
none), a decal mesh (roads, in their tunnels too, the track's sleepers and rails, crossing panels
and stop lines, the platforms' yellow lines), a water mesh (rivers and streams, laid on their beds:
the shader lifts them to the level the rivers run at, never under the sea's,
[water.md](water.md#how-it-looks); and a quad over each cell of the lakes, the sea and the river
polygons, `src/render/water.ts`, from the chunk's own cells), a glow mesh (lit window panes and
lantern glass) and one `InstancedMesh` per tree model it holds (each kind's 3–4 variants, each
deciduous one holding its bare tree inside its leafy crown, and the two snags:
`src/render/tree-models.ts`); the buried, water, glow
and tree meshes exist only where the chunk has some. A tree's site (`siteAt` in
`src/render/tree-species.ts`) gives its kind and whether it is a snag: an olive grove's tree by its
id, else its land cover, height and aspect by the forest inventory's shares (`speciesAt`, of
broadleaf, oak, beech, conifer and pine: [map.md](map.md#known-data-limitations)); a tree of a
broadleaf or mixed wood, or out of the woods, within `RIPARIAN.reach` of the bank of a stream 4 m
wide or more, or of a river polygon, is a poplar or a willow at `RIPARIAN`'s share whatever its
species would be (drawn first; a conifer wood's trees stay), and a wood's tree a snag at the share
of the standing dead in the forest inventory (`SNAGS`), and its phase height (its height, more on a
north face) for the season, its ground's face (the north part of its square's normal), and its
site shapes (`src/render/tree-shape.ts`): a lean down a slope steeper than 30%, a crown flatter and
wider near the treeline or on a crest and leaning downwind there, and a wood's living tree with
open ground on half its round leaning out to it ([weather.md](weather.md#the-woods-leaves)). Each
chunk's tree mesh carries every tree's phase in its instance colour, which holds no colour
(`treeValues`: its phase height in whole metres plus its face as a share, its draw of days early or
late, and its season code, its kind, a marcescent oak, a chestnut and its exposure to a drought,
plus its tint's share; a geometry of its
own per chunk to carry them as an attribute held about 900 bytes of heap per tree mesh more, and
had to be freed apart from the shared models); the tree shader and its
shadow's read it against the day's fronts in their uniforms, which
the sky host writes each frame (`applySeason`, `src/render/sky/season.ts`): out of leaf the leaves
shrink away round the bare tree, an oak may hold its dead leaves, and the crowns go fresh, in
flower and autumn-coloured on their days, brown in a summer drought by their exposure and, an
evergreen's, bow under heavy snow; the snow on a crown takes its face
([weather.md](weather.md#the-woods-leaves)). The tree shader alone, not its shadow, bends each
crown in the wind: every vertex by its model's `bend` weight (0 up to the crown's base, 1 at its
top, 0 all over a snag; the stem and an old tree's forks are broken at the base, so the trunk under
the crown stands), by its kind and leaves, in whole texels of its own along the camera's
right, its gust's phase running with the tree's place along the wind (`uDownwind`), so a gust
rolls across the woods, and shifted (`uGustShift`) so the front swings round the player as the
wind turns, the sky host keeping its turn (`rollGusts`, as it keeps the clouds' drift with
`driftClouds`; `VERTEX_SWAY` in `src/render/sky/surface.ts`). The terrain
carries one float a vertex for its floor (`litter`, written by `litterOf`): its cell's phase height
where the floor turns to leaf litter out of leaf, that height plus 10 000 where it turns to the
undergrowth's dark, −10 000 where it stays and −20 000 where it stays and is paved; the floor turns while the broadleaf there is out of
leaf. Moving the clock rebuilds no chunk. Each tree's
seed picks its variant, an age class (young 20%, grown 60%, old 20%) then one of that age's models,
and its variations: its turn, a lean of up to 4°, and a tint on a smooth range from the shaded
crowns' to the sunlit ones'. Its site's leans add to its seed's, the total held within 4°, and a
flattened crown stands up to 35% lower and 25% wider (`FLATTEN`), its tree's height kept.
A variant is built in a unit crown space (its crown's base at y 0, its
top at 1, reaching 1 from the trunk's axis, its middle up to 10% off it), and its matrix
(`placement` in `src/render/trees.ts`) scales it to the canopy's crown radius across and to its crown
height up: the variant's own proportions at that radius, held between 35% of the tree's height in a
wood (50% out of one) and 80% of it, the user's choice. The trunk runs from inside the crown down
to 1.2 m under the ground, so it takes the rest of the height, and its girth follows its crown's
width and its variant's age; no point of a tree stands over the canopy's height: its lean lowers it
by as much as its crown's shoulder could rise past its top. The shared model's trunk runs
4 crown heights under the crown's base (`DEPTH`: a flattest wood crown, 22.75% of its tree's
height, needs 3.4–3.8 for a tree 12 m or taller; a shorter one's stops short of the 1 m under its
base, never short of its base); each tree's matrix carries its own length, its z axis up
to 0.4% shorter than its x, and the tree's shader and its shadow's cut the model there
(`TRUNK_GLSL` in `src/render/sky/surface.ts`). Left whole, a tall tree's trunk ran up to 90 m into
the ground, and the see-through cut's hole under a hill showed it as a pole. A snag is its height tall and
its crown's radius wide. No tree's whole shape is stretched to its height, as #145's stopgap drew a
tall wood's narrow tree as a spindle. The models live on the GPU: each variant's model is
built when a chunk first draws it and shared by every chunk,
its arrays leave the heap once three has uploaded it, it keeps the
bounding sphere its instances' culling reads, and `restoreTreeModels` builds the arrays afresh for
a restored WebGL context to upload again (`webglcontextrestored`, in `src/main.ts`). A chunk's own
meshes drop their arrays once uploaded too, so a lost context drops every chunk in memory, and the
restore builds those the view shows again at once (`World.contextLost`, [Start-up](#start-up)). A 192 m apron of extra chunks continues
the terrain, lines, trees and water areas beyond the map bounds, the built terrain's box (its edge
nodes' heights, the sea floor's below 0 m too, so the sea runs on over the apron at the edge's
depth: 10.0 m at x −9072 on the retired coast test region's south edge; past the apron the clear
colour, dark forest green, shows where the sea would go on, as the user chose on 2026-11-17); inside
it, past an inner edge of a play area of parts in an L, the notch's unlisted tiles draw the ground
and cover the nearest listed tiles extend into it, with no trees, and the lines stop at the outline
(only a road or a river ending on the bounds runs on across the apron, `throughApron`; the track
runs on past each line's terminals over its drawn run, wherever the terminal lies: [Track and
stations](#track-and-stations)). Terrain cells take their colours from the land cover, read from the
tiles cell by cell (`coverIndexAt` in `src/sim/map/cover.ts`, painted by `COVER_LOOK` in
`src/render/terrain.ts` in patches and stripes counted from the region's anchor, so a part that
grows the box repaints none of the ground built before it, `terrain.test.ts`, and an olive grove's
dry grass bare in a 2.5 m strip along each terrace's edge, every 3 m of rise (a cell whose middle
lies within half a strip of one, by its height and slope), so the strips follow the contours; a
beach's sand wet (`sandWet`) where a cell's middle lies under 0.2 m a.s.l., the user's choice
(2026-11-17), as the 2023 orthophoto shows the sand wet only in a band about 6 m wide along the
water: 546 of the retired coast test region's 16,581 sand cells (3.3 %), the band's inner edge a
median 2.4 m from the coastline (one cell, 4 m, from the nearest sea cell's centre;
`terrain-coast.map-test.ts`), where issue #13's 0.8 m wet 9,556 (57.6 %) and put it 30 m in (0.4 m
7.6 % and 2.9 m, 0.6 m 43.5 % and 24 m, measured on the cells' middles as the terrain shades them);
a broadleaf wood's floor in its leaf litter out of leaf): the map's areas, meadow where none covers
a cell, paving where open ground lies within 3 m of both a wall and a road's edge (house fronts,
sidewalks, alleys), and pebble beds along the wide streams outside the lakes, the river polygons and
the sea. A cover's byte in the tiles is its place in `COVERS` (`src/sim/map/raster.ts`; new kinds go
at the end), and the order the areas are filled in is its own (`FILL`: a river's gravel bars over
its water, a wood under every other area, a ski piste's cut over the woods and under every other
cover (grass, `COVER_LOOK` as grassland), an olive grove over a wood, grassland, farmland and
residential land, a beach's sand over the open ground and under rock and every cover after it, and
the sea last, so the shore drawn is OSM's coastline: [map.md](map.md#3-features-featurests)).

Each frame finds the chunks in reach of the view and asks for the tiles their builds read, and a
chunk builds only once every tile its build reads is in memory.

- **The chunks in reach** (`chunksWithin` in `src/render/chunk-tiles.ts`): the chunk grid is cut
  into blocks of 64 × 64 chunks (8.2 km) and those into blocks of 8 × 8 (1 km), each with a box
  round its chunks' boxes. A frame measures the big blocks, then the small ones in those within
  reach, then the chunks in those: at most 704 chunks over any spot of a 1 km grid on Lunigiana,
  looking each of the four ways, and 512 on Cesena's 500 m one (`mostMeasured` in
  `chunk-tile-checks.ts`). A block is a square of the grid, not a tile: the ground over the unlisted
  tiles (a notch, the apron) belongs to a listed tile beside it, so one tile owns 11,686 chunks
  where most own about 256, and while the chunks were found tile by tile, a frame near a notch
  measured up to 14,600. The chunks come by the tile that owns them, then by key, so the tiles are
  asked for in that order. `World.update` with nothing to build, standing, in Node (2026-12-25, a
  4-core Linux container, two runs each in turn, medians): 0.045–0.046 ms at Sarzana, 0.034–0.057 at
  Ceparana and 0.043 at Lagastrello, against 0.86–0.87, 0.99–1.10 and 0.54–0.60 ms tile by tile, and
  0.036 ms or less at Monzone, Aulla and Marinella against 0.087–0.089, 0.067 and 0.054. In headless
  Chrome there (a production build, no GPU, the GL draws stubbed) it means 0.14–0.16 ms a frame at
  Sarzana against 1.7–1.9, 2 % of the frame's main-thread time against 21 %. The plan's build in
  Node takes 184–187 ms against 195–208, its longest step 3–4 ms against 13–14.
- `new World(scene)` prepares, once, and reads no map tile (it once made every piece of the map,
  five times as slow, and built the whole map's land cover and tree buckets): the chunk plan (which
  tiles each chunk reads, and the blocks' boxes, `chunkTiles` in `src/render/chunk-tiles.ts`, with
  no terrain read) and the global pieces, bucketed per chunk with the range of segments that reach
  it. A `Piece` is an anchor polyline plus a `draw` function; the global ones are the track, the
  crossings' fixed parts, the tunnel portals (the railway's, then the road tunnels' portals and head
  walls, each a one-point piece at its mouth, from `MAP.derived.mouths`: [Road
  tunnels](#road-tunnels)), the platforms, the name boards and the canopies, and the lifts (a piece
  a lift, its pylons' polyline the anchor: [Lifts](#lifts)), made from `MAP.rail`, `MAP.railway`,
  `MAP.derived` and `MAP.lifts`. Cesena's Fontana Masini is anchored at its mapped POI and reads
  the terrain only when its chunk draws. Its outer step and the Manuzzi's stands and exterior
  fences share their plans with the baked walk and drive walls; road-based openings do not cut them
  again. Teatro Verdi's exterior treads and landing provide a local `footZ` surface only on foot,
  using the same stair plan as the visible steps and baked railing walls.
  The Manuzzi's stands, exterior stairs, gates and floodlight towers are global pieces. The
  exterior treads and stand terraces provide walking footing only. The corner treads connect the
  Distinti to both end stands at the upper rows, without covering the lower end rows. Baked walls
  protect the landings and exposed edges but leave the rear aisles connected. Its pitch and
  hardstanding declare the ground they read. Piazza Aguselli's markings stream with its parking areas. Identified
  Cesena buildings draw their architectural details with their streamed building piece; their
  highest roof details are reflected in the sightline's height estimate. The buildings, roads,
  rivers and lamps come with the tiles (below).
- **Pieces per tile** (`Pieces` in `src/render/pieces.ts`): `tileProvided(key)` makes the pieces of
  the tile's buildings, roads (a road's ribbons, then its deck on a bridge or its bore in a tunnel),
  rivers and lamps from its vectors (`tileVectors`), its lamps (`tileLamps`) and the roads'
  attributes in `MAP.roads`. A feature lies whole in every tile within the halo of it, so its piece
  is made once, however many of the tiles in memory hold it, and goes with the last of them. Every
  piece has a key in the whole map's draw order (the buildings by index, then each road's ribbons
  and deck or bore, then the rivers, then the global pieces, then the lamps by their index in the
  whole map's list), and a chunk draws the pieces of the tiles under its square but their lamps,
  each once, in that order, then the global ones, then the lamps (`entries`; a lamp lies in one tile
  alone, the one that holds its point). It draws each piece's segments plus one neighbour on each
  side (for ribbon mitres) and keeps exactly the triangles that fall in the chunk, so it gets the
  very triangles, in the very order, that cutting a whole-map build gives it, whichever order the
  tiles came in (`rail.map-test.ts` checks every chunk of the map against its cut of the whole build
  of every tile's vectors joined, the tiles handed in reverse key order; `rail.long-test.ts` the
  chunks by Monzone station, the tiles handed both ways).
- **What a build throws away**: the triangles outside the chunk go to a sink of their own
  (`thrownSink` in `src/render/thrown.ts`), and roads and rivers leave them out before working
  them out (`cutStrips` in `src/render/lines.ts`), but for a ribbon with painted lines over it,
  which a line in the chunk can lie on across its edge. Before, 70–76% of the quads of painted lines
  and of the rivers' pool checks round Sarzana were worked out to be thrown away, 54–55% round
  Aulla. On a 1.5 km drive by Sarzana at 20 m/s (Node, 4 cores, 5 runs each in turn, medians) the 44
  updates that build a chunk now take 409 ms in all, against 591, and 4.0 ms at the median, against
  12.5; the worst stays at 65 ms, a tile's rivers sorted at its first use.
- **The tiles a chunk reads**: its terrain reads the tiles under its square (an apron chunk's, the
  edge tiles it clamps to; a notch chunk's, the listed tiles round the notch, `tilesOver`), which
  hold every building, road and river it draws. Its base is those and, for an apron chunk, the tiles
  under its square mirrored across the map edge, where its mirrored trees stand, and the tiles of
  the trees within 14 m round its square (`EDGE`, on the trees' 16 m lattice cells: `standReads` in
  `src/render/tree-shape.ts`), which its trees' wood edges read (`base`). What the
  chunk draws, and so what else it reads, is known only once its base is in, so its needs come in
  two steps: until every base tile has been handed to the world (`tileProvided`, after
  `provideTile`), the chunk wants its base alone; then its needs box is worked out, once: the base's
  box and each piece's `reads` box (a building's footprint, a platform's rim, a canopy's footprint,
  the road ribbons a crossing lies over) or the vertices k0−1…k1+2 it draws, all grown by 50 m
  (`REACH`: a mitred ribbon's edge, the ballast bed's foot, a portal's throat), and the chunk builds
  once every tile under that box is in. A chunk's draw list is a merge of the lists its tiles
  already hold. `tileDropped(key)` (before `dropTile`) drops every built chunk whose
  needs include the tile, forgets what the chunks whose base includes it draw, drops the tile's
  pieces no other tile in memory holds and frees its tree buckets. The sweep test
  (`buildsWithSomeTiles` in `chunk-tile-checks.ts`) builds a world round each spot with only some of
  the tiles it wants in and the tile source off: every chunk that builds equals, vertex for vertex
  and tree instances included, the chunk a world with every tile in builds, and a read of a tile
  not handed over throws "map tile … not loaded".
- **Trees per tile**: `tileProvided(key)` also buckets that tile's trees per chunk, the apron's
  mirrors included (`bucketTileTrees` in `src/render/trees.ts`), as one `Int32` a tree: its index
  in the tile's list and which of its images stands in the chunk, itself or a mirror across one or
  two map edges. A chunk's build works out each tree's x, y, size and seed from it (`chunkTrees`),
  then each tree's site (`siteAt`: an olive by its id, else
  its land cover, and its height and aspect on its tile's 20 m squares, each square's corners read
  once a build, and its banks, indexed once per place in 64 m cells: the place's own stream and
  ring points, referenced, and each cell's segments packed in typed arrays, only those that reach
  the place's own square (`bankIndex` in `tree-species.ts`, as `waterIndex` does), the rings' also
  by the rows they cross, as the inside test counts their crossings east of a point; a lookup
  allocates nothing; its site shapes, the slope and the crest from the 4 × 4 corners round its
  square, and a wood's edge from the trees within 14 m round it, gathered once a build over the box
  its trees stand in, into 14 m cells, with the mirrors past the map's edges: `standOver` in
  `src/render/tree-shape.ts`; a tree with a neighbour in each quadrant is told closed without a
  bearing; a mirror is its tree's site, its leans mirrored).
  Bucketing by kind at the tile near doubled
  `tileProvided`, so the kinds wait for the chunk's build, which the stream budgets (4 ms a frame).
  A chunk merges its tiles' buckets in seed order, so its instances come in the whole-map buckets'
  order, and every tree keeps its look (seed 3 × its id, a mirror's one more; the id is its lattice
  cell's number, which no added part changes:
  [map.md](map.md#12-trees-spawns-districts-treests-spawnsts-districtsts)).
- **Two levels**: each tile plans the chunks whose middle it holds, a notch chunk's the first listed
  tile its middle reads, and its box is the union of their boxes, so the apron chunks belong to the
  edge tiles. Distances are measured on the screen plane, from the focus to each box projected along
  the camera's right and up axes, terrain relief included: a valley far below a ridge counts as near
  when the camera shows it beside the focus. The tile boxes are projected again whenever the view's
  yaw changes, which is every frame of a turn and every frame the view follows a turning car; a
  frame then measures only the chunks of the tiles within the load radius, plus every built chunk
  (for the drops), not every chunk box of the map.
- **Chunk boxes**: until its terrain's tiles are in, a chunk's box spans the lowest and highest
  nodes of the tiles under its square (`MAP.tiles`' `zmin` and `zmax`), larger than the exact box,
  so a chunk loads early, never late. It turns exact (`exactBox`) the first time the chunk is within
  the load radius with its terrain's tiles in, and stays exact after they go (lucido's 5,248 took
  45 ms, about 9 µs a chunk).
- **`wanted()`** lists the tiles the chunks within the load radius read, as far as their boxes and
  needs are known, but for chunks wholly behind the camera's near plane (`BEHIND` in
  `src/render/pipeline.ts`, 499 m back from the focus along the view's back axis): they show
  nowhere, so they never make the stream fetch a tile (along the SP59, 151 of 312 views at 8 yaws
  held such a tile, which the follow camera would swing in and out again and again); they still
  build when their tiles are in, as a shadow may fall from them. The stream keeps the wanted tiles
  in memory. At the origin with reach 60 it is 4 tiles: -1_-1, -1_0, 0_-1 and 0_0. A chunk whose
  base is not all in wants its base alone, so a tile that only its pieces read past the base is
  asked for one update after the base lands: on 104 views along the SP59 (every 30th point of the
  drive's route, 4 yaws, reach 210) the wanted sets once settled are the build before's in all 104,
  and the first update's is one tile smaller in 5.
- `world.update(focus, yaw, reach, budgetMs)` runs every frame. `reach` is the half-diagonal of the
  view at the widest zoom (`WIDEST_ZOOM`, 5 texels/m), so zooming out never shows a missing chunk.
  Chunks within reach + 64 m are built, nearest first, until 4 ms of the frame are spent (at least
  one per frame). Chunks beyond reach + 64 + 128 m are dropped: removed from the scene, their
  geometry and instance buffers disposed (the tree models are shared and stay).
- Before the first frame, `main.ts` builds every chunk the spawn view needs, so nothing pops in: one
  `world.update` does, since a chunk's needs are worked out in the update that finds its base in, and
  `boot.ts` has handed over every tile within 1 km of the start.
- Measured (focus swept at 40 m/s through Monzone, Equi Terme and Gragnola): the chunks per view
  do not grow with the map's area, as only the tiles round the view are built. Load times and heap
  are under [Start-up](#start-up), and a drive across tile seams under [Tile
  streaming](#tile-streaming).
- Beside the Magra a node of the river's polygon asks only the reaches near it
  ([water.md](water.md#how-it-looks)). Measured on 2026-12-25, against a build that also lacked the
  lookup by bands and squares, in a 4-core Linux container with no GPU, the builds before and after
  taking turns, each drive from no tile in memory. In Node, `World.update` at 20 m/s for 40 s (five
  rounds, medians, over the frames that build): on the A15 by Aulla (38 of them) the worst 78 → 60
  ms, the 95th percentile 60 → 57, those over 16.7 ms 8 → 2 and all of them 480 → 326 ms; by Sarzana
  (44) the worst 64 → 62 ms, the 95th percentile 35 → 20, those over 16.7 ms 16 → 5 and all of them
  608 → 401 ms. In headless Chrome with the draw calls stubbed, on the A15 at 40 m/s for 10 s (two
  laps), the worst update went from 115–123 to 69–72 ms, and with the CPU slowed 4 times from
  663–854 to 320–326 ms.
- What still overruns the 4 ms there, measured the same day: the first chunk of a tile that reads
  its water works out the tile's rivers whole (`waterIndex`, 65–72 ms of two chunks' 88 and 75 ms
  under the profiler, 45–56 of it `insideOf` cutting the river to its polygon, which reads only the
  edges near each reach since); a chunk of many overlapping roads in Sarzana's plain, at (−14412,
  −6552), takes 26 ms with its tiles warm, most of it draping the ribbons one over another
  (`layOver` in `src/render/drape.ts`, 15 ms); and one by the river at (−15436, −5912) 15 ms, half
  of it asking each ribbon's corners whether a river polygon holds them (`inPool`, 7.5 ms).

The pixel pipeline (`src/render/pipeline.ts`):

- An orthographic camera at 30° elevation. At that angle the ground axes project to exact 2:1
  pixel lines.
- In its home view the camera sits north-west of the focus and looks south-east: the mountains
  rise to the south and east, so this side sees every street. On foot Q and E turn it a quarter
  at a time (the sim's `View`); driving it follows the car. `screenAxes(turns)` in
  `src/sim/view.ts` gives the screen axes on the ground for each turn, and `axesAt(yaw)` for any
  yaw. The sim maps on-foot keys through them, and the camera and minimap are built from them.
- The host turns the camera's yaw with `swingView` (`src/render/swing.ts`). On foot it eases
  toward `turns × π/2` (`turnToward`): a quarter turn takes about a third of a second and stops
  exactly on the heading, so at rest the 2:1 lines and the texel snapping are exact again.
  Driving, it follows the yaw that puts the car's heading up the screen (`followYaw`) on a
  critically damped spring (`followToward`), the short way round; getting out, the spring settles
  it exactly on the seat the sim picked (`settleOn`). Under `prefers-reduced-motion` the view turns
  at once, but in a car it only jumps onto it and then keeps the spring, which moves it less than
  the car's heading does. Measured in headless Chrome (1280×720, dev server, seed 7), driving the
  Carabinieri car round a corner with the view following: 60 fps, no frame over 16.8 ms, at most
  0.017 rad of turn in a frame; out of the car the view landed exactly on its seat.
- The scene renders into a low-resolution HalfFloat target about 270 texels tall. The post pass
  then runs once per texel into a texel-sized 32-bit float target ([Post pass](#post-pass)). With
  the water reflections on, a pass before it writes the depth blocks their march steps over. In
  order, it mirrors the scene in the water (water reflections), darkens depth edges (outlines),
  adds the ambient occlusion and edge highlights, draws the rain splashes (Weather detail), and lays
  the sky's atmosphere over each texel: fog with its sun shafts, haze, distance haze, exposure,
  grades and golden hour. Each step but the outlines, fog, haze, exposure and grades runs only
  while its graphics switch is on. With its switch on, the bloom gathers the light past full
  brightness and blurs it ([Bloom](#bloom)). The present pass runs once per device pixel: it
  upscales by an integer factor, adds the bloom, limits each texel past full brightness and
  converts to sRGB.
- The camera snaps to the texel grid and the remainder becomes a sub-texel scroll offset. The
  static world never shimmers, but the view still scrolls smoothly.
- Zoom (`zoomFor`): 8 texels/m on foot, 6 in a car, 5 above 16 m/s (back to 6 below 13 m/s).
- The camera leads the player by 0.6 s of velocity, at most 14 m (`LOOK_AHEAD`), and eases toward
  its target, at the height of the ground under the player on the level the sim has them on
  (`PlayerView.z`, their `Footing`): on foot the ground they stand on, driving a car the ground
  under it on its wheels' ground, driving a train the cab's rail head, which a rail bridge has and
  the map's ground has not. It never takes the highest level there, as it once did after a jump:
  under the SR445 viaduct west of Gragnola it stood on the deck at 148.49 m, over the player on the
  road at 142.41 m. It trails the player by about 26 m at most, so when they are more than 200 m off
  (`CUT_BEYOND` in `main.ts`: the respawn, a teleport) it cuts to them instead of gliding over tiles
  no longer in memory.
- The key light (the sun, or the moon at night) stands on its real arc for the game time over the
  map's origin, fixed in the sky whichever way the view looks ([Lights](#lights)): a turn moves the
  camera, never the shadows. Its shadow box (`src/render/shadow-box.ts`, which the sky host fits and
  places each frame) follows the view, snapped to shadow-map texels. The box covers the ground the
  view shows (`shadowFit`): a 5 × 5 grid of rays across the view is marched down to the terrain,
  because a slope falling away from the camera shows ground far past the flat rectangle (at most
  300 m across the light) and a valley seen between the view's edges can lie hundreds of metres
  deeper along the light. Its depth also reaches 1.5 km toward the sun for the ridges that shade a
  valley. The depth bias stays 0.45 m whatever the depth range. The rays, which reach up to 2.5 km
  off, read the terrain through `farTerrainY` (`src/render/ground.ts`): the exact terrain where the
  tiles of the cell's four nodes are in memory (`terrainResident`), else the coarse 64 m grid's
  height, so nothing changes near the player. Most of a ray hangs far over the ground, so it asks
  `terrainAgainst` (`src/render/terrain-ceiling.ts`), which reads the terrain only where the ray is
  under the ceiling of its 80 m block. That takes a fit from 0.29 to 0.11–0.13 ms at the median, and
  a sight line that nothing blocks, whose far march asks it too, from 0.029–0.036 to 0.016–0.025 ms
  (Node, 2026-12-26, a 4-core container, round Monzone, Sarzana and Aulla).
- A terrain ceiling is a decimetre over a block's highest terrain node, and over the coarse nodes
  round it, which the tile's last row and column fall back to while the next tile is out: it holds
  whichever tiles come and go. Each is worked out from its tile alone when a march first crosses the
  block, not when the tile arrives (about 1.4 µs a block, 0.9 ms if a march ever crossed all of a
  tile's), and is kept beside the tile and dropped with it: 1,250 bytes a tile, 25 × 25 blocks. Off
  the listed tiles, and where the tile is out, the terrain is read as before.
- The box's size changes only in a few fixed steps per zoom (`holdBox`), so the shadows hold still
  through a turn. The texel snap holds a shadow edge still only while the box keeps its size: each
  change of size rescales the map (2048 at Shadows Normal) and moves its texel grid, which redraws every edge at once.
  Sized for each frame's yaw, the box changed size on 220 of the 359 degrees of a turn by the trees
  at Cortila (50.2–236.6 m on foot, a texel from 4.9 to 23.1 cm), and the shadows blinked. The
  steps start at the zoom's flat fit (`shadowBase`: 50.2 m on foot, 63.5 m in a car and 74.2 m above
  16 m/s on a 1280 × 720 screen) and each is √2 the last, up to 300 m; a step that would land within
  a tenth of 300 m gives way to it, as crossing it redrew every edge for a texel at most 6 % finer
  (on foot 50.2, 70.9, 100.3, 141.9, 200.6 and 300 m; in a car 63.5, 89.9, 127.1, 179.7, 254.1 and
  300 m; above 16 m/s 74.2, 105.0, 148.5, 210.0 and 300 m). The box:
  - grows at once when the fit outgrows it, so no ground shown goes without shadows, to the step
    that holds the fit with a tenth to spare, so a fit still growing through a turn seldom takes
    another step the next frame;
  - drops at once to the fit's own step when it stands more than a step above it, so shadows are
    never more than a step coarser than the fit asks;
  - otherwise shrinks only once the view has asked for a smaller step for 1 s of sim time, to the
    step that holds the most it asked meanwhile, so a turn or a winding road does not pump it. The
    wait holds while the zoom eases (about 1.8 s), and starts once it rests.

  At rest the home view keeps its own step (50.2 m on foot at Cortila, Monzone and the SR445
  viaduct, as before). While the zoom eases between two, the steps are the wider zoom's, so a zoom
  change moves the box once on the flat. On a slope it moved twice in 7 of 432 eases at those three
  spots (every 10° of yaw, foot to car, car to the fast zoom and back): in 6 the widening view
  outgrew the wider zoom's first step mid-ease, and getting out at Cortila facing 260° the box
  dropped mid-ease to the car's step, then to the foot's once the zoom rested.

  Through a whole turn at a degree a frame (60 fps; following a car round a corner the view turned
  at most 0.017 rad, a degree, a frame), the box changed size 2–8 times at those three spots at
  each of the three zooms, never on two frames in a row (`shadow-box.long-test.ts`), and 4–14 times
  at Lunigiana's steepest fall, deepest gully and flattest ground (2–8 at Cesena's;
  `shadow-box.map-test.ts`), there at most once a turn on consecutive frames, and never back to the
  size it held two frames before. The view turns faster than that: Q and E turn 16° in their first
  frame, and the follow spring up to 4.4° a frame. Through an E, as the view turns onto a slope
  falling away, the fit grows by four or five steps within 3–7 frames, and the box, at most a step
  above it, grows step by step: 3 changes at Cortila on foot (70.9, 200.6 and 300 m), 4 at Monzone
  at each zoom, two of them on consecutive frames; Q and E change it 0–4 times at those spots and
  the follow spring's half turn 0–6 times, never in a row. In the browser (2026-11-06, 08:00 on 4
  November, Cortila) one E changed it 3 times (70.9, 200.6 and 300 m, the first two on consecutive
  frames), where it changed 18 times before, and a whole turn at a degree a frame 9 times on foot
  and 9 in a car, never on consecutive frames, at 60 fps with no frame over 16.8 ms. The user chose
  this (2026-11-07) over sizing the box for where a Q or E will end, which would change it once a
  turn but leave it up to four steps coarser than the fit for about a third of a second.

  Two things make the box change on consecutive frames. The fit itself can leap steps between two
  frames, as a ray finds or loses a cliff's foot or passes a ridge's crest. And the drop lands on
  the fit's own step, with no room above it: at Lunigiana's steepest fall on foot the fit went 54.5,
  50.2 and 52.8 m on three frames and the box 100.3, 50.2 and 70.9 m. Dropping with a tenth to
  spare, as growing does, changed the box 208 times against 189 over the long and map checks' 30
  whole turns on Lunigiana, so the drop keeps no spare.

  The map check's spots are found by the terrain's shape, not where the fit leaps most. At some
  points of the play area the fit flips between 50.2 and 300 m from one degree to the next, and the
  box, at most a step above it, follows it: through a whole turn on foot at (1000, −3000) it changed
  size 37 times, 19 of them on the frame after another and 16 of those back to the size it held two
  frames before (a strobe); at (2000, 0) 28 times; at (−3000, −3000) 17. Taking the need as the
  largest fit of the last 0.25 s removed every strobe there (9, 10 and 9 changes on foot, none in a
  row) but held the box more than a step above the fit's own step, up to five, for 66–82 frames of
  each turn (20–28 at Cortila and Monzone), and is not built: the issue asks for a box never more
  than a step above the fit, and the user kept that rule and accepted the strobe at such points
  (2026-11-07).
- The far plane is 3 km from the camera (2.5 km past the focus): from the Apuan summits the
  deepest ground in view is ≈ 2.45 km from the camera, past the 1 km the plane used to stop at.
  With the Cisa's part (issue #25) the plane still holds, with 132 m to
  spare: `shadowFit`'s rays over the part's 31,789 coarse nodes (64 m apart, y ≥ 26000, in play),
  each at 8 yaws on a 1920 × 1080 screen at the widest zoom (5 texels/m), found the deepest ground
  in view 2,868 m from the camera, 1,153 m under the focus on Monte Marmagna's south flank (−10688,
  26112); the plane lies 1,250 m under the focus along the view's centre ray and 1,219 m along its
  top edge's. No ray that started above the ground missed it (21,895 of the 6.4 million started
  inside a hill behind the focus, as on the Apuan, and cross no ground). The shadow box's casters
  stand up to 1.5 km along the light past the ground shown (`CASTERS`): 513 m above it at the 20°
  sun floor, 1.4 km off. Against the part's relief (Monte Orsaro 1,830 m and Monte Marmagna 1,852 m
  over the Valdantena at about 400 m, the part's lowest coarse node 267 m by the Magra) a crest's
  shadow is in the box only on the ground within 1.4 km of it, and not where a low sun throws it
  farther (Orsaro's reaches 3.9 km at 20°), as on the Apuan's larger relief; the box was not
  changed. The map check's three spots (`shadow-box.map-test.ts`: the steepest fall, 579 m over 192
  m at (3904, −2240), the deepest gully, 163 m at (640, −2944), and the flattest ground, 1.0 m of
  relief at (−22784, −7872)) are where they were before the part, and change the box as many times a
  turn (14, 8, 12 and 8; 9, 7, 9 and 7; 4, 4, 8 and 8, at 8 and 6 texels/m, to the left and the
  right): the part's own steepest fall is 240 m over 192 m (−11136, 26048), its deepest gully 99.6 m
  (−14592, 32064) and its flattest ground 36.6 m of relief.
  With the Zeri's part (issue #26) the plane holds too, by the same method over the part's coarse
  nodes in play: the deepest ground in view stands well short of it, and no ray that started above
  the ground missed it. Against its relief the shadow box fares as on the Apuan's: a crest about a
  kilometre toward the sun casts into it, a higher one farther off does not, and the box was not
  changed. The clear colour needs no change either: the apron beyond the box (`APRON`) carries the
  edge nodes' heights on, and no ray crosses the box's edge and apron above the ground. That check
  is a script of the model's own, not a look in the browser.

### Buildings

A building is drawn by its type's recipe (`src/render/buildings/`) and varied inside it by its id:
the map gives it its type, its shared walls, its front and its house ([map.md, section
13](map.md#13-building-types-building-evidencets-building-typests)), and `lookOf` in `recipes.ts`
its roof and its colours. It draws the same in every tile, chunk and session, an annex as its house
does, and only into the chunk's solid and glow meshes: no texture and no material of its own.

- **Recipes** are one module a group of families, each a table by type: `historic.ts` (old homes,
  churches, towers and castles), `homes.ts` (villas, villette, blocks of flats, beach clubs),
  `public.ts` (public buildings and shops) and `rural.ts` (farms, works, sheds, garages, ruins and
  building sites). A recipe names its roof's forms and covers, its walls', shutters' and door's
  colours, each a list the id draws from, a value listed twice twice as often, and its details;
  `materials.ts` holds the lists they share. The roofs' colours are orthophoto medians, the rest
  design values (`palette.ts`); bare stone takes one of three sandstones, each darker, as it is or
  lighter (`STONE`), so a borgo's walls differ.
- **Roofs** (`roofs.ts`): `roofOf` works a building's roof out once, and the drawing
  (`roof-mesh.ts`), the walls that climb to it (`piece.ts`) and `topOf`, the ridge the [see-through
  cut](#see-through-cut)'s sight line passes over, all read it.
  - A footprint that fills more than 78% of its rectangle (`fillsBox` in `footprints.ts`) and is
    under 24 m deep takes its recipe's form: hipped, two slopes between gables, one slope, or a
    peak over the walls (towers and silos). No slope rises over 0.4 m a metre.
  - One of right-angled wings (an L, a T, a U, a Z) splits into three rectangles at most
    (`wingsOf`), after the surveys' noise is dropped: edges under 0.5 m, jogs under 1 m and walls up
    to 20° off square; they leave 8% of the footprint bare at most. A wing whose whole end meets one
    as deep runs its ridge into that one's slope at the same eaves; the 24 m is each wing's. The
    wings stand a little off the outline's walls, so they close their own gables, and the walls stop
    at the eaves.
  - Any other footprint, and every one with a courtyard, is flat behind a parapet, 0.9 m tall or 15%
    of the walls. An industrial one never is: it takes a metal roof of 7° at most over any depth, or
    over an outline that is no rectangle one low slope. A ruin has no roof: its floor shows 1.5 m
    under its walls' top.
  - A shared wall carries no overhang. A ridge ends on it in a gable, so where neighbours stand
    against a house's long sides its ridge turns to run along the street, and a hip is kept for the
    open end of a row. Where a neighbour's wall is set in from the rectangle, so a roof over the whole
    of it would lie over the neighbour, the footprint splits if it can, and a metal roof follows the
    outline.
- **Slabs** (piagne) cover a share of the old houses' roofs, the metati's, the churches' and the towers'
  by place (`slabShare` in `historic.ts`), as counted on the 2023 orthophoto: 8% up to 6 km north of
  Monzone, rising to 20% at 24 km (from Aulla to Pontremoli), and 68% in the Zerasco.
- **Openings** (`facades.ts`): each type's rhythm (`RHYTHMS`) sets its storey, its windows and its
  door. A wall of 2.5 m or more that no building shares carries columns of them (`columnsOf`), the
  front's middle one over the door, which is left out where the ground outside climbs within 1.7 m of
  the eaves. The storeys count down from the eaves (`storeysOf`), so a
  house's windows stand level all round it on a slope. The wall lanterns hang between the columns,
  so the map build reads this module, and **a change to where a column stands is a rebuild**
  (`pnpm maps`; `bake.map-test.ts` fails until then). `facades.ts` imports no recipe, so a change to
  a roof's form, or to which of the palette's colours a type takes, is a reload.
- **Details** (`Details` in `materials.ts`, drawn by `details.ts`) are shapes a recipe asks for by
  name, in vertex colours in the chunk's solid mesh, on the surveyed footprint and height. They move
  no opening, so a change to one is a reload. Nothing in the sim meets them: they stand 1.1 m out of
  the walls at most.
  - Chimneys stand by the ridge of three borgo houses in four, of every tower house and, one or two,
    of a palazzo; a flat roof and an annex have none. The doors of 40% of the borgo houses and of
    every tower house, palazzo, church, tower and castle have round heads.
  - Stone stairs (`stairs.ts`) climb to a first-floor door on one borgo house in eight: 30% ask for
    them, and four in nine of those have a wall for them. The door takes a window's place, on a wall
    that is not the front, where no building stands within 0.5 m of the stairs, no road at grade runs
    under them, no lantern hangs over them and the ground does not fall away so far that they would
    climb over 1.5 m a metre; the windows behind the flight are left out.
  - A church or a chapel has a front (`church-front.ts`): a gabled wall 0.6 m over the roof behind it,
    with a rose window over an arched portal. It stands on the free gable its street runs by, else on
    the widest nave's, the western of its two ends, as churches face; under a flat roof it is a
    screen on the front. 435 of the 509 churches and 397 of the 559 chapels that are no annex have
    one; the others' ends are round apses or stand against other buildings.
    The build hangs the wall lanterns on the surveyed wall, reading no recipe, so one on a front is
    drawn hanging from the front's face (`front-lamps.ts`), its light with it: nine stood inside it.
  - A bell tower, and a tower under tiles, has a belfry (`towers.ts`): dark arches on every wall
    between two courses of stone, inside its surveyed height, and a cross. Its walls against other
    buildings have arches too, as those end far under them.
  - A castle, and a flat tower, has merlons 1.1 m wide and 1 m apart on its parapet, round its
    courtyards too, but not on a wall whose neighbour rises to within 1 m of its own.
  - A tower house has a course of corbels under its eaves (`courses.ts`), a palazzo, a town hall
    and a station a cornice there and a flat band over the ground storey, of limestone; none stands
    on a shared wall, but a cornice does where the neighbour ends 2.5 m or more under it. The band
    has no ledge: one under a texel deep caught the sun as a dotted line. A metato has its wood
    stacked by a wall.
  - `topOf` is the walls' and the roof's alone: a chimney, a merlon or a front's gable is too slim to
    hide anyone, and opens no see-through cut.
- **Fronts** (`frontage.ts`) show a building's use on its front's ground storey, by its sign
  (`TRADES` in `signs.ts`) or its recipe. The frontage is worked out before the openings are drawn,
  and the windows it stands before are left out; no column moves, so a change to one is a reload.
  - A tenant's **sign** is a board over the door, 4.2 by 1 m at most, in two colours and with no text:
    the Poste's yellow and blue, a pharmacy's white and green under a green cross, a bar's red, a
    bank's green, a hotel's dark red, a tobacconist's blue. It hangs over the door's head, or before it
    under low eaves, 1.9 m over the ground at least, and the cross shrinks with it. A post
    office has its red letter box too. 2,061 buildings carry a sign, 1,077 of them with a board: most
    of the others are a `shopfront`'s shops, which have none.
  - A shop's **windows**, 3 m wide at most, stand either side of its door, within 5 m of it, and all
    along the front of a `shopfront`. A bar's and a shop's have awnings, 1.1 m out, of one colour for
    one shop and of each shop's own in a row. A post office and a hotel keep their windows. The shop
    windows, like a portico's arches, end under the ceiling of the storey the street is on, the one
    whose floor is nearest the ground at the door, so the storey over it keeps its windows on a slope
    too, but for those behind the board.
  - A town hall, and one palazzo in five with no shop, has a **portico** along a front of 5 m or more:
    dark arches either side of the door, drawn on the wall, not cut into it.
  - A school, a hospital, a barracks and a station have a board of their own on such a front, which a
    tenant's sign does not take. Over the door (`over-door.ts`), a school and a hospital have a canopy
    on posts, 2.6 m out, a barracks a small one, a town hall a balcony, and a town hall and a barracks
    the Italian flag, 2.4 m over the ground at least. An annex has none of these.
  - Nothing in the sim meets them, so an awning hangs 1.9 m over the ground at least (its valance
    shortens on rising ground, and where that is not enough it is left out), an awning or a canopy is
    left out where any of it would hang over a road, and a canopy, a balcony or a flag where another
    building stands in its way (`room.ts`, which the outside stairs ask too).
- **Out of use** (`disused`): the shutters are shut, a shop's too, with no awning, the colours dull by
  40% toward bare stone's, and no window or sign is lit.

The recipes cost about what the one box they replaced did (2026-12-27, against main at 860b5d89, an
M5 Pro). In Node (best of 5) the chunks within 500 m of five centres take 2% longer than main's on
average at most, the slowest tenth in Sarzana's dense blocks 0.12 ms longer, with these triangles:

| Round | Chunks | Mean | 90th percentile | Triangles |
|---|---|---|---|---|
| Monzone station | 153 | 0.87 ms (main 0.92) | 1.37 ms (1.42) | 585,000 (583,000) |
| Vinca | 162 | 0.71 ms (0.73) | 1.00 ms (1.02) | 584,000 (587,000) |
| Fivizzano | 190 | 0.82 ms (0.83) | 1.44 ms (1.46) | 722,000 (713,000) |
| Sarzana | 171 | 1.48 ms (1.46) | 2.46 ms (2.34) | 979,000 (922,000) |
| Aulla | 166 | 1.23 ms (1.22) | 2.44 ms (2.42) | 739,000 (728,000) |

The start holds its budgets on the production build (headless Chrome 159, three runs each in turn
with main): the desktop's first frame 0.58–0.60 s (main 0.58–0.59) and the phone's 5.50–5.51 s
(5.47–5.51), the phone's longest task 140–149 ms (140–145), 4.995 MB before it (4.994) and the heap
129–130 MB (129–130). The recipes add 6 KB gzipped to the download, which passed 5.0 MB by 439 bytes
until the train's panels, the last user of three's `ExtrudeGeometry`, gave it up (`across` in
`src/render/atr220.ts`) and its curves and shapes left the bundle.

`pnpm playtest drive` runs its 7.9 km at 60 fps with no frame over 16.8 ms, in 10 runs of 10. Before,
one frame of 33 ms came 100.7 s in, in 8 runs of 9 (main: 4 of 7), at V8's one major garbage
collection of the drive. The drive teleports the player on foot at 40 m/s, 0.7 m a frame, and the
audio took that for walking: 45 footsteps a second, seven audio nodes each, whose clean-up was half
of a 13.9 ms pause. Someone carried along while they stand makes no step now (`CARRIED` in
`src/audio/director/people.ts`), and the pause is 8.2 ms.

The borghi's and the monuments' details cost a little more (issue #162, 2026-12-28, against main at
b2af8757, an M5 Pro). Drawing the buildings alone of the chunks within 500 m of five centres takes,
in Node (best of 8):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles |
|---|---|---|---|---|
| Monzone Alto | 0.27 ms (main 0.20) | 1.2 ms (0.8) | 1.9 ms (1.4) | 16,800 (13,700) |
| Vinca | 0.44 ms (0.28) | 1.5 ms (0.9) | 3.0 ms (1.8) | 25,700 (20,200) |
| Fivizzano | 0.27 ms (0.20) | 0.8 ms (0.7) | 1.5 ms (1.0) | 67,500 (61,700) |
| Sarzana | 0.51 ms (0.44) | 1.3 ms (1.0) | 2.4 ms (1.5) | 224,800 (217,000) |
| Pontremoli | 0.43 ms (0.34) | 1.1 ms (0.9) | 2.7 ms (1.9) | 141,300 (127,500) |

On the production build, three runs each in turn with main (headless Chrome), the heap stays 129–131
MB (129–131), the phone's first frame 5.55–5.64 s (5.52–5.62) and the desktop's 0.57–0.60 s
(0.60–0.61). The details add 4 KB gzipped to the download, 4.999 MB with them (4.995 MB).
`pnpm playtest drive` drops no frame: the slowest of three runs is 21.2 ms, the other two's 16.8 ms.

The town centres' fronts cost most where shops stand thickest (issue #163, 2026-12-29, against main at
87f39320, an M5 Pro). Drawing the buildings alone, chunk by chunk, within 500 m of five centres takes,
in Node (best of 10):

| Round | Mean a chunk | 90th percentile | Slowest | Triangles, panes too |
|---|---|---|---|---|
| Monzone Alto | 0.10 ms (main 0.10) | 0.3 ms (0.3) | 0.7 ms (0.7) | 17,000 (16,700) |
| Vinca | 0.14 ms (0.15) | 0.4 ms (0.4) | 0.8 ms (0.9) | 25,500 (25,500) |
| Fivizzano | 0.10 ms (0.08) | 0.2 ms (0.2) | 0.8 ms (0.7) | 74,600 (67,500) |
| Sarzana | 0.23 ms (0.14) | 0.6 ms (0.3) | 1.2 ms (0.8) | 257,000 (239,400) |
| Pontremoli | 0.18 ms (0.13) | 0.4 ms (0.3) | 1.1 ms (0.7) | 191,700 (168,300) |

On the production build, three runs each in turn with main at 39e04627 (headless Chrome), the heap
stays 134–135 MB (134–135) and the first frame 0.61–0.62 s (0.62–0.65); the fronts add 3 KB to the
download. `pnpm playtest drive` holds 16.8 ms in 6 runs of 6 (main: 5 of 6, one frame of 33.4 ms). A
drive through Sarzana (`--route=-14600,-6300,-13400,-5200,-14300,-4500,-12900,-6300`) holds it in 11
runs of 12 (main: 10 of 12); the others, in one stretch on a busy machine, had a frame of 116.7 ms
(main: 50 and 33.3 ms).

### Roads at grade

A road at grade is a ribbon on its road's surface, where the sim stands wheels and feet (the higher
of its profile and the terrain mesh, plus `ROAD_LIFT`: `surfaceY`), and a main road's painted
lines lie 2 cm over that ribbon as it is drawn (`roadPieces` in `src/render/lines.ts`; `strips` in
`src/render/ribbons.ts`; `drape` and `layOver` in `src/render/drape.ts`).

- **The ribbon**: a mitred section every 2 m and at each vertex, each quad two triangles through
  its corners, which alone read the surface. Where the mesh folds up between them (a ridge along a
  cell's diagonal, a node far off its neighbours), a triangle the terrain would stand more than 2
  cm over (`DRAPE_POKE`) is cut along the mesh's cell sides and south-west to north-east diagonals
  and where the profile meets the terrain, each piece on the surface (`drape`). `drape` reads the
  mesh at its nodes inside the triangle and where its sides cross a fold, where alone it folds,
  and at none when every node of the cells round it stands that little or less over the plane
  through its corners. A side the mesh stands no higher than that over stays straight, as the
  triangle across it draws it: cut along such a side too, a triangle stepped off its whole
  neighbour, 1.35 m on Cesena's trunk 23130070, and the terrain showed through the crack. 2 cm, as
  the decals' polygon offset pulls a ribbon a texel's depth toward the camera: the 1.1 cm the mesh
  stood over the SS63's ribbon at Fivizzano's junction shows at none of the game's zooms nor at 40
  texels a metre, and cut there, the ribbon drew the kink of the junction's blend as a dark crease
  across the road. A ridge where the mouth's hold behind Sarzana's service tunnel 376037643
  (`mouthClaim`, [map.md section
  7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts))
  left a node at the bore's floor beside nodes it did not hold stood 0.56 m through the footway
  1462688623. Round Lunigiana's 427 mouths (12 m, every 0.125 m) the mesh stood more than 2 cm
  through a ribbon at 21,904 points (342 m²), up to 4.03 m, and now at none. Every road at grade is
  drawn so, not those by a mouth alone: over the whole of Lunigiana, read at their corners alone,
  4,017 of the 3,249,670 ribbon triangles had a node of the mesh inside them more than 2 cm
  through (3,883 farther than 40 m from a mouth, on 1,573 roads: 109 over 0.5 m and 21 over 1 m),
  and now 1 of 3,507,996, by 2.0 cm. Where a bank stood through a road's edge the road now shows
  whole (the primary 157169406's carriageway, the tertiary 1571048637's dashes), and where the
  ground under a way's vertex is far off its neighbours the ribbon follows it: the path 1235787900,
  whose vertex 38 lies 51 m down a pit in the terrain between vertices at 1,003 and 1,017 m, now
  runs down the pit's face, as the sim walks it, where the face hid it (6.41 m through it; the
  data's: OSM maps the path across the pit).
- **The painted lines** lie on the ribbon as drawn, or on the road's surface where that stands
  higher: read at its corners alone, the ribbon stands over the surface between them where the
  terrain under one of its edges stands over the profile and under the rest does not, and a line on
  the surface sank under it. Each line triangle takes its corners 2 cm over the ribbon's triangles
  along the same segment, or over the surface, the higher, and is cut along the ribbon's triangles'
  sides where it would come within 1 cm of one (`layOver`). The surface keeps a line at a junction
  where it showed before, over another road's ribbon standing higher than this one's (round
  Fivizzano's west mouth another arm's ribbon covered the Y at 20 points of a 0.125 m lattice over
  its own ribbon alone, and covers it at 12). The ribbon hands each segment's triangles to its
  lines as it draws them (`drawnBySegment`), so a line reads no neighbouring segment, which a chunk
  draws with its far mitre unmade, and a chunk still equals its cut of a whole-map build. Read on
  the surface alone, the SS63's centre lines at its junction by the west mouth of Fivizzano's
  underpass 145347886 sank 0.13 m under their ribbon, which the corners held 3.7 m behind the mouth
  tilt across the carriageway; round the 427 mouths a line lay under its own ribbon at 5,619
  points (88 m²), up to 2.06 m, and now at none. At a junction another road's ribbon still covers
  a line where it stands higher (a line reads its own ribbon alone, as a chunk draws no other
  road's segments for it): 320 points (5.0 m²) round the mouths of the 5,860 hidden before, up to
  0.27 m (by Sarzana's 178397573's mouth, where its approach 521733181 dips toward the mouth 0.33 m
  under the tertiary 1337771220 it meets), 12 and 13 round Fivizzano's two mouths, up to 1.1 cm,
  where the arm 1509747143's ribbon, read at its corners, stands 7.8 cm over its own surface across
  the Y's centre. Over the whole map, at the centroids of the lines' triangles, another road's
  ribbon stands over 4,744 of 849,105 (0.56%, on 448 roads, up to 1.59 m), where at its corners
  alone it stood over 5,126 of 804,876 (0.64%, 504 roads, up to 1.73 m). Laid on its surface both
  ways (a ribbon cut wherever it stands more than 2 cm over its surface too), the ribbons drew 3.0
  times the decal triangles read at their corners; within a carriageway's width of a road's ends
  alone, 20.1% more (7.5% now), which left Fivizzano's Y whole but uncovered 9% of those points; so
  neither is done.
- **Cost** (2026-11-21): over Lunigiana's 14,783 roads at grade the ribbons and lines draw 4,357,165
  decal triangles, 7.5% more than read at their corners alone (4,054,610; the lines 849,169 of them,
  804,940). Built one an update in Node, the 393 chunks round Fivizzano's SS63, 376037643's mouth,
  Aulla, Sarzana and (0, 0) hold 288,929 decal triangles (280,423) and take 2.16–2.18 ms on average,
  1.24–1.28 ms at the median, 5.1–5.3 ms at p90 and 19.7–24.0 ms at worst, against 1.67–1.71,
  0.88–0.91, 3.3–3.7 and 19.6–31.7 ms on the build before (three runs each, in turn). Handing a
  segment's ribbon to its lines without a sink a quad and a sort a lookup moved none of that
  (2.12–2.18 ms on average), so it is not done. In headless Chrome (dev build, `pnpm playtest drive`
  at 40 m/s, one run each in turn) the 4,349 m from Sarzana's centre past 378473973's mouth to
  376037643's draw at 16.8 ms at p99 with two frames over 30 ms (33.4 and 83.3 ms, where the build
  before drew three: 33.4, 116.7 and 249.9 ms) and 246 MB of heap at the end as before, and the
  1,206 m over Fivizzano's SS63 junction none over 16.8 ms (239 MB, 238 before); `pnpm playtest
  heap` standing at 376037643's mouth reads a first frame at 0.64 s and 228 MB (0.71 s and 230 MB
  before).

### Road tunnels

Every road in a tunnel is drawn as the sim drives it, at its tunnel's floor, with dark walls through
the hill and a portal at each mouth the hill stands over, or an underpass's head wall where the bank
is too low for a portal (`src/render/bores.ts`, `src/render/portals.ts`); a building passage gets
only its road, under its house. Where each mouth is and what stands there is decided by
`src/render/mouths/`, which the map build runs and render draws from, with no drawing of its own.

- **The road**: `roadPieces` draws a road in a tunnel's ribbons and painted lines as a deck's, on
  its profile and `ROAD_LIFT` (`surfaceY` with `lifted`), where `groundZ` stands wheels and feet,
  never on the hill over it, and the terrain hides them by depth. A ribbon builds one mitred section
  a vertex, both its corners at the vertex's height; where a bend's mitre skews a section on a
  sloping line, its corners sit ahead of and behind the vertex, and a whole quad's two triangles
  tilt off the profile along the centreline by about g · s · d / (L + d) (the slope g, s from the
  vertex, the skew d, the quad's length L), whichever diagonal. So a ribbon that holds its road's
  profile, a tunnel's or a deck's (`profile` in `src/render/ribbons.ts`), draws each quad as two
  halves meeting on its own line, an edge they share, which holds the profile exactly; water is
  drawn whole, and at-grade ribbons whole but where the terrain would stand through them ([Roads at
  grade](#roads-at-grade)). Drawn whole, Giucano's path 1335936010, 48% through a 60° turn,
  lay 10.3 cm off its floor, two of Lunigiana's bridges (1062529400, 232588086) 2.75 cm and Cesena's
  tunnel 166880971 5.2 cm. Lunigiana's 59 roads in tunnels (1,186 m) draw 3,012 decal triangles and
  its bridges 18,640, Cesena's 64 (5,264 m) 20,344 and 21,780, twice what whole quads drew; the
  halves add 0.66% to Lunigiana's road decal triangles (1,640,208 to 1,651,034) and 5.3% to Cesena's
  (400,770 to 421,832).
- **The bore** (`borePiece`, the road's second piece, where a bridge's is its deck): a dark wall
  (`tunnelDark`, in the chunk's buried mesh: the solid's material, casting no shadow, as the terrain
  over it casts none; in the solid mesh a low sun threw a wall's shadow through the hill onto lit
  ground past it) along each side of its cross-section (`boreOf`: the carriageway and 1 m each
  side), from 0.3 m under the road up to the springing (OSM's `maxheight`, 4 m untagged, and 0.5 m),
  or 0.25 m under the terrain over it where that is lower. Each segment's wall is cut at most every
  2 m and wherever its line crosses a fold of the terrain mesh (a 4 m cell's side or its south-west
  to north-east diagonal, `foldsAlong`), its top meets the springing or it runs out under the
  ground, so between two cuts the ground over it is straight and its top runs straight 0.25 m under
  it: a wall never stands out of the hill, between its corners as at them (cut every 2 m alone, a
  top crossed folds between its ends and stood up to 0.59 m out of the grass). It reaches on to
  where the hill meets the floor, and none stands where the ground over a road under a bridge is
  lower still. No roof and no lamps. In the bore, and from two to three seconds before its mouth,
  the see-through cut opens over it and takes everything over its floor between its mouths, so it
  shows the road, the cars on it and its walls' stubs on the hill's rock
  ([See-through cut](#see-through-cut)). A building passage (`passage`, OSM's
  `tunnel=building_passage`) has no bore: its house hides its road, and the cut shows it
  (`tunnels.map-test.ts` counts the bores and their triangles). The walls follow the ground over a
  bore's sides, so a change to the terrain by its mouths changes them. The cars meet them: the map
  build stands a bore wall on the floor's level wherever one is drawn over the floor, and the floor
  reaches 0.8 m past it
  ([map.md](map.md#10-collision-walls-wallsts-parapetsts-bore-wallsts-deck-wallsts), issue #265).
- **Portals**: at each road tunnel mouth (`MAP.derived.mouths`, which the build bakes:
  [map.md](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts))
  with a portal, the railway's shape round the bore
  (`portalRound`): the mouth as wide as the bore, its arch springing at the springing and
  rising half the bore's half width over it in three steps, the face wall 2.6 m past the mouth's
  sides and 1.7 m over its crown with its cornice, and the lined throat 0.8 m past and 0.4 m over;
  the railway's single-track portal is the same shape round a 2.4 m half width springing at 4.6 m,
  and a double track's as much wider as its tracks lie apart
  ([Track and stations](#track-and-stations)).
  The mouth is open (the user's choice, 2026-12-20, on PR #267): the face wall and the throat stand
  round it, so the road is seen running in under the throat's lining and a car going in with it.
  The throat's sill falls into the hill with its floor: one plane from 0.3 m under the floor at the
  mouth, at the least grade that keeps it under the floor all along (`measured`'s `fall`, read
  every metre off the bore's floor or the tracks' rail heads). Level, it covered a
  road or a track that falls into the hill; where a floor rises the sill stays level, and so does
  the lining's arch either way.
  At the throat's far end the dark stands only over the bore's walls (the arch's steps over its
  springing, over the floor there), where nothing else is drawn under the hill, and the road runs on between the walls
  under it; a head wall's opening, no higher than the walls, has none unless its floor falls. The terrain inside a throat
  is not drawn (`render/throats`, the terrain's `CLIP_THROATS`): the map's ground over a tunnel's
  first metres stands lower than the throat's top (why the throat is there), and its surface would
  run through the throat over the road. A portal records its throat when it is drawn, its length
  read off the ground; the terrain (and the ground cover laid on it, drawn as the terrain) is
  clipped from the throat's sill at its lowest to its top, so where the hill falls away
  under a throat its ground still shows. The 16 throats nearest the camera's focus are clipped
  among those in sight (their face within twice the view's reach, the ground foreshortened from 30°
  up, and a throat's 41 m past it), picked again once the focus moves 8 m, the view's reach changes
  or a portal is drawn; the terrain's fragments loop only over those, often none. The mouth's sides
  stand 3 cm inside its arch's steps, in front of the bore's walls on the first step's plane, which
  flickered through the lining. Against the commit before (2026-12-20, production builds on one
  loaded machine, 7 alternating runs each): the phone's first frame 6.30–6.56 s (median 6.39)
  against 6.23–6.55 s (6.35), its longest task 266–313 ms against 260–298 ms, 4.941 MB before
  it against 4.927, heap 130–131 MB against 129–130; on the desktop by the Galleria Albiano's
  mouths 60 fps, p95 16.7–16.8 ms on both.
  It is concrete (`plasterGrey`, a `limestone` cornice) on the main, provincial and unclassified
  roads and old stone on the rest, as their bridges (`bridgeHex`). A portal stands where the ground
  over its tunnel rises, somewhere along it, as high over the road as the springing and the face
  wall (`leastCover`: 6.2 m untagged); under a lower hill than its arch needs (an underpass through
  an embankment) the arch rises only as far as leaves its face wall under that ground (the east
  mouth of the 16 m underpass under the SS63, OSM 145347886: its crown 5.41 m, the railway's
  proportions giving 6.25 m). The throat runs in from 3 m, a metre at a time, until the hill stands
  0.5 m over its top, at most 40 m and never past the tunnel's middle, all baked: the SR445's 12 and
  13 m, the 196 m track's south mouth 6 m and its north mouth 40 m, where the ground over the first
  50 m of the tunnel stands 2.7 m over the track at most, so its throat stands out of the slope as a
  lined gallery.
- **Clear of the roads round it**: no part of a portal stands on another road. The build tests its
  footprint (the face wall under its cornice, which stands 0.2 m proud of it all round, and the
  throat; `clearance` in `src/render/mouths/clear.ts`) against every road's carriageway but those of
  its own tunnel, and the track's bed (2.1 m either side), at points every 0.25 m along them, from
  the portal's foot to its top, but where a road carrying on out of the mouth fills the arch (the
  bore's width). A throat stops short of a road over it; a portal whose face wall would stand on one
  (its mouth at a junction, or a road crossing just in front of the hill) stands back into its
  tunnel along its line a metre at a time (`back`), facing out along it, at most 40 m and short of
  the tunnel's middle, and with no spot clear a head wall is tried. On Lunigiana the 87 m path under
  the line at Equi Terme stands back 7 m from the tertiary road its south mouth opens onto (whose
  face wall stood 7 m over it) and 1 m from its own steep approach at the north mouth, whose throat
  stops at 3 m, short of the track over it (40 m before); the west mouth of a 16 m underpass under
  the SS63 (OSM 145347886), where the SS63 passes over lower than a portal's top, gets a head wall.
  On Cesena Via Spadolini's two mouths, whose portals would stand on its cycle path's own tunnel 7 m
  beside it, get head walls; the Secante's west throat stops at 6 m, short of Via Santa Rita da
  Cascia (33 m before).
- **Head walls** (the user's answer to PR #97's second open question): where no portal stands, under
  a lower bank, an underpass's head wall: the portal's pieces (`portalPiece`) in a shape of its own
  (`headWall`), a plain face wall 1 m past the bore's sides over a flat-lintelled opening as wide as
  the bore and as high as its clear height (OSM's `maxheight`, 4 m untagged), a 0.5 m lintel over it
  (the bore's headroom, so it reaches where a portal's arch would spring) under a coping (the
  portals' cornice, 0.3 m), and its throat behind it, lined round the opening as a portal's (0.8 m
  past its sides, 0.4 m over it), coloured as the portals (`bridgeHex`). One stands where the ground
  over its end of the tunnel (its road's line, run on along the roads of its tunnel that go on from
  it, 40 m in, short of the middle) rises as high over the road's surface as its coping and the 0.25
  m the bore's walls keep under the terrain (`leastWall`: 5.05 m untagged): an opening of the clear
  height, the lintel and coping over it, never standing out of its bank. It stands clear of the
  other roads and the track as a portal does (`clearance`, above), and its throat runs in from 3 m,
  a metre at a time, until the hill stands that high over the road, and must get there short of any
  road in its way and of the tunnel's middle, so its top always stands under the bank it meets; it
  never stands back (in a bank lower than a portal's, its road would run under the ground in front
  of it). Lunigiana's include Pieve San Lorenzo's 29 m underpass under the station, at its south
  mouth, in old stone under Via della Stazione (its coping 1 m under that road's surface). Cesena
  has 4: Via Spadolini's two (concrete, their throats 10 and 11 m, the bank 5.10 and 5.13 m), the
  Sottopasso Cervese's east mouth, buried before its approach cut it, and, since issue #20, the car
  park ramp 68296970's north mouth, 6 m under the access road since the ramp keeps its clearance
  under Via Piazzale Sanguinetti (`tunnels-cesena.map-test.ts`). The L has none, the coast 1. The
  shape is the user's answers to issue #111: the flat lintel stays on old stone too (a segmental
  arch rising 0.5 m read as 1–2 texels of step at Pieve San Lorenzo and lifted its coping under Via
  della Stazione's deck; rising 1 m it opened the mouth), the 0.5 m lintel stays (a thinner one
  opened no mouth on any region), the box may run in up to 40 m (capped at 8 m, Via Spadolini's two
  would open onto a bare cutting), and a head wall never stands back (allowed to, the cycle path
  beside Via Spadolini got walls 9 and 10 m in, with 3.05 and 3.30 m of ground over the path in
  front of them and nothing leading into them).
- **Open mouths**: at the rest, for one reason the tunnels map tests find again by geometry
  (`whyOpen` in `src/render/mouths/__tests__/mouth-checks.ts`): the ground at the mouth itself
  already stands the bore's clear height (4 m untagged) over the road's surface, buried (its ramp is
  not in the map's ground, so a face there would stand inside the ground, seen only through the
  see-through cut; the user's answer to issue #111's fifth question, for portals and head walls
  alike: Vezzano Ligure station's stair stubs 1419380924 and 1419380925 are buried under the stairs
  over them); a house stands over the way within the mouth's end of the tunnel at its level, the
  ground under its lowest corner (`z0`) less than the bore's clear height over the road (a covered
  way, which the house hides as it hides a building passage: Cesena's arcades and covered ways, and
  Via Gioco di Sopra's west mouth at Gragnola, where OSM draws the tunnel 4.5 m north of the road,
  through the garage beside it: [map.md](map.md#known-data-limitations); a house on the hill over a
  bore keeps its mouth's portal);
  the ground over that end never rises to `leastWall` (a road under a rail bridge, whose deck stands
  over the lowered ground, or under a cover the map's ground does not hold: Via S. Nicola's 19 m in
  Gragnola, and Pieve San Lorenzo's north mouth, which runs under the rail decks, the ground over
  its end 4.83 m at most); or no room for either (another road or the track in the way of the wall
  or its throat: Cesena's cycle path beside Via Spadolini, where a service road on its bank, 3.2–3.4
  m over its floor about 7 m in, stops each throat at 4 m, short of the bank, and the A15's twin
  bores at Barbarasco, each face standing on the other carriageway). A path's or steps' tunnel
  meets the ways at grade at its ends on their level, and where OSM maps its ramp inside the
  tunnel, the ramp dips in the bore from the mouth: Cesena's Sottopasso del Mare between two ends
  of Via del Mare, and the Sottopasso Ravennate from Subborgo Federico Comandini, each under the
  rail. Their mouths open under too low a bank or for want of room (issue #127: held at the rail's
  clearance where a road at grade set their level, those ends stood 5.4–5.8 m under that road,
  buried, and the bore stepped down at the node it shares with it). Each region's tunnels map test
  (`tunnels.map-test.ts` and its regions' twins) pins how many mouths have each. Before
  Sarzana's part, which brought 304 mouths (issue #20), Lunigiana's 123: 24 portals, 3 head walls,
  96 open (none buried, 27 under a house, 63 under too low a bank, 6 for want of room). Before
  Aulla's part, and the paths' approaches that cut some of Cesena's (issue #19), Lunigiana's 56: 12
  portals, 2 head walls, 42 open (none buried, 14 under a house, 28 under too low a bank), and
  Cesena's 77: 6, 2, 69 (7, 47, 13, 2). Fosdinovo's part brought 24 tunnels, all its villages'
  covered passages and footways (in Giucano, Pulica, Fosdinovo, Bardine, Castelpoggio, Caniparola,
  Ponzanello, Canova and Ceserano): 9 building passages and 28 open mouths, 13 under a house and 15
  under too low a bank, as the ground the map holds stands at most 2.21 m over any of their floors
  (every 0.5 m along them, in Fosdinovo's 1503940160; 1.95 m while each road was cored at its
  chain's widest piece), short of an untagged head wall's 5.05 m (`leastWall`). Before the head
  walls Lunigiana had 16 open of its 28 mouths then, Cesena 68, the L 9.
- **Why baked**: a mouth is an end no other road in a tunnel goes on from or runs through (a way
  ending where another runs on through the bore is a junction inside it, as Aulla station's ramps
  1408285960 and 1408285964 meet its underpass 1387000572), and the road that would
  can lie in a tile that does not hold the mouth's own piece (the far end of a 196 m tunnel), so a
  mouth found tile by tile would depend on which tile came in first, and a chunk build would stop
  matching a whole-map build; whether a portal or a head wall stands clear reads every road round
  it too, and whether a house stands over the way the buildings round it. Baked like the lamps,
  each portal and head wall is a global one-point piece where it stands, after the railway's,
  reading only the terrain under its face wall's ends (within 10 m; `REACH` is 50); a bore reads
  the terrain along its own segments. Lunigiana's 12 portals are 504 solid triangles and its 2 head
  walls 76, Cesena's 6 portals 252 and its 2 head walls 76 (42 a portal, 38 a head wall).
- **Measured** (2026-11-06, Node and headless Chrome on an M-series Mac under other work, dev
  build, `?seed=7`): the chunks within 200 m of the SR445's tunnel build in 0.66–0.68 ms each on
  average (44 chunks, the median of five builds, two runs), those by Monzone station 0.59–0.60 ms
  (46); standing by its east mouth (the bot's heap mode, now `pnpm perf --at=-2228,4365`, two runs) the first frame
  came at 0.47–0.73 s, the slowest frame was 16.8 ms and the heap after GC 151 MB, and a 40 m/s
  drive through it (`pnpm playtest drive --route=-2185,4334,…,-2453,4487`, 309 m along the SR445)
  had no frame over 16.8 ms, at most 4 tiles in memory and 157 MB at its end. By Pieve San
  Lorenzo's head wall (`--at=5039,3598`, 2026-11-07, two runs) the first frame came at 0.43–0.45 s,
  the slowest frame was 16.8 ms and the heap after GC 156 MB; the 15 chunks whose square comes
  within 200 m of it build in 1.00–1.04 ms each in Node (the World's own build, the median of five
  builds of them all, two runs), 0.99–1.02 ms with the head wall left out, against 1.04–1.06 ms for
  the 14 so near Monzone station and 0.58–0.59 ms for the 22 so near the SR445's tunnel, counted
  the same way that day.
- **Limits**: inside a rail tunnel's throat the train is hidden behind its lining from a view that
  does not look into its mouth, since the cut opens there only where the terrain, a building or a
  tree hides the player; through the mouth it is seen as far as the dark at the throat's end. A
  road tunnel's cut opens over its throat before the car goes in
  ([See-through cut](#see-through-cut)). Past the 16 throats in sight nearest the focus the terrain
  is drawn
  in a throat again: a 17th mouth in view shows the hill in its arch. Where a road's bore bends
  inside the throat its walls, which follow the road, cross the lining. At the A15's twin bores
  (3 pairs, their mouths 13.8–14.4 m apart) the end of one portal's face wall stands 0.35–0.77 m
  inside the other's mouth, over its shoulder: the bake places each clear of the other's road, not
  of its mouth. Through the cut the bore's
  road lies in the sun as the road outside, the hill and its walls casting no shadow on it (before
  the walls left the solid mesh, the sun-side wall shaded part of it; by the SR445, whose hill is
  gentler than the shadows' 20° floor, that was all their shadows reached, 2026-11-06). The bore's road gets the
  snow and the wet of the road outside, as the sim's grip does ([weather.md](weather.md)). Between
  a mouth and a portal stood back from it the road runs on as the map's ground lets it, so where
  the hill already stands over the floor there it is hidden (the 87 m path's north mouth lies
  1.6 m under the terrain). A mouth open for want of room shows its road running into the bank
  (Cesena's cycle path beside Via Spadolini, 2 mouths). A head wall's throat runs in until the bank
  stands over the wall, so where the bank rises some metres in, its roof shows above the ground
  in between (Via Spadolini's south throat, 10 m, over the cutting it starts in), as a portal's throat
  does on a low slope. A head wall under ground the map holds at the mouth (Cesena's two path
  underpasses, whose ramps it does not hold) shows only through the cut.

### Lifts

The aerialways of the Zum Zeri ski area (`MAP.lifts`, built in `src/tools/lifts.ts`,
[map.md](map.md#3-features-featurests)) are static: ropes on masts with a station at each end (a
mast where the lift's `stations` flag is off, because a building stands there, so the ropes end on
something), no chairs, and a magic carpet a belt on the ground. `liftPieces`
(`src/render/lifts.ts`) makes one global piece for each, last in `globalPieces` (`pieces.ts`, after
the stations' pieces; the tiles' lamps draw after every global piece), so a chunk draws it in the
whole map's order with the very triangles a whole-map build sends it. A span's primitives go in the
chunk that holds their middle: a rope is cut into beams of at most 12 m (`SUB`), and the mast and
the station at a span's start belong to that span alone, so none is drawn twice (`lifts.test.ts`
cuts a lift into chunks and counts the triangles). A piece reads the ground only at its pylons, or
along a carpet's belt, inside its segments' box + 50 m, and only when a chunk draws it; a rope more
than 50 m over a chunk's terrain (`HEADROOM` in `chunks.ts`) would appear late, which the Zum Zeri
spans do not reach. The masts and stations go in the solid layer through
`solidMaterial`, with its weather variant and stand-in, and the ropes in the buried one
(`sink.buried`), the same material that casts no shadow: a rope is 0.16 m thick, about a texel on
foot, so it draws as a line, and the shadow map's texel is 0.3 m at its widest (Shadows Normal;
0.15 m at Sharp), where a rope's shadow would flicker. So lifts add no mesh kind, material, program or light, and nothing glows at
night ([Render standard](standards/render.md): the crisp texel look stays). The see-through cut and
the sightline ignore masts and stations. The line keeps a tree-free corridor
(`LIFT_CUT_WIDTHS`: 13 m under a ropeway, 6 m under a tow or carpet), so no tree grows under a
rope. A rope reads as a dark line 1 px wide at
the game's zooms, 5 to 8, and breaks into dashes at zoom 3 and under, outside what the game shows.
`lifts.map-test.ts` demands every rope stand at least 2 m over the ground under it on the shipped
map, so no rope dips under a crest. The chunk build times near the lifts were not measured.

### Track and stations

The railway's static parts are chunk pieces like the roads: the track and the crossings' fixed
parts (`src/render/rail.ts`), tunnel portals (`portals.ts`), platforms (`platforms.ts`) and the
stations' furniture and lamps (`stations.ts`), all in the solid, decal and glow layers, so they add
no kind of mesh, material or program (5 of the 106 chunks the line runs through gain a solid mesh,
for the ballast bed or a portal: a draw call and a shadow cast each); only the moving parts are host
nodes ([Trains and crossings](#trains-and-crossings)).

- **Drawn widths are reading widths.** The camera draws 5 texels/m above 16 m/s, where a driven
  train lives, and ground lengths along the screen's vertical shrink by sin 30° = 0.5. A real
  sleeper every 0.6 m would be 1.5 texels a period there, under the 2 a pattern needs, and crawl in
  a moiré as the zoom eases; a real 0.07 m rail head would flicker, and at 0.18 m, 0.9 texel, the
  rails broke into dashes that crawled from frame to frame. So the sleepers are 0.6 m every 1.2 m
  (3 texels a period) and the rails 0.24 m wide (1.2 texels), both decals, the sleepers prestressed
  concrete (wooden on a siding) at 0.07 m and the rails at the rail head (`RAIL_LIFT`, 0.12 m over
  the bed's profile, where the sim's trains ride). A dashed ribbon is cut where each dash starts
  and ends (`ribbon` in `src/render/ribbons.ts`), so every sleeper is exactly 0.6 m: with even
  steps alone they ran 0.3–0.9 m.
- **The ballast bed** is 3D: a top 3.2 m wide 0.02 m over the profile and shoulders sloping to
  2.1 m out, down to the terrain where the line runs on a bank (to a near-vertical face where it
  falls away, as beside the Caldanella road). Its top stands 0.15 m or less over the terrain on
  90 % of the line at grade, because the sim's ground has no track: someone walking over it keeps
  their feet in sight. On a bridge the deck stays, the ballast a flat strip on it. Every `MAP.rail`
  piece is drawn this way, loops and sidings included; tunnels are not.
- **Past the terminals** (`src/render/drawn-runs.ts`): the track runs on over each line's drawn run
  (`DRAWN_RUN`, 192 m), drawn from `LINES` as its trains ride it (the map's track on beyond the
  terminal, straight on past where that ends, [The service](gameplay.md#the-service)), in stretches
  of one level at the bed under the rail head. The first stretch, on its terminal piece's level,
  carries that piece's own polyline on, so their strips meet mitred; a bridge or a bore on beyond
  is a piece of its own, and a terminal two lines share is drawn once. Before, only a terminal on
  the map's bounds had track past it, run straight across the apron as a road is
  (`throughApron`), so none was drawn past Rometta's, on Fivizzano's west edge since Fosdinovo's
  part grew the box, where the trains ran on straight and level, 16.75 m under the hill 192 m past
  it. `checkDrawnRuns` (`rail-checks.ts`) finds both rails drawn every metre of every drawn run out
  of a tunnel, at the rail head within the bounds, on every line's drawn run past a terminal but
  where it lies in its bore beyond the play area (portals stand at `MAP.rail`'s mouths alone).
- **Buffer stops** (`src/render/buffers.ts`, issue #19): at the end of every line that ends at a
  terminus inside the map (`bufferStops`: today Aulla Lunigiana's track 4, the Lucca–Aulla line's),
  a chunk piece drawn with the track: a beam of rail steel across the track at the height of a
  train's buffers (`BUFFER.beam`, 1.065 m over the rail head, 3 m wide, wider than a train), on two
  posts standing on the rails, and a red board over it facing the train coming in, the stop signal
  a terminus track ends at. It reads no ground, standing on the line's own profile, and its face is
  where the sim's driven train stops dead (`buffersOf` in `src/sim/rail/collisions.ts`).
  `src/render/__tests__/buffers.test.ts` checks it.
- **Level crossings** (`MAP.railway.crossings`): nothing 3D stands in a box, its road's
  carriageway (the bed stops a metre short of it), since the road ribbon floats 0.06–0.16 m over
  its profile and hides decal rails. Over the road, the box's piece lays a 2.6 m concrete panel
  under each track and two polished rails, 2 and 3 cm over the road ribbon drawn there (the
  nearby roads' own triangles, drawn again for the box by `surfaceNear` in `ribbons.ts`: the
  sim's `drawnZ` sat up to 11 cm under them at Via Castel dell'Aquila), and per approach a 0.5 m
  white stop line across its lane at the sim's stop line. The ribbons it lies over are the road and
  river pieces of the tiles round its point (every one within the tiles' 32 m halo of it, more than
  the 16 m it looks round, `BOX_REACH`), which come with the tiles, so the piece is global but
  works out its `reads` box (the ground under those ribbons, from `surfaceReads`, which picks the
  pieces as `surfaceNear` does) when first asked, once its chunk's base tiles are in, and its parts
  on its first draw; both are kept for the piece's life, the world's, and copied, however the tiles
  come and go. The stop lines and the road's half width come from `BOXES` (`track-index.ts`), the
  road line the global file keeps beside each box (`MAP.derived.crossings`) and the road's width in
  `MAP.roads`. A road's centre dashes, as high over it as the panels, stop under them
  (`underPanel` in `src/render/track-index.ts`): in a box, within
  half a panel and a metre of a track centreline (at three tertiary crossings they cut through the
  panels and broke their rails). Beside each arm (render/crossings)
  stand its white barrier housing (the TD96/2's 0.6 m box) on the traffic's side of the arm's
  plane, the arm hinged on its face, the road light's black back plate between the arm and the
  lens with a hood over it, on a grey pole, and one grey equipment cabinet per box; all 1.59 m or
  more off every track centreline. A foot crossing, and a box over track no line runs (a yard's siding
  or loop alone: the record names no line), gets the panel and rails only.
- **Tunnel portals**, at each end of a tunnel piece that no other tunnel piece carries on and that
  is not within 0.5 m of the play area's edge, where the line runs on past it (`outlineDistance`;
  8 on this map): a stone face wall 10 m wide and 7.5 m over the rail head with a cornice, the
  open mouth of a single-track tunnel (4.8 m wide, an arch in three steps to 5.8 m) in its face
  (`railPortal`, through `portalRound`, which shapes the road tunnels' portals too:
  [Road tunnels](#road-tunnels)), and behind it a lined throat 6.4 m wide and 6.2 m tall that runs
  into the hill until the hill
  stands over its centreline (3–40 m): the map's ground over the first 5–15 m of a tunnel is too
  low to hide a train. Through the mouth the track is seen running in under the lining, and a
  train going in, as far as the dark across the whole mouth at the throat's far end: a tunnel's
  track is drawn 41 m in from each of its mouths, as far as a throat can run (`inMouths`, at most
  half the piece where both its ends are mouths), on its profile, and nowhere else in it; the
  terrain inside the throat is not drawn, as at a road's.
  Where the hill falls away across the throat it still shows: at the 271 m tunnel's east mouth
  (s 5575) the cover over the rail head every 4 m in from the mouth is −0.7, −1.6, 0.3, 4.7 and
  6.9 m against the throat's 6.2 m, so seen from the opposite quarter its downhill side stands out
  of the slope as a dark block about 16 m long; the home view's hill hides it. Ending the throat
  where its downhill side's cover reaches its height, or the tunnel piece where the cover reaches
  about 4.5 m in the map, would hide it. The map holds a double track's tunnel as two, their
  mouths 3–7 m apart, where each single-track portal's face wall would stand in front of the
  other's mouth: mouths heading the same way (within 25°) nearer than 7.4 m across and along
  (`SIDE_BY_SIDE`, a face wall's half width and a mouth's) stand in one portal (`standing`), its
  face wall on the outermost mouth's line, its mouth widened by the spread of their centrelines
  (springing as high, its crown as much higher as half the widening), its floor the lowest rail
  head. In Lunigiana 96 mouths stand in 60 portals, 32 of them round two tracks or more (spread
  3–12.5 m).
- **Platforms** (`MAP.railway.platforms`): each ring (holes included, from the copy of its area the
  global file keeps, `MAP.derived.platforms`, so no tile is read) is triangulated, then cut
  into strips every 2 m along the platform's axis, each corner at the map's platform top over it
  (the rail head beside it + 0.25 m, the ground the sim stands people on), so the top follows the
  rail profile within 2 cm (Monzone's rises 0.5 m along it; a flat slab was up to that wrong at one
  end). Cut points are computed from each edge's ends in a fixed order, so neighbouring triangles
  share them exactly (no cracks). A concrete kerb runs down to the ground under every edge, and on
  a platform (not a rail-level walkway) a 0.2 m yellow line lies 0.45–0.65 m in from the edges
  beside running track or a loop: only along an edge piece whose two ends both lie by such track
  (since issue #19). A platform is built whole on its first draw (it reads the ground
  under its whole rim) and kept, and each triangle goes into the chunk of its middle.
- **Name boards**: one per platform people wait on, RFI blue with a white rim, as long as the
  station's name (0.16 m a character, 2–6 m), its words as white bars on both faces (lettering does
  not read at this pixel size), on two posts 1.8 m back from the track-side edge near the platform's
  middle, 2.1–2.6 m up. The track-side edge is found along the normal from the platform's axis (the
  line its top follows), within 25 m of it (`EDGE_REACH` in `src/render/stations.ts`), across a
  station's other tracks: Santo Stefano di Magra's platform by its loop stands 17–20 m from that
  line, and got neither board nor lamps while the search stopped at 15 m. The platform's side of
  its axis is where it first lies out from it at that point (a long platform on the outside of a bend
  has the middle of its rim across the axis: Pontremoli's 307 m platform, 5.9 m wide beside a line
  that bows 20 m, got neither board nor lamps), and a board stands no more than half the platform's
  width back from the edge, so Villafranca-Bagnone's west strip (329 m², 1.15 m wide on average)
  has one.
- **Canopies** come from the map alone: a station's building (the first `station` building of
  its name, which the global file keeps a copy of: `MAP.derived.stations`) gets a flat grey metal
  canopy like Gragnola's along its wall facing the track where a
  platform or walkway runs along that wall (its rim, holes left out, covers 80 % of the strip
  0.5–2.5 m out from the wall: a platform wrapping round its building has the eaves' footprint as
  a hole), along the whole wall, 4.5 m deep and 3.4 m up on posts (the roof's height read in its
  first draw), keeping 1.95 m off the nearest
  track centreline (a train's half width, 1.44 m, and a margin). On this map that is Gragnola's,
  Minucciano-Pieve-Casola's, Fivizzano-Gassano's, Fivizzano-Rometta-Soliera's and, since Sarzana's
  part, Vezzano Ligure's, a platform running along its building; Santo Stefano di Magra's and
  Sarzana's platforms run along none of theirs, and Aulla Lunigiana's on the map stop north of its
  building, where the 24C60 survey ends, so they have none (`stations.map-test.ts`). Monzone's
  real canopy, a small green one over the door of a wall with grass between it and the platform,
  is not drawn: the CTR maps canopies (code 0208, 653 over the sheets, one 7.5 m
  from Monzone's building), but the map keeps no canopy yet (`ctr.ts`).
- **Platform lamps** (`platformLamps`): a grey pole every 18 m along each platform people wait on, 1
  m in from its track-side edge (as far in as 0.3 m from its far side on a platform under 1.3 m
  wide, and none under 1.0 m: the bracket would hang the lantern into a train's width;
  Villafranca-Bagnone's west strip is 1.15 m wide on average), clear of its name board and 1.5 m
  from a canopy, the lantern 4 m over the top on the same 0.6 m bracket as a wall lamp, reaching
  toward the track. A pole that would stand past the platform's end, or where it is too narrow (the
  rim of a platform a stair cut short, or one that bends away from its axis: Luni's, whose third
  pole fell off it, leaving one) moves in toward the platform's middle to its first place on it,
  unless another stands within 9 m. They join the street lamps (`bakeLamps`, each in the tile that
  holds it), so the glow and the lamp field read one list.
- **Near the chunk only.** A chunk's tests ask only what is near them: the boxes are bucketed by
  their reach (`boxAt`) and the track's segments in a grid (`trackNear`, which the platforms'
  track-side edges, the stations' walls and the crossings' panels read too), both in
  `src/render/track-index.ts`. Each rail chunk's build is measured in Node (median of 15 builds, on
  lucido alone on 2026-10-29, its chunks counted from lucido's own corner): 0.84 ms on average,
  1.38 ms at p90 and 2.17 ms at worst (chunk 3623); with 300 more crossings far off the map 0.87,
  1.36 and 2.22 ms, where scanning every box took 1.52, 2.69 and 4.72 ms, past `STREAM_BUDGET_MS`
  (4).
- **Cost** (lucido alone, 2026-10-29; not measured again as Fivizzano's line and stations joined):
  76 chunks hold railway, 1,240 triangles a chunk at the median, 2,216 at p90 and 5,539 at
  the worst (Gragnola's two tracks, platforms and canopy; a chunk's terrain is 2,048); 35,098 solid
  and 66,562 decal triangles over the map, against about 4,000 and 48,300 for the flat ribbons and
  slabs before. The platforms' and crossings' geometry is built on its chunk's first build, since
  `new World` reads no tile: in Node the 5 crossings' fixed parts take 7.7 ms in all, at most 2.8 ms
  for one, and the 6 platforms and canopies 11.6 ms, at most 5.1 ms for one, which can take that
  chunk's frame past `STREAM_BUDGET_MS` once a page; copied again they take 0.2 and 1.0 ms in all.
  Before the tiles, when `new World` built them (245–251 ms, 225–237 without them), 785 chunk builds
  swept along the line and through Monzone after the spawn view took 0.47–0.49 ms on average
  (0.43–0.44 without the platforms and crossings), 0.94–1.03 ms at p90 (0.93–0.96) and 4.5–8.6 ms at
  worst (4.1–7.4, garbage collection), over five runs. In headless Chrome (M4 Pro, 1280×720, dev
  server, seed 7, a clear noon) a 40 m/s sweep over the stations and crossings builds 132 chunks in
  0.79–0.84 ms on average and 2.9–3.9 ms at worst (0.74–0.81 and 3.1–4.2 ms before), at 60 fps with
  no frame over 16.8 ms; "Press any key" at 0.76–0.85 s (0.82–0.99 s), the JS heap after GC
  229.6–229.8 MB after the sweep (225.6–226.2 MB), and a frame at Monzone's platforms 58–59 draw
  calls and 60,437 triangles (56–57 and 53,215 before), still 19 programs.

### Trains and crossings

Trains are actors with a node per car, and each level crossing's barriers and lights are host
nodes set from the sim's cycle; both draw with materials compiled before the first frame.

- **Trains** (`src/render/train.ts`): a `TrainNode` is a group of `TrainCar`s (each an `ActorNode`:
  a body and a lazily built x-ray box) from the active cab back, placed by `PlaceTrains` (above)
  while the group itself stays at the origin, so three culls each car on its own. A model's cars
  come from its livery (`LIVERIES`, a `Record<TrainModel, …>`): a cab car (its cab at +X) and a
  middle car, built from each car's length, a cab's head and tail lamps, and the head lamps'
  height. Car 0 and the last car are cab cars, the last one's body turned about, so a train drawn
  with its cab facing either way along the same stretch is the same three cars. Bodies and lamps
  are merged once per model and car and never freed; `TrainNode.dispose()` frees only the cars'
  x-ray boxes.
- **The ATR 220 in DPR livery** (`src/render/atr220.ts`, the colours `dpr*` in `palette.ts`): three
  cars of 19.5, 16.5 and 19.5 m, 2.88 m wide; silver sides with a dark window band from 1.5 to
  2.45 m, the blue cantrail band and roof, the cab's front raked back 1.6 m at the roof (a red band
  under the windscreen, the glass and the dark dome in the middle, the blue hood wrapping either
  side and sweeping down over the cab's flank round its side window), a yellow swoosh over a blue
  one rising from each end car's door to the nose, a yellow line over a blue one along the rest of
  the low floor, lime doors (one a side a car), the roof's air-conditioning unit, cooler and
  exhaust stack, and the dark bogies, power pack and gangway bellows. Each body stops 0.35 m short
  of its Jacobs joint, where a dark bellows fills the gap, and rides 1 m up over the Jacobs bogies,
  0.85 m over the powered bogie under each cab and 0.45 m along the low floor. The livery's
  patches stand 1.2 cm out of the side (a door 2.4 cm, over the band it cuts).
- **Lamps**: the leading cab's three white head lamps (two at the windscreen's lower corners, one
  at its top) and the trailing cab's two red tail lamps, on `signalLampMaterials`, which shine by
  day as well: a train runs lit in daylight. They are on while an AI driver or the player drives,
  off on a train left alone. The beam is the sky's (`DrawSky`, above): no light of its own.
- **The x-ray** on the driven train: one box per car, trimmed 0.3 m at each Jacobs joint and open
  there. A whole-car box cut into its neighbour's at the joints, and seen along the train (the
  follow camera's view) the next car stood in front of a box's end face, which showed as a yellow
  block at every joint. On the line's sharpest curve (151 m in radius) no box reaches into its
  neighbour's.
- **Crossings** (`src/render/crossings.ts`): `makeCrossings`, called by `makeEffects`, builds for
  each road box of the sim's `CROSSINGS` (whose road lines are the global file's copies,
  `MAP.derived.crossings`, so making them reads no tile: `world.test.ts`) a barrier per approach on
  the pivot the sim gives (on the post right of the way in) and one mesh of road lights per box, for
  the page's life; the host hands
  them to the schedule as the `Crossings` service (`Lunigiana/CrossingNodes`). Each box stays hidden
  until the ground under every way in is in memory (`terrainResident`), when `DrawCrossings` stands
  its posts and lights on the road and shows them; the stand-ins compile their programs (the actor
  material, the signal lamps) before the first frame, so a box shown later compiles nothing. A
  barrier is the arm (red and white 0.5 m stripes from the tip, 0.26 m tall with its top 1.18 m over
  the road, a counterweight behind the pivot), three red lamps along it, and the skirt (*grembiale*,
  0.6 m) whose bars stay plumb as the arm rises (a sheared matrix: its x along the arm, its y
  vertical), so it folds flat against the standing arm. The road light is a 0.45 m red lens 2.25 m
  over the road, facing the traffic coming in. The posts, the cabinets and the light's housing are
  the track's chunk pieces. `DrawCrossings` reads the `LevelCrossings` resource and asks
  `crossingAt` (`src/sim/rail/barriers.ts`) what each box shows at the drawn moment, step plus
  alpha: the arm's share down turns it from standing (0) to across the road (1), and `lit` (from the
  warning until the arms stand up again) puts the arm lamps and the road lights on
  `signalLampMaterials.on`. A train asking for the box while its arms rise lowers them from where
  they stood, since the saved state carries the arms' share down at the phase's start (`from`). A
  foot crossing shows nothing. Arms and skirts use `actorMaterial`, so no snow lies on the stripes;
  only the arms cast shadows.
- **Cost**, measured in headless Chrome (M4 Pro, ANGLE Metal, 1280×720, dev server, seed 7) by
  counting every `renderBufferDirect` by owner: a train in view takes 10 draw calls (3 bodies, 4
  lamp meshes, 3 shadow casts), the driven one up to 3 more for its x-ray boxes; a road box in
  view 9 (2 arms, 2 skirts, 2 arm-lamp meshes, its road lights, 2 shadow casts). Still 19 programs
  at "Press any key" and after trains, lit crossings, a driven train's x-ray and a night drive;
  60 fps with no frame over 16.8 ms with a train or a lit crossing in view.
- **Measured with every host wired** (`main.ts`, the same browser and seed, two runs): a frame at
  Via Riolo with a train standing over its closed box takes 80–87 draw calls and 85k triangles at
  noon (72–80 with no train and the box open) and 63–75 at night (55–69), the train adding 5–11;
  60 fps over 10 s with no frame over 16.8 ms, by day and at night. At the spawn, a fresh Chrome
  profile per load (12 each), "Press any key" comes at 0.94–1.10 s (0.91–0.93 s before the trains
  were drawn and heard; the first four),
  the JS heap after GC 5 s into play is 108.9–112.1 MB (105.7–108.6 MB), and a frame takes 78 draw
  calls and 54k triangles (73 and 45k); 60 fps over 10 s, with one frame of 33.4 ms in one of the
  12 loads and none over 16.8 ms in the others (the build before showed one of 33.3 ms too, in a
  reused tab).

### Ground cover

While the Ground cover switch is on (High and Ultra; [the graphics spec](specs/graphics-quality.md),
[ADR 0013](adr/0013-ground-cover-is-laid-per-chunk-while-on.md)), each built chunk lays grass
tufts, flowers and stones on its terrain (`src/render/ground-cover/`), and off, the world holds no
byte of them.

- **Where, and what** (`layCover` in `lay.ts`): each 4 m cell inside the map's bounds has 12
  spots, each placed in its cell, given its kind and its code by a hash of the cell counted from
  the region's anchor (`anchorOf`) and the spot's number, so a chunk's cover is the cut of any
  larger block's. The cell's land cover gives each kind's share of its spots (`GROWS`: a meadow
  55% tufts and 8% flowers, grassland and pistes 50% and 5%, parks and olive groves 40% and 4%,
  gardens, schools, scrub and vineyards 30–35% tufts, sparse ground and ruins 25% tufts with 12%
  and 15% stones, scree, rock, quarries and gravel 15–25% stones; woods, fields, yards, paving,
  water and sand nothing); a triangle drawn as bare rock grows rock's
  stones, and a school's, a vineyard's or an olive grove's cell drawn in its bare variant grows
  nothing. A spot stands on the drawn triangle under it (the cell split south-west to north-east,
  from `terrainNodeY`).
- **Where none grows** (`Blockers` in `blockers.ts`): the features of the tiles the chunk's terrain
  reads, each once, the platforms and the railway near it, listed per 4 m cell: a road's carriageway out to
  `surfaceAt`'s 0.5 m verge (a deck's or a tunnel's only where its profile runs within 1 m of the
  terrain, so the meadow over a road tunnel keeps its tufts), the track bed out to its foot
  (`trackNear`, `BED.foot` from the track; a bridge only at grade), a river line's drawn water
  (`reachOf` wide, whatever the flow), a building's footprint and a station platform's, whose slab
  stands over the terrain (the copy of its rings the map keeps, `MAP.derived.platforms`, so no tile
  is read for it). Nothing live is read, so a
  chunk's cover never changes while it is in memory.
- **Meshes** (`coverMesh` in `shapes.ts`): one instanced draw per kind per chunk, a `Mesh`
  over an `InstancedBufferGeometry` (`instanceCount`) with its own copies of the shape's
  attributes, so freeing a chunk's frees no other's. A tuft is seven blades fanned round its root,
  0.22–0.34 m tall (42 vertices, each blade drawn from both sides), a flower four shorter blades,
  a stem and a head of two crossed squares (54), a stone four sides and a wide flat top, 0.45 m
  across and 0.1 m high (30). A blade's, a stem's and a head's normal is the ground face's the
  code holds, so they take the light the ground under them takes; a stone's faces are lit as
  faces. Each instance is one `vec4`, its place (x, height, −y) and its code (`CODE`: a seed of 16
  steps, size and tint, and its ground face's north part in 8 bits and east part in 6, each over
  ±0.8, with level ground exact; a steeper face is bare rock's, which holds no snow read at the
  span), which leaves the heap once three has uploaded it, the bounding spheres worked out first. The cover receives the sun's shadows and casts none, and draws after the x-ray
  silhouettes (`DRAW_ORDER.cover`), which three draws in the opaque list before it: a silhouette
  lights where something nearer already wrote depth, and a tuft in front of the player's legs must
  hide them as grass. Stepping the player 0.25 m at a time 45 m across the meadow by Monzone
  (-194, 617) at High, the x-ray lit no texel more with the cover than with it hidden; drawn
  before the x-ray, the cover lit it yellow at 21 of the 180 steps (2026-12-19).
- **Drawn by the run** (`CoverMesh` in `shapes.ts`): a chunk's spots of a kind lie in the buffer by
  blocks of 16 m, row by row, each block with its bounding sphere. As three tests the mesh against
  the view, it finds the first block in the view and the last, and draws the spots from the one to
  the other: one draw, or none where the view meets only the sphere round the chunk. WebGL 2 draws
  instances from the first of an attribute alone, so a run that starts at another block takes
  another view of the same buffer (an `InterleavedBufferAttribute` from the block's first spot on),
  and nothing is uploaded again. A chunk is 128 m wide and the view on foot 57 × 67 m of level
  ground, so drawn whole, most of the cover lay off the view. Against that build, on 10 May at
  High (2026-12-25, headless Chromium on SwiftShader, 4 cores, no GPU): on foot at noon a frame
  submits 31,786–51,504 of the cover's triangles at Monzone (213,860–267,168 before, four
  headings), 8,890–16,576 at Aulla (131,844–182,716, two) and 67,832 at the meadow (-194, 617)
  (236,764), in 6–10 fewer draws, and at the widest zoom under a low sun 70,294–88,800 at that
  meadow (219,686–458,856, four headings); every frame compared was the same to the byte.
  The JS of `view.render` stays within the runs' spread, medians of the rounds taken in turns: at
  the meadow 2.6 ms a frame (2.9 before) and 11.5 ms with the CPU slowed 4 times (12.3), at Monzone
  station 2.0 ms (2.0) and 8.9 ms (8.3), turning there 2.2 ms (2.4) and 10.0 ms (11.5). Meshes of
  64 m blocks, measured beside it, took more draws than whole chunks and longer than both: 3.3 ms
  at the meadow, 14.8 ms slowed. Ordering the spots makes a lay longer: 0.76–0.84 ms a chunk on
  average against 0.61–0.77 on that machine (Node, the 992 chunks below, two runs of five passes
  each, in turns), and 2.0–2.3 ms against 1.4–3.8 at the 99th percentile. The heap after GC at the
  start reads 129–131 MB (128–130; production builds, desktop, three loads of each in turns).
- **The material** (`coverMaterial` in `material.ts`): Lambert with vertex colours, patched as the
  terrain's weather variant (snow, wet darkening, cloud shadows, the see-through cut) without the
  wood floor's litter, on a key of its own (`weather-cover`); its stand-in compiles it behind the
  title card. The vertex shader reads the ground face from the code (its up part from the north
  and east, and the snow that settles on it from the up part, as the terrain's fragments have it),
  turns the shape by its seed (16 steps), sizes it 0.75–1.25 by its size step and tints it; folds a flower's stem and head into its root outside its days (the
  flowers' front, `uFlowers`, the height whose flowers open that day and how far it climbs a day,
  which the sky host writes each frame, `applyFlowers`: open from 10 April at sea level, 5 days
  later per 100 m, for 42 days, each flower ±7 days by its seed); sinks the whole shape where the
  terrain shows snow at its root, by the terrain's rule from its height, `weatherSnowEdge` and the
  code's face, by its height and 0.25 m more, and hands that face to the fragments, whose snow
  takes it in place of their own normal, so a blade on a bare south face stays green; turns the blades toward straw
  by 0.7 of the summer's dryness (`uDryness`); and sways the blades' and the flowers' tips along
  the camera's right in whole texels, by a quarter of the crowns' sway (`uSway`, `uSwayLean`) on a
  flutter of its own (2.6 rad/s, a wave rolling 20 m long downwind, each 1 m cell lagged by the
  lattice, shifted by twice the trees' gust-front shift, `uGustShift`, so the blades by the player
  keep their phase as the wind turns however far they are from the map's origin).
- **No outline rings a tuft.** The texel over a shape's top shows ground more than 1 m deeper
  wherever the top stands over about 0.43 m on level ground at 8 texels a metre, less on a slope
  falling away from the view: on the meadow at (-194, 617) the outlines would have darkened 34% of
  the open flower heads and 18% of the tufts (slice 11's review). So the cover writes
  `COVER_ALPHA` (16) into the scene target's alpha after three's `opaque_fragment`, and the post
  pass darkens no texel so marked ([Post pass](#post-pass)); the rain splashes leave it too, as the
  tips sway through the world's cells, and the water mirrors none of it. Drawn with the outline's
  darkening and without it, at that meadow and at a 20° one facing north (-1534, 677), at 8 and
  16 texels a metre, the outline darkened none of the 17,922–63,975 texels the cover draws
  (2026-12-19, 10 May at a clear noon, High).
- **Laid as the switch says** (`World.groundCover` in `src/render/world.ts`, set by
  `applyGraphics`): on, `World.update` lays the cover of the built chunks that have none after its
  builds, nearest first, in what is left of the same budget, so in play it comes in over the next
  frames inside the 4 ms they share, and behind the paused settings `buildView` lays every chunk's
  at once before the frame is drawn again. Off drops every chunk's cover, frees its buffers and lets
  go of the lays' scratch (`freeScratch`, a chunk's spots per kind, about 576 KiB). A
  chunk dropped drops its cover; a lost WebGL context drops both, and they build again together.
- **Cost** (2026-12-19, headless Chrome 159 with ANGLE Metal on an M4 Pro). Laying a chunk's cover
  (`chunkCover`: its blockers, the lay and its meshes) over the 992 chunks the four tiles by
  Monzone own, 1,205,635 spots, takes 0.33–0.36 ms on average, 0.77–0.90 ms at the 99th
  percentile (1.28 ms in one pass of the ten) and 3.3–4.2 ms at most (Node, two runs of five
  passes, after the review's fixes added the platforms and the face's east part), so a frame that
  lays the slowest can run that far past what its builds left of the 4 ms. At a meadow by Monzone
  (-194, 617) on 10 May at High, the 27 chunks in memory lay 73 meshes and 79,536 tufts, flowers
  and stones; behind the settings three draws 14 more geometries with the cover on, and the heap
  after GC reads 1.2 MB more (the meshes not yet drawn keep their instances until three uploads
  them) and the same as before it once it is off again. The cover adds about 0.3 ms of GPU time a
  frame at High (2026-12-20, `pnpm playtest frames`, each frame timed alone with the player at
  the spot, a clear noon on 10 May, three runs, load average 2–6): at 1280×720, 0.26–0.32 ms at
  Monzone station (0.866–0.976 against 0.593–0.658 ms) and 0.29–0.32 ms at the meadow
  (1.272–1.282 against 0.967–0.985 ms); at 3840×2160, 0.28–0.29 ms (1.089–1.109 against
  0.813–0.820 ms) and 0.30 ms (1.441–1.459 against 1.140–1.155 ms). `pnpm perf` holds every
  budget, three runs of each build in turn against the merge-base (42902076, production builds,
  load average 2.5–3.5): the phone at Medium, the cover off, 130 MB of heap in each run (130),
  first frame 5.54–5.57 s (5.55–5.63), longest task 141–144 ms (146–150), p95 frame 16.8 ms
  (16.8); the desktop at High, the cover on, 128 MB in each (127), first frame 0.60–0.63 s
  (0.60–0.61), p95 frame 16.7 ms (16.7); 4.934 MB downloaded (4.917). A 40 m/s drive at High
  through the meadows by Monzone (`pnpm playtest drive --route=-2000,1000,1000,1000,-549,500,2049,2000`,
  7,628 m in 190.7 s, dev server, six runs with the cover and four without, in turns) draws at
  60 fps, 16.8 ms at the 99th percentile either way, and breaks the render standards' 30 ms with
  or without it: each run, with the cover or not, has the same four frames of 33–67 ms, three
  60 s apart (the hour's bells, since made cheaper: [audio.md](audio.md#voice-caps)) and one as the
  route crosses the x = 0 tile seam. In one run of the six with the cover, one more frame took
  83 ms at (606, 1167), which no other run repeated. The heap after GC at the end reads 178–181 MB
  with the cover and 176–180 MB without.

### See-through cut

While the world hides the player, a circle round them on screen opens and the world inside it that
stands between them and the camera is not drawn, so the player and the ground they are heading for
show behind houses, trees and hills. In a road tunnel, and heading into one, it opens over the bore
whether or not they are hidden, and shows its road inside the hill.

- **When** (`SeeThrough` in `src/render/sightline.ts`): each frame two sight lines run from the
  player toward the camera (along its back axis, 30° up), one 0.4 m over their feet and one 0.1 m
  under their top (`sight`). Every 2 m up to 500 m along each they look for terrain over the line,
  and where they first meet it (past the tiles in memory on the coarse grid, `farTerrainY`); then
  every 0.75 m up to 100 m (50 m up) for a building (inside its walls, under its ridge or its
  parapet's top: `topOf` in `src/render/buildings/recipes.ts`, kept by the building's index in the whole map's list once worked out) and a tree
  crown as drawn (`inCrown` in `trees.ts`: its variant's hull, the planes round each lobe or tier
  of its crown, as its placement turns, leans and scales it, of the tree's site, `siteAt`, its site
  shapes included, and size, each tree's site read once and kept by its seed, across
  frames, up to 4,096 before they are forgotten at once (`SITES`); a snag hides nothing,
  nor does a tree out of leaf: the season is the one the trees wore last
  frame, the sky host's `season`, which `main.ts` hands `SeeThrough` to read). The buildings (`buildingsIn`) and the trees (`treesIn`)
  in the box round those 100 m, 87 m over the ground, are looked up once a line, the trees with
  `CROWN_REACH`, 13.5 m, to spare: the widest crown widened and leaning its most. Each is then tested
  only at the line's steps near it (`hiddenNear`), a crown placed once for all of them. The lookups
  read the tiles under the buildings' 64 m cells, within 151 m of the player along either axis,
  inside the `STEP_REACH` the host keeps in memory.
  Either line blocked holds the cut open; it opens over 0.2 s, stays 0.4 s after the player was last
  hidden (it does not flicker at a wall's edge) and shuts over 0.2 s. Under `prefers-reduced-motion`
  it opens and shuts at once. When sim time goes back (a state the devtools replay restores), it
  forgets when the player was last hidden, so the cut is not held open until the clock catches up. A
  sight line that nothing blocks costs 0.016–0.025 ms at the median, two a frame, and one a house or
  a crown blocks 0.011–0.023 ms; looking the buildings and the trees up afresh at each step, placing
  each crown at each, and reading the terrain all along the far march, they cost 0.19–0.30 ms and
  0.023–0.071 ms (Node, 2026-12-26, a 4-core container, 722 lines round each of Monzone, Sarzana and
  Aulla, 7 rounds in turn).
  Baldur's Gate 3 traces from its characters toward
  the camera the same way.
- **What** (`src/render/see-through.ts`): a circle of 54 texels' radius on screen (6.75 m on foot,
  9 m in a car, 10.8 m above 16 m/s: 40 % of the view's height across) round the middle of the
  player's body. Inside it, a fragment
  nearer the camera than that middle is dropped (`discard`, before it is shaded) when it is:
  - a building, bridge, platform, lamp, tree or lit pane (`CUT_ABOVE`) more than 0.4 m over the
    player's feet: walls stand as stubs round the ground, as in The Sims' cutaway, and the trunks
    as stumps;
  - the terrain, a road or a river (`CUT_GROUND`) more than `uCutGround` m nearer: 2 m (the
    march's step) short of where a sight line first meets the terrain, measured along the view from
    the body's middle, and at least 1 m; while no terrain hides the player, none is cut. A hill
    that hides the player goes in a full circle, however far off and high it stands, while the
    ground between them and the hill stays. The last value holds while the cut shuts. An earlier
    rule cut only the ground above the player's feet on screen, which left a half disc under a
    mountain. With the clear colour painted magenta, a path at a cliff's foot (the terrain 1–3 m
    off) and a mountain road under a ridge 135 m off showed no hole.
- **Tunnels** (`boreAhead` in `src/render/bore-ahead.ts`, the user's choice of 2026-12-21): in a
  road tunnel's bore, and heading into one whose mouth lies up to 4 radii ahead (27–43 m, two to
  three seconds at each zoom's speeds) on the ground the player goes on, the cut opens whether or
  not the world hides them. Out of the bore, while the world hides them (or did within 0.4 s), the
  hidden player comes first: the circle stands round them and cuts the ground by depth as anywhere,
  and the bore's rule below takes what falls within it. The heading is the way they moved since the last frame while they move
  at 1 m/s or more, kept while they stand and forgotten after a jump of over 25 m; with none, only
  the bore they stand in counts. The ground model's `boreAt` says where a point lies in a bore
  (inside its walls, short of its mouths, on the level nearest the one asked within `ONE_LEVEL`):
  its floor, its grade and its line's way. The look ahead reads it every 1 m, each step on the level
  of the ground there (`groundZ`), as the SR445's east approach climbs 3–4 m to its mouth over its
  last 20–30 m. From where the player's way meets the bore, its line is followed both ways every 0.5
  m, each step along the way the line runs there, to its mouths or 2.5 radii past where the circle
  reaches. Each step goes on from the last one's point, brought back onto the line only sideways:
  snapped to the line's nearest point, a step just past a joint fell back on the joint, which the
  last segment's round end holds, so the march stuck there and the stretch ran on past the mouth of
  a bent bore. The circle stands half a radius past the player, or past the mouth ahead, along their
  heading, short of the far mouth. A shut cut opens where it stands; open, its offset from the player slides there as one vector at 25 m/s,
  so a heading turned about (a car bouncing off a wall, the player getting out) swings it across
  rather than flipping it; back onto a hidden player it slides within 0.2 s. Sliding from the player
  as it opened, it reached the mouth 0.75 s into the 2.2 s a car at 70 km/h has before going in. Inside it, every cut material's
  fragment more than 0.4 m over the floor's plane (`uCutFloor`: its height and grade where the
  circle stands) between the mouths along the bore's way (`uCutAlong`) is dropped, near or far: the
  hill, the throats' lining, the portal at the near mouth and the walls above their stubs go, while
  the road, the cars on it, the approaches outside the mouths and whatever stands past the far one
  stay, and the ground's depth rule is off. Followed along the bore, not along the heading, the
  stretch keeps its walls cut for a player heading across it or round its bend: marched along the
  heading it ended at the wall, which then stood as a black band at the circle's edge after a car
  spun at the SR445's east mouth. `boreAhead` costs 8–18 µs a frame (Node, 2026-12-21: off every
  tunnel at the spawn, 20 m short of the SR445's east mouth and 20 m inside).
- **Rock**: where the cut leaves nothing drawn, inside a hill, the post pass shifts the clear colour
  to the hill's rock (`CUT_ROCK_GLSL`: `stoneDark` less `forestDark`, lit like the ground as the
  clear colour is, `uCutRock`), so the smoke and the beams blended over it stay, and lays the
  atmosphere over it at the depth of the circle's centre, so the haze of the far plane does not
  turn it to the sky. Before, the clear colour's dark forest showed round the road in a bore, and
  under a hill wherever the cut took the ground and nothing lay behind it (a train in a rail
  tunnel).
- **Look**: the edge is hard, and the outline pass (which darkens a texel whose neighbour lies over
  1 m deeper) draws it as a crisp ring; a dithered edge would have left outline specks. The shadow
  pass draws the whole world, so the cut moves no shadow. People, animals, vehicles, the marks and
  the blood are never cut. The x-ray silhouette still shows where the cut leaves the player hidden.
- **Cost**: every cut material reads the shared `CUT_UNIFORMS` cells (`uCutCentre`, `uCutFeet`,
  `uCutRadius`, 0 while shut, `uCutGround`, `uCutFloor`, `uCutAlong`) and picks its rule by a
  `#define` fixed at compile time, so opening it recompiles nothing; the post pass reads the centre
  and the radius for the rock. The terrain left `solidMaterial` for its own `terrain` variant, one
  program
  more (19 at "Press any key"). Measured in headless Chrome (M4 Pro, 1280×720, dev server, seed 7,
  a fresh profile per run, walking behind the houses at the spawn with the cut open for 15 s),
  against `main`: "Press any key" at 806–850 ms (809–812 ms), JS heap after GC 103.8–104.2 MB
  (104.1–104.2 MB), 60 fps with no frame over 16.8 ms (the same).
- **Limits**: the sight lines start at the body's middle, so a car whose rear alone is behind a
  wall keeps the cut shut (the x-ray shows the rear). Inside a cut house the floor is the terrain
  under it, and walls standing below the player's feet (a house downhill) stay whole. The ground
  cut is one depth for the whole circle, from the lines through the body: a hill off to one side of
  them, nearer than that depth, stays. A tunnel's floor is cut over as one plane, straight along the
  bore's way where the circle stands: round a bend, or where its grade changes, the road can lie a
  little over or under it. A rail tunnel has no bore in the ground model: in a train the player
  gets the cut of a hidden player, and the rock round them. Within the circle, past the map's edge
  or over a chunk not built yet, the rock shows where the forest would.

### The sky

The sky host (`src/render/sky/host.ts`) turns the saved clock and weather into the light, the
atmosphere and the weather on screen every frame; the parts it drives live beside it in
`src/render/sky/`. How each hour and regime looks is in [weather.md](weather.md).

- **One host, made before the first frame.** `main.ts` makes one `SkyHost` before the world and
  passes it as the `Sky` service. Its constructor adds every light and weather mesh to the scene
  (the key light and its target, the hemisphere, the rain and snow, the bolts, the night lights),
  so each lit program compiles once with the final light count; after that it drives them only by
  colour and intensity. Cesena's fixed Manuzzi floodlights follow the headlight slots; only the
  headlight slots compile an actor-shadow lookup, since only they have caster rows.
  In dev builds `gta.skyLook()` returns what it drew last: the sky frame, the
  sun and moon, the light, the exposure, whether shadows are drawn, the fog layers and the weather
  at the focus.
- **Each frame**, once the camera has moved, `draw(view, renderer)`:
  1. works out the sun (`sunOver`), the moon and its phase (`moonAt` over `place()`, the place
     `sunOver` reads, and `moonPhase`), the weather at the focus (`conditionsAt`) and the fog layers
     (`fogLayers`), all the sim's pure functions;
  2. takes this frame's light (`skyLight`) and eases the exposure (time constant 1.5 s, in log
     space) and the lamps (1.2 s), landing both at once after a clock jump of more than 1,800 game
     seconds beyond the clock's own run (the dev menu);
  3. strikes the steps' lightning and takes the scene flash;
  4. aims, colours and fits the key light and its shadow box (its size held in steps, `holdBox`),
     and sets the hemisphere (which carries the flash), the clear colour (dark forest, lit like
     the ground, where nothing is drawn) and the see-through cut's rock (stone lit the same);
  5. builds the `SkyFrame` every effect reads (sim time, night and lamp levels, ambient light,
     flash, wind, rain and snow at the focus), writes the shared uniforms (`applyFrame`), the post
     pass (`writePost`), the day's season fronts (`applySeason`) and the surface weather
     (`applySurface`), and moves the rain, the snow and the night lights.
- **Two clocks.** Everything that animates (the rain's and snow's fall, the clouds' drift, the
  canopies' sway, bolts, flashes) runs on sim seconds, `(Time.step + alpha) · STEP.dt`, so it
  stands still in the pause and does not run 60 times too fast with the game clock. Only the sun
  and moon, the temperature, the regimes, the wetness, the snow line and the woods' season fronts
  follow game time.
- **Shared uniforms** (`uniforms.ts`, `SKY_UNIFORMS`): the `{ value }` cells every patched and
  glowing material holds by reference. Three gives each program its own uniforms object, so a cell
  replaced or cloned would reach no material: write `.value` only. They are `uLamps`, `uNight`,
  `uAmbient`, `uExposure`, `uTime`, the 16 surface-weather cells, and Shine's switch and the water's
  sparkle phase (`uShine`, `uSparkle`). `uTime` is sim seconds modulo
  600 (`TIME_WRAP`), and every sine on it turns a whole number of times in 600 s (`phaseLocked`),
  so nothing jumps at the wrap (`uniforms.test.ts` and `surface.test.ts` check every shader).
- **Season uniforms** (`season.ts`, `SEASON_UNIFORMS`): the day's season fronts, the leaf-out per
  seasonal kind, the colouring, the leaf fall and the chestnut's flowering, each a height and its
  pace (`seasonOn` in `src/sim/sky/leaves.ts`), and how dry the woods are (`uDryness`, DrawSky's
  `drynessOf`). The tree materials and the surface patches hold them by reference like the shared
  uniforms, and the sky host writes them each frame (`applySeason`). The trees' shadow material
  holds the shared snow line (`uSnowLineY`) too, for the evergreens' bow.

#### Lights

The light is a pure function (`light.ts`) anchored on the settled look: with the sun 50.4° up in a
clear sky it gives exactly the fixed light the game had before the day cycle (sun 0xfff0d8 × 2,
hemisphere 0xdbe8f5 / 0x9a8a68 × 1.8, exposure 1).

- **One key light**, a `DirectionalLight`: the sun, or the moon once the sun is 4° under the
  horizon (fading in by 8° under, at 0.17 × its lit fraction^1.5 when full and high). One light and
  one shadow map at every hour, so the light count, and with it every program, never changes. The
  sun's colour comes from the clear sky's optical depth along its air mass, with half the real
  dimming toward the horizon kept so the low sun still warms the walls it faces; it sets over
  2° to −1°. A `HemisphereLight` gives the sky and the ground's bounce, by keyframes of the sun's
  elevation from −18° (night) to 30° (the settled noon).
- **Its aim moves in steps** of 0.75° (every 3–4 real seconds at the normal clock), so hard shadow
  edges do not crawl; a clock jump lands at once. `keyDirection` maps it into three space untouched
  by the view's yaw: the settled rule that the sun stays where it really stands.
- **Shadows are cast from at least 20° up** (`SHADOW_FLOOR`) while the colour follows the true
  elevation: long low shadows stay legible and inside the streamed chunks, and at 15° a shadow edge
  across a wall broke into light dashes. The shadow pass is skipped (`shadowMap.autoUpdate =
  false`) while the key light times its share through the clouds is under 0.002, on a moonless
  night or under a full overcast: the costliest GPU item, saved without a recompile.
- **The Shadows switch** (graphics settings, `SkyHost.shadowLevel`) is an input to that one
  decision. Off skips the pass at any hour and sets the key light's `shadow.intensity` to 0, since
  the lit programs still sample the stale map; the blob shadows (`src/render/blobs.ts`) then lay a
  disc under each standing person, animal and vehicle in view. Normal draws the 2048 map, Sharp a
  4096 one (0.15 m a shadow texel at the widest zoom). Off also stops the shadows in the lamps' and
  the headlights' light ([Night lights and glow](#night-lights-and-glow)). A change of level sets
  `shadowMap.needsUpdate`, and three resizes the map on that pass. Off keeps a 2048 map, so leaving
  Sharp frees the bigger one. The map is a colour target (RGBA8) with a 32-bit depth texture, 8
  bytes a texel: 32 MB at 2048, 128 MB at 4096 ([Measured](#measured)). No light changes, so no
  level compiles a shader. The sun shafts ([Post pass](#post-pass)) read the same decision: no
  shadow pass, no march, and with Shadows Off the Sun shafts switch is disabled in Settings, its
  note saying it needs Shadows (`whyBlocked` in `src/render/graphics.ts`).
- **Clouds take the direct light only where their shadows fall** (the surface shader), so the key
  light keeps the clear sky's intensity and a cloudy sky keeps its sunny gaps. `Lighting.direct`,
  `throughClouds(cover)`, is the mean share through the clouds: it sets the irradiance, the
  exposure, the lamps, the fog's light and the shadow skip.
- **The exposure** is a partial adaptation, (settled noon / clear sky now)^0.6 × (clear sky /
  weather-dimmed sky)^0.15, clamped to 1…4; a flash never moves it. The lamps come on as the light,
  relative to the settled noon, falls from 0.125 to 0.08 (about 10 minutes after sunset), in a
  thunderstorm and in thick fog.

#### Post pass

The post pass (`pipeline.ts`) runs once per low-resolution texel, into a target of the scene
target's size, not once per device pixel: at a scale of 4 (a 1080p screen, a phone) that is 16
times fewer runs. Its output is stored in 32-bit floats, which hold every value it computes
exactly, so the frame is the one a single pass per device pixel drew; a browser that cannot
render to 32-bit floats gets HalfFloat. The present pass then reads the texel under each device
pixel, adds the bloom ([Bloom](#bloom)), applies the limit and converts to sRGB, and writes an
alpha of 1: the scene target's alpha holds the mirror share, and the canvas has none.

The water's mirror comes first (water reflections, a graphics switch at High and Ultra;
`reflections.ts`), so the outlines and the depth effects then mark a water texel as any other:

- **The mirror share** is the scene target's alpha. three's opaque materials write 1, and the
  water variant writes 1 less how much it mirrors after three's `opaque_fragment`: 0.4, none where
  the sea foams or on the current's streaks and the rain's rings ([water.md](water.md#how-it-looks)).
  An opaque material of the actor variant (a person, an animal, a vehicle, a train, and the blood
  pools, crossing arms and blast debris that share their material) writes 2, for the rain
  splashes (below), which the mirror reads as no share, and the ground cover 16 (`COVER_ALPHA`),
  which the outlines and the splashes leave; smoke or rain blended over it lowers it, and a blend
  under 0.9 still reads over 2.5.
  Smoke, rain or the x-ray blended over the water raise the alpha, so less mirrors under them;
  the lamp beams add their light and leave it (their blending adds to the colour only), as the
  water under a beam in the air still mirrors. The clear colour's alpha is 1.
- **Wet paving** (the roads, and the terrain where its cover is a square, a car park, a platform or
  an industrial yard: `paved` in `COVER_LOOK`) mirrors too: people, cars, house fronts, lit windows and lanterns. Off the snow and
  where it lies flat, a puddle mirrors 0.45 and the film of water round it up to 0.16, by the
  wetness (`ROAD_MIRROR`). It writes 1 plus a sixteenth of its share (`PAVED_MARK`, under 1.03125),
  where the water writes under 1, so the splashes still fall on it; dry paving keeps the 1 and
  mirrors nothing. What blends over a texel draws its alpha toward 1, so rain, snow, smoke, a tyre
  mark or a blob shadow fades the road's share and never turns it into the water's.
- **The ray** is the view's direction reflected about the texel's normal from depth (below). The
  camera is orthographic, so on level water the reflected ray climbs straight up the texel's
  screen column at 30°, and its depth grows by 1/√3 of a texel's metres a texel: a wall 10 m
  behind the water mirrors in the texel 10 m of screen below the point the ray meets, 5.8 m up the
  wall. A ray that would run down the screen mirrors nothing.
- **The march** starts from the water's surface, not its drawn depth: the water is a decal
  (`render/geometry`), pulled one depth slope toward the camera by its polygon offset, so from its
  drawn depth every mirror would land 1.5 texels high on a wall. From its surface the water's own
  neighbour up the screen, drawn as near, stands in front of the ray, so the march begins a texel
  on. It takes a texel a step along the screen, at most 256, and stops at the target's edge
  (stepping over whole depth blocks where it can: below).
  The first texel whose drawn surface stands in front of the ray by under 3 m is what the water
  mirrors, as the scene drew it (before the outlines and the atmosphere), mixed in by the mirror
  share. A wall closes on a level ray by about 0.15–0.25 m a texel, so it is never stepped over.
  A ray passing under a bridge's deck goes behind the deck's drawn front first, so the deck
  mirrors from its lower edge on the screen: in the deck test (`DECK_SLAB`, 0.9 m, at every zoom)
  up to 12 texels below where the ray meets the underside. 1.5 m mirrors the decks as well as
  3 m does. A surface further in front is something nearer the camera that the ray passes behind.
- **The depth blocks** (`BLOCKS_VERTEX`, `BLOCKS_FRAGMENT`; `drawBlocks` in `pipeline.ts`) spare the
  march most of its depth reads, as over open water almost no ray meets anything. With the switch
  on, a pass between the scene and the post pass writes the nearest and the farthest depth of each
  block of 2 × 8 texels into a 32-bit float target. A ray at a block's first row steps over all 8
  rows where the whole block lies behind it, or over 3 m in front of it: no texel there can be a
  hit, so the frame is the one a texel a step draws. A ray that drifts reads the block beside too,
  and marches a texel a step where it drifts past that one. The step adds the ray's stride 8 times,
  as the march does: added once, multiplied by 8, it rounds otherwise, and the ray can meet the
  texel a column away ([Measured](#measured)).
- **The skip leaves room for a GPU's own rounding.** A driver may reorder sums, so each
  addition of the step passes through an XOR with a 0 the shader compiler cannot know (`plus`), which
  keeps it an addition. A block is stepped over only with 1 cm to spare past the hit test
  (`BLOCK.slack`): with every sum and product of the march and of the skip 3 floats off the worst
  way, at every depth to the camera's far plane (3,000 m), no block that holds a hit is stepped over
  (`reflections.test.ts`; 2 mm falls short there).
- **The blocks are written only where they pay.** Writing them reads every depth once, whatever the
  water. Wet paving that mirrors counts as water here. The pass's vertex stage samples the target's alpha at 32 × 18 texels, so nothing is read
  back and the CPU decides nothing: it writes no block where the water found would save fewer
  depths than the blocks read, and none under the lowest water found. A ray that finds no block
  written marches a texel a step, so what the samples miss changes the cost and never the frame. A
  browser that cannot render to 32-bit floats writes none, and a driver that finds the target
  incomplete cannot: it stays the 0 it is made with, no block written.
- **What it cannot mirror**: only what the frame shows. A ray that meets nothing on screen leaves
  the water as drawn (the sky is never on screen, and the water's own colour already holds its
  light); a point hidden behind something nearer, such as a deck's underside, mirrors as the
  surface drawn over it. The mirror fades over the ray's last 16 steps before it would leave the
  target, by the top or by the side it climbs toward, so what scrolls off the screen leaves the
  water gradually. Level water's ray climbs its own column, so only the top fades it: what it
  meets leaves by a side together with the water, and the water at the screen's sides mirrors in
  full.
- **The margin** does not grow for it: a bigger target changes the projection's rounding and flips
  shadow edges (below), and a ray reads up to 256 texels, far past any margin the target could
  keep, so the mirror fades at the target's edge instead.

The outlines darken a texel whose nearest neighbour on any side lies over 1 m deeper
(`uOutlineMetres`, ×0.45), except a ground cover texel (alpha over 2.5, `COVER_ALPHA`), whose
tufts stand on the ground ([Ground cover](#ground-cover)); the depth effects and the splashes still
read the edge there as before. The depth effects (`depth-effects.ts`) come next, each behind a
graphics switch that is a `uniform bool` of the pass, so a switch compiles nothing and an effect
that is off taps no texture:

- **Normals from depth**: under the orthographic camera a texel's neighbour lies one texel along
  the camera's right (or up) and its depth difference behind it, so a face whose depth slopes sx
  and sy per texel has the normal `right · sx + up · sy + back · texel`. Each axis's slope comes
  from the side whose two texels predict the texel's depth best (their second difference): flat
  shading makes each face one plane, so at a crease or an outline the slope stays on the texel's
  own face. The spec's nearer neighbour picked the flatter face at a crease whichever the texel
  was on.
- **Ambient occlusion** (High and Ultra): 16 fixed points over the face, two rings of 8 round its
  normal (0.5 m out at 50°, 1 m at 30°, the outer turned half a step), each projected onto the
  texel grid with the camera's axes. A point is hidden where the depth drawn there lies 0.05 m
  (plus half the texel's slopes) to 1 m in front of it; past 1 m it is something nearer the camera,
  not what shades the texel. A hidden share of 15% darkens the texel to 0.82, of 35% to 0.66. No
  noise: the points lie in the face's own frame, so a texel's shade depends only on the world round
  it, which the snapped camera keeps still as the view scrolls.
- **Edge highlights** (Medium, High and Ultra): a texel brightens ×1.35 where a neighbour across
  no outline has a face turned more than 28° away (cosine 0.88) and lies behind the texel's plane (a
  convex crease), and the texel's own face turns more toward the camera, up and right than the
  neighbour's: one texel on the lit side of a roof's hip or ridge, an eave, a wall's corner, the
  same side all along a slanted crease. A texel the outlines darkened stays dark.
- **Their reads**: they fetch whole texels (`texelFetch`), apart from the outlines' `depthAt`. Read
  through it, the compiler rearranged the outlines' arithmetic and one texel at Monzone flipped its
  outline with both effects off.
- **The margin**: the scene's target reaches past the screen on each side by the texel the
  sub-texel scroll consumes, plus the farthest texel the effects that are on read at the nearest
  zoom (8 texels/m): 3 with edge highlights (a neighbour's slopes), 8 with ambient occlusion (its
  1 m), 13 with the bloom ([Bloom](#bloom)). With all three off it stays 1: whole texels on both
  sides keep each texel's world point, but a bigger target changes the projection's rounding, and
  at a 9-texel margin shadow edges flipped (Monzone at noon: 1,830 texels, 30 of them past 1/255).
  A switch's change resizes the targets on the next frame.

The rain splashes (`splashes.ts`, Weather detail Low and High) come after the depth effects, behind
their own `uniform bool`, with no geometry:

- **Where**: a texel of alpha 1, or up to 1.03125 (wet paving that mirrors), whose face turns up (its normal from depth has an up part of 0.8
  or more, about 37° of slope) and that the outlines left: ground, roads, roofs and decks, not
  walls, and a roof's edge stays a line. A water texel that mirrors (alpha 0.6 to 1, 1 less its
  mirror share) is skipped, as the water draws its own rain rings ([water.md](water.md#how-it-looks)); its
  rings, foam and streaks mirror nothing, so a splash can land on them and comes and goes with a
  ring. An actor (alpha 2) is skipped: a moving roof would carry its texels through the world's
  cells and re-roll them every frame. So are the blood pools, crossing arms and blast debris,
  which share the actors' material, and the ground cover (alpha 16), whose tips sway through the
  world's cells.
- **Which**: the texel's world point (exact from the depth: the camera is orthographic) falls in a
  cell of 0.25 m. An integer hash of the cell and the tick (pcg3d, the same on every GPU) splashes a
  share of the cells: 2% at 10 mm/h of rain at the focus, growing as the rate's square root, at
  most 5%. The cell is the world's, so a splash stays where it fell as the view scrolls.
- **When**: the tick is the water sparkle's phase (`advanceSparkle`, 3 a second of sim time, [Surface
  weather](#surface-weather)) plus the cell's own offset, so a texel turns on or off at most 3
  times a second (WCAG 2.3.1), and the splashes hold still under reduced motion and while paused.
- **How**: a splash lifts its texel 1.8 times, and at least to the sky's light on a white face, so
  it shows on a dark road as on a pale roof, at night too (the exposure lifts it with the rest),
  and more under a lamp.
- **Cost**: off, or with no rain, it taps nothing; the hash comes first, so only the cells that
  splash (at most 5%) read their slopes. Those read 2 texels each side, and the margin does not grow
  for them: at the target's edge the side outside it reads 0 and its slope loses to the side
  inside.

The atmosphere (`post.ts`) runs after the outlines, the depth effects and the splashes, so they fade into the fog
with what they mark: the orthographic camera makes each texel's world point exact from the depth
texture, so the fog is world-locked and costs no extra texture taps.

- **Fog**: the valley fog and the hill cloud of the sim's `fogLayers`. A point is veiled along 60 m
  of view ray plus its depth past the focus plane, at most 0.6 at the focus plane, rising to 0.92
  400 m deeper, and thinned to 0.45 of itself within 6–50 m of the player, so the player and the
  road ahead stay readable in the thickest fog. It is lit as a level face of albedo `PALETTE.fog`:
  the key light as it falls on level ground through the clouds (a low sun only grazes its top),
  plus 0.8 of the sky and 0.2 of the ground's bounce.
- **Haze** from the rain and snow falling at the focus, more on ground deeper than the focus plane.
- **Sun shafts** (a graphics switch, High and Ultra): a texel's fog path, the 16–240 m of view
  ray its fog veil is taken along, is marched in a step per 15 m, 8 to 16 steps, each
  step's world point tested against the key light's shadow map (`tShadow`, its depth texture, read
  as three's basic shadow test does, a point outside the map lit) and weighted by its fog and the
  fog between it and the eye. The share the key light cannot reach darkens the fog's colour by
  three times the key light's share of it, at most half of each channel; lit fog keeps its colour.
  The key light's share alone, as a level face takes it, changed Aulla's fog morning (2026-12-10,
  seed 42) by at most 7/255 at 09:45: a low winter sun only grazes the fog. The map is cast from
  at least 20° up ([Lights](#lights)), so a beam lines up with the shadow it leaves on the ground.
  The sky host decides once a frame (`ShaftShadow`): the switch on, the shadow pass drawn and the
  map made, else no march; a texel whose fog veils it under 0.2% skips it too. The matrix is the
  key light's own, held by reference, since three works it out in the shadow pass after the sky
  host's draw and before the post pass.
- **Distance haze** (a graphics switch, Medium, High and Ultra): ground deeper than the focus plane
  fades toward the sky's colour (the hemisphere's sky light / π, as a white face takes it) by an
  optical depth of 0.001 per metre past the plane. At the game's zoom a frame spans 30–54 m, so
  only ground behind a crest lies far past the plane: the wood 500 m behind one takes 0.39 of the
  sky's colour, ground 1 km behind 0.63, and a town's frame changes by under 5%. Texels with
  nothing drawn keep the clear colour, and the see-through cut's rock is hazed as deep as the
  circle's centre ([See-through cut](#see-through-cut)).
- **Exposure**, then two grades: an overcast or rainy sky's flat light takes colour out (up to 0.4
  overcast and 0.2 in rain), and at night dark texels move toward a scotopic blue (tint 0.66, 0.9,
  1.6 at weight 0.8). Both spare bright texels, so lamps, lit windows and what they light keep
  their colour: the night's blue is gone by a luminance of 0.24 on screen, as a lamplit wall is seen
  in colour (at 0.35, the first value, every wall and street under a lamp turned lilac).
- **Golden hour** (a graphics switch, Medium, High and Ultra): the graded colour times two tints
  the sky host works out each frame (`goldenTint`) from the sun's elevation and the share of its
  light the clouds let through. Warm (1.15, 1, 0.75) from 15° down to 1° under the horizon, at full
  from 6° to 2°, over the whole frame; blue (0.86, 0.96, 1.2) from the horizon to 10° under, at
  full from 3° to 6° under, sparing bright texels as the grades do, so lamps, lit windows and what
  they light keep their colour at dusk. Each colour is scaled to a luminance of 1, so the tints move
  the hue and never the brightness; both are exactly white with the sun over 15° or under 10°
  below, and under a full overcast. They come on top of the low sun's own redder light, which every
  preset draws.
- **The limit** (`LIMIT_GLSL`, in the present pass): a texel past full brightness in any channel is
  scaled down whole, so it keeps its hue (at a night's exposure of 4 a lamp's pool would clip from
  amber to pale lemon). It comes last, so a light an effect adds is limited with the rest.

At exposure 1, with no fog, haze or grade and with the distance haze, the golden hour and the bloom
off, every texel within full brightness is left exactly as it was, so the outlines, the texel
snapping and the integer upscale stay exact (`pipeline.test.ts`).

#### Bloom

The bloom (a graphics switch, Medium, High and Ultra; `bloom.ts`) lets the light the limit would
dim away spill into the texels round it: lamps, lit windows, headlights, signal lamps, fire, blasts
and bolts glow. Its three draws run between the post pass and the present pass, and only while the
switch is on; `PixelView.compile` draws them once, so turning it on compiles nothing.

- **Bright pass, at ½**: each cell of 2 × 2 texels takes the mean of their light past full
  brightness, `c − limit(c)`, the part the limit would scale away, in the texel's own hue. At a
  clear noon only the signal lamps (their colour × 3) top full brightness: 6 texels at Monzone
  station (the train's tail lamp, red up to 2.3), none at Sarzana, Fosdinovo or the Magra's mouth.
  At sunset a few faces turned to the low sun top it too and glow faintly (Aulla at 16:15: 247
  texels of 121,940, red up to 1.13). At 23:00, 0.4–1% of the texels top it at Monzone station,
  Sarzana and Fosdinovo, most by under 0.5 (warm windows at 1.2, amber light at 1.05); a train's
  headlight reaches 3.5.
- **Blur, at ¼**: two draws of one program. The first halves the ½ grid along x (the mean of two
  cells) and blurs along x, the second does the same along y, into a grid of 4 × 4-texel cells. The
  blur is a Gaussian of σ 1 cell cut at 2 cells, its weights summing to 1, so it moves the light
  and adds none.
- **Present**: each texel adds the ¼ grid's light, read bilinearly at the texel's centre, before the
  limit. One value per texel, so the glow steps texel by texel and never blurs inside one.
- **World-locked cells**: the ½ cells start on even world texels and the ¼ cells on multiples of
  4, not on the target's corner. `uBloomPhase` is the world texel of the target's corner mod 4,
  from the snapped camera (`sx − ⌊width / 2⌋`), so a lamp's glow keeps its shape as the view
  scrolls and as the margin changes.
- **Its reach** is 13 texels: a lit texel's light fills its own ¼ cell (up to 3 texels on), the
  blur carries it 2 cells of 4 texels on, and the bilinear read takes a cell's light up to 2
  texels past its edge. The margin grows to it while the bloom is on, so a lamp just off the screen
  still lights its edge.

#### Surface weather

The lit world's materials are patched once into six weather variants (`surface.ts`), and every
effect is driven by the shared uniforms, never by a `#define` flipped at run time, so the weather
never recompiles a shader.

| Material | Variant | Draws | Weather on it |
|---|---|---|---|
| `solidMaterial` | `solid` | buildings, bridges, the ballast bed, platforms, canopies, name boards, crossing housings, tunnel portals, the road tunnels' walls, the lamps' iron and poles | snow, wet darkening, cloud shadows |
| `terrainMaterial` | `terrain` | the terrain | snow (lower on north faces), wet darkening, cloud shadows; on its paving, puddles and Shine as a road's |
| `decalMaterial` | `road` | roads, sleepers and rails, crossing panels and stop lines, platform lines | snow (0.6 of it), wet darkening, puddles, cloud shadows; Shine by its wetness |
| `waterMaterial` | `water` | rivers, streams, lakes, the sea | the level and the current's streaks the rivers run at, the sea's colour by its depth (river water the sea holds up's too) and its foam, rain rings, cloud shadows, Shine's sparkle, its mirror share in the target's alpha ([Post pass](#post-pass)); no snow, no darkening |
| `treeMaterial` | `tree` | the instanced trees | snow on the canopy tops and half of it on their sides, wet darkening, cloud shadows, the bend in the wind |
| `actorMaterial` | `actor` | people, animals, trains, burnt-out wrecks, tyre marks, smoke | cloud shadows only |
| `vehicleMaterial` | `actor` | road vehicles, until one burns out | cloud shadows, Shine |
| `bloodMaterial` | `actor` | blood pools, pulled toward the camera like the decals | cloud shadows only |
| `coverMaterial` | `terrain`, keyed `weather-cover` | the ground cover's tufts, flowers and stones ([Ground cover](#ground-cover)) | as the terrain, the snow sinking each shape at its root; no wood floor's litter |

- `onBeforeCompile` replaces each anchor chunk exactly once (it throws on a missing or repeated
  anchor) and `customProgramCacheKey` returns `weather-<variant>`, so each variant is one program.
  Only the key light is clouded (`directLight.color *= weatherSun`), never the hemisphere or the
  night lights. The terrain and the solid variant differ only in how the see-through cut takes
  them ([See-through cut](#see-through-cut)).
- The snow cover and the wetness are the sim's (`groundAt`): the snow edge's lattice hash and value
  noise are ported to 32-bit unsigned GLSL, with the sim's `EDGE`, `FEATHER`, `MELT_BAND`,
  `MELT_FULL`, `SNOW_ASPECT`, `ROCK_NORMAL_Y` and `SNOW_SETTLES` written into the shader text, so the
  white edge on screen is where the tyres lose grip. The season's snow line and its aspect are in
  [weather.md](weather.md#the-seasons-snow-line): on the terrain (`WEATHER_ASPECT`, the terrain
  variant's alone) the line stands `SNOW_ASPECT` m lower for each unit of the face's normal toward
  the north, as the sim's `facingAt` gives the same triangle (`terrain.test.ts` compares every face
  of a chunk); a crown (`WEATHER_TREE`) takes its tree's ground face (`treeNorth()`, an olive's
  level) at its own height; and roads, decks and roofs take the level line, as `facingAt` gives
  what is not the terrain. On the GPU the edge came within 2 mm of the sim's over 65,536 map points;
  `surface.test.ts` holds the key GLSL lines verbatim and checks a line-for-line port against the
  sim.
- Snow settles only on faces flatter than `ROCK_NORMAL_Y` (0.64, `src/sim/sky/local.ts`), the slope
  the terrain paints as bare rock, so cliffs stay bare; the sim's `groundAt` thins it the same way.
  A crown (`canopy` 1) holds `CANOPY_SNOW` (0.5) of the cover on its sides as well, so a snowy wood
  is flecked white.
- Rivers and streams left the decal mesh for their own layer (`RibbonSpec.flowing` in `ribbons.ts`),
  cut by the same chunk rule, so a chunk still equals a cut: water takes no snow and no wet
  darkening. Its vertices lie on the bed and carry `stage`, `flow` and `held` (`WaterTriangles` in
  `geometry.ts`); `uRiverStage` (q^0.547) lifts them to the rivers' level, at least `held` (how far
  the bed lies under the sea's level), and `uRiverSpeed` (q^0.453) carries the streaks, slower by
  the same share where the sea holds the water up, both written by `applyWater`
  (`render/sky/water-shader.ts`, the water variant's GLSL) from `SkyViewModel.flow`. A lake's
  vertices lie at its level and the sea's 0.05 m over it (`OVER_BED`, as a river polygon's over its
  bed, so the two meet flush at a mouth), with `stage` 0, and carry their `still` depth, which
  shades them and lifts nothing. Each vertex carries its share of the sea's look (`sea`): the sea's
  1, river water the sea holds up by how far it holds it (`seaShare`: none to 0.5 m, whole from
  1.2 m; a river polygon's by its own waterway's bed, the piece of its reaches whose bed lies
  deepest), the rest 0. The shader draws a lake's and a river's shallows and depth under it and
  over them the sea's colour, from its shallows' (`PALETTE.seaShallow`) to the deep sea's over
  0–6 m, and on the sea's own water, which no river lifts, its foam wherever it is under 0.3 m
  deep, a crisp edge ([water.md](water.md#how-it-looks)). The two attributes cost nothing
  measurable: on Lunigiana at the start (seed 7, dev server) the JS heap after GC is 191 MB with
  them and without, the chunks within 640 m of Monzone station build in 174 ms (177 without, Node,
  the third pass); on the retired coast test region 110 m off Marinella's beach, where the chunks within 640
  m hold 802,944 water vertices, 78–79 MB (77 without) and 212 ms (202), and both hold 60 fps with
  no frame over 16.8 ms (2026-11-17).
- Cost: +0.015 ms a render at Monzone with snow, wet, clouds and wind on (0.25–0.27 ms against
  0.24–0.26 ms unpatched, 640 × 317 target, about 92 draw calls).
- **Shine** (a graphics switch, Medium, High and Ultra; `shine.ts`). The water, road, terrain and
  actor variants define `SHINE`, and their direct-light step (`RE_Direct`) wraps three's Lambert one.
  After the diffuse light, each light that reaches the face's front adds a glint in two steps:
  `SHINE_GAIN × SHINE_HALF` of the light's colour where the half vector lies within the outer cone
  of the shine normal, `SHINE_GAIN` within the inner one (0.175 and 0.5 on the water and the roads,
  0.06 and 0.4 on the vehicles). The key light (sun or moon, clouded), the 4 headlight spots and
  the street lamps all take it, so the night lights glint with no light added; on the paving the key
  light does not (`SHINE_KEY`), as it would whiten every wet road at once.
  - **How much shines.** The water shines whole. A road shines by its wetness off the snow
    (`wet · (1 − snow)`), so a dry road stays matte, and the terrain does the same where it is paved. An actor shines by its material's own `uGloss`
    uniform, as the lamp materials' `uDay` is one: 1 on `vehicleMaterial`, 0 on `actorMaterial`, the
    blood, the tyre marks and the smoke. So cars glint while people, animals and trains stay matte,
    and a burnt-out wreck goes back to `actorMaterial`.
  - **The streak.** On the road the cone is 8 times longer toward the camera than across
    (`SHINE_STRETCH`), so a lamp's glint draws out toward the viewer.
  - **The sparkle.** Each 0.25 m square of water tilts its shine normal by a lattice hash of its
    place on the map, so the sun lights scattered texels rather than one disc. A wet road's grain
    tilts less and holds still, and a puddle not at all. The water's tilt re-rolls once per tick of
    `uSparkle`, at the square's own offset in the tick: 3 ticks a second of sim time
    (`SPARKLE.hz`), under WCAG 2.3.1's three flashes (`shine.test.ts`). The phase stands still in
    the pause and under `prefers-reduced-motion` (`advanceSparkle`).
  - **No compile.** `uShine` and `uGloss` are uniforms, so the switch compiles nothing, and cars
    share the actor program with the rest. Off, the wrap adds nothing to any light.
  - **With the bloom.** A full glint of the sun can pass full brightness, so with the bloom on it
    spills a faint halo round it as a lamp does ([Bloom](#bloom)): at the Magra's mouth at a clear
    noon the switch then changes 42% of the frame, by 6/255 on average, against 1.5% without.

#### Night lights and glow

Night is lit by a fixed pool of headlights, by every street lamp round the view, and by unlit
glowing materials, all made before the first frame.

- **The headlight pool** (`night-lights.ts`): 4 `SpotLight`s for headlight beams (the first follows
  the player's car, the others the nearest cars with lamps on, taken within 80 m and kept to 110 m).
  The sky host's constructor makes them, and they are never added, removed or hidden after: the light
  counts are in every lit program's key, so changing one would recompile everything, a frame
  hitch. An unused light has intensity 0; none casts shadows; a light hands over to another car only
  after fading out over 0.35 s. Cesena also initializes four fixed stadium spotlights. Their heads
  sit on the exterior towers. Broad, overlapping beams with shallow falloff light the pitch to the
  touchlines, and their intensity and glowing fittings follow the same dusk-to-night lamp factor.
  At High in headless Chrome with Metal, on the same Cesena map at 1280 × 720, a paused frame at the
  stadium took 0.56 ms of GPU time at noon and 0.50 ms at 22:00, versus 0.41 ms at both hours on
  `origin/main` at `e2226e9d`. At the station the times were 0.53 and 0.51 ms, versus 0.51 and
  0.48 ms. These are medians of five 30-frame rounds with each frame timed alone; the comparison
  includes the other Cesena rendering changes, not just the extra spotlights.
- **The lamp field** (`lamp-field.ts` fills it, `lamp-light.ts` holds its textures and GLSL): every
  street lamp round the view lights its street, with no three light. (Until it, 8 `PointLight`s
  stood under the 8 lamps nearest the focus and the rest of a town lay dark under its lit lanterns.)
  - A window of 64 × 64 cells of 8 m round the focus lists in each cell the lamps whose light reaches
    it, 16 at most, and a second texture holds each lamp's place, 512 at most
    (`lamps.map-test.ts` checks both over the map). The window is filled again when the focus has
    moved 32 m or a tile under it came or went, past the frame's edge, and only while the lamps are on: filled by day, it
    held up the first frame.
  - Every weather variant reads its cell at the head of three's light loops and passes each lamp
    through `RE_Direct`, so wet roads streak and vehicles glint. By day (`uLamps` 0) it costs one
    comparison.
  - A lamp shines 10 cd at full night over 18 m, with decay 1 and its glass taken as 2.5 m wide, so the
    wall behind it does not blow out.
  - A quarter of its light comes back off the street and the fronts (`BOUNCE`) on faces that look
    level or down, so a narrow street glows whole while the roofs over it stay dark.
- **The houses' shadows in it** (`lamp-walls.ts`): a lamp's light, its bounce included, ends at the
  houses, at every level of Shadows. Lamps and houses never move, so a third texture holds a table a
  lamp, worked out once from the footprints and eaves within its 18 m, and a fragment reads its own
  direction's entry.
  - A table has 256 directions, 0.44 m apart at the light's end, each with two walls: the nearest
    front of a house taller than the lantern, and the back of a lower one, which the light passes
    over. An entry holds the wall's line and not its distance, so a front seen aslant from its own
    lamp does not shade itself in blocks.
  - Over 10,469 points of ground round Monzone's lamps the tables answer as the straight line to the
    lamp does in all but 0.5%, and over 1,708 points of lit fronts in all but 0.9%
    (`lamp-walls.test.ts`).
  - A lamp keeps its table while it stays in the window. Filling the window takes 30 ms at Sarzana's
    187 lamps after a teleport and 1–5 ms every 32 m of the way after (Node, a developer's Mac).
  - Only houses end the light: garden walls, trees and the hillside do not, and a headlight's beam
    still passes through a house.
- **Shadows in that light** (`src/render/actor-shadows.ts` writes the bodies, `sky/actor-shade.ts`
  holds the shader's side): people, animals, vehicles and train cars shade the street lamps and the
  headlights, with no shadow map, as one a lamp would draw the scene again for each.
  - A body is four boxes cut from the geometry it is drawn with that frame: the two sides of its lower
    part, its middle and its top. So a stride, a fall and a car's cabin show in the shadow. A
    geometry's boxes are kept until its corners are written again.
  - Each frame while the lamps are on, the 96 bodies nearest the focus, within 90 m, go into one
    texture, and beside each light the 16 nearest it into another: within 12 m of a lamp and 32 m of a
    headlight, fading out over the last 3 m and 8 m, where the light itself is faint. A headlight
    casts no shadow of its own car.
  - A fragment follows the ray to each light that reaches it and takes the light only where no box
    stands in between. So the edges are hard, a person between two lamps throws two shadows, and the
    shadow swings round as they walk past. The light the street gives back still reaches it. A body
    never shades itself.
  - The lamps and all these shadows add at most 0.2 ms to a frame's 1.1–1.9 ms in Sarzana and Pontremoli,
    clear and in rain (2026-12-28, headless Chrome, ANGLE Metal, 1280×720, High, medians of 150
    frames each, the switches flipped in turns).
- **The glow layer** (`Sink.glow`, `glow.ts`): half the windows of a building people live or work in
  (a hash per window) add a pane, as wide as the gap between open shutters, or as the glass a roller
  shutter leaves bare; sheds, garages, barns, metati, ruins, building sites, towers, castles and
  buildings out of use add none ([Buildings](#buildings)). A shop's windows are lit whole, and a
  sign adds a pane before its board, its stripe and its cross, each in that part's own colour. Each
  lantern adds its glass. One glow mesh per chunk, unlit (`glowMaterial`, reading `uLamps`,
  `uAmbient` and `uExposure`), casting no shadow. By day the
  panes are not drawn at all (under `uLamps` 0.02), so the windows keep their settled daytime look;
  lit, their colour is divided by the exposure, so a window shines as bright at dusk as at
  midnight. Each lamp's lantern adds 6 glass quads.
- **Street lamps** (`lamps.ts`): OSM has no lamp data (two `street_lamp` nodes in the raw OSM), so
  wall lanterns are placed from the map's roads and buildings: along primary, secondary, tertiary,
  unclassified, residential and service roads, paths and steps (`LIT`; no motorway or trunk road
  runs between houses), about every 28 m, on a house wall that fronts the road within 6 m, with at
  least four buildings within 40 m, ten by a path or steps (a centre's pedestrian streets, which the
  map folds into `path`, and not a footpath by a hamlet), the bracket 4.5 m up between two columns of its openings (`columnsOf`). After them come the platforms'
  pole lamps (`platformLamps` in `src/render/stations.ts`, [Track and
  stations](#track-and-stations)), each `StreetLamp` saying which (`kind`: `wall` or `pole`).
  Placing them reads the terrain and the buildings by every house that fronts a lit road, all over
  the map, so the build places them (`bakeLamps(roads)`, handed the whole map's roads joined from
  the tiles, in its order; it reads the buildings through `buildingsIn`, in the whole map's order,
  so ties resolve as before) and each tile file keeps the lamps that stand in it, each with its
  index in the whole map's list (`TileData.lamps`, the heights in m a.s.l.). A lamp's piece is made
  when its tile comes in (`Pieces.provide`) and keeps its place in the draw order, after the global
  pieces, by that index. The lamp field reads the lamps of the tiles in memory: `lampsIn` (32 m
  cells on the region's anchor, per tile, made on first use) hands each lamp with its id. Bracket, cap, lantern
  body and foot are solid, a pole lamp's grey pole and bracket too; the glass glows.
- **Vehicle lamps** (`actors.ts`): head and tail lamps are a per-model shared child mesh of the
  body (the Ape and the truck have them too), never disposed with a node;
  `vehicleLampMaterials.on` and `.off` share one program, and `DrawSky` picks one per car each
  frame.
- **A train's windows** (`train.ts`, `glow.ts`): every car's window band carries a pane on each
  side, standing out of the body between the side's livery and its doors (so a door keeps its
  own), in the cool white of the saloon's LED light (`cabinLit`); the cab's windscreen and side
  window, the driver's, stay dark. `cabinLightMaterial` is on the lamp program with `uPane` 1:
  under `uLamps` 0.02 it is not drawn, as a house's panes are not, so by day the body's own dark
  window band shows; lit, its colour × `uLamps` × 1.2 (a pane's gain) over the exposure. One more
  draw per car at night.
- **Signal lamps** (`glow.ts`): a train's head and tail lamps and a level crossing's arm lamps
  and road lights shine by day too, so they take `signalLampMaterials`. A lamp shines with
  `uOn · max(uLamps, uDay)` over its day look, its colour × ambient × `uPaint`. `uDay` and `uPaint`
  are uniforms of each material (`uDay` 0 on the vehicle lamps, 1 on the signal lamps), not
  `#define`s, so all five lamp materials (the train's windows too) are one program
  (`uniforms.test.ts`). By day a lit signal
  lamp is its colour × (0.7 × ambient + 3), past full brightness, so the present pass dims it whole and
  keeps its hue: a lit red lamp shows (255, 72, 63) on screen at noon and at night alike. An unlit
  one is dark glass, × 0.25 × ambient (a car's unlit lamp keeps the 0.7 of its paint): a
  trailing cab's unlit head lamps show (134, 132, 127) at noon, where at 0.7 they showed (199,
  197, 189), a white dot as bright as a lit one (255, 252, 242). No light is added: a train's beam
  borrows the headlight pool, and the crossings' lights are emissive only.
- **Lamp beams** (`beams.ts`, a graphics switch, High and Ultra): one `InstancedMesh` of open
  cones, one for each headlight of the pool and each lamp of the lamp field, placed every frame. A headlight's opens 0.3 rad
  round its beam's aim over 16 m; a street lamp's points down, 0.5 rad wide over 5 m, and the
  ground cuts it (depth-tested, writing no depth). Each fades linearly from its lamp, brighter
  through its middle than at its rim (each face by how squarely it faces the camera), in its
  light's colour × the light's share of its full intensity × 0.3 (a headlight) or 0.35 (a street
  lamp) × the air: fog at the focus shows them fully from 0.6, rain and snow (rain + 3 × snow,
  mm/h of water) by the square root of the rate over 4 mm/h (`airFor`). Added to the colour,
  leaving the target's alpha (the water's mirror share, [Post pass](#post-pass)) as it was, and
  divided by the exposure as the lit windows are, so a beam shows as bright at dusk as at
  midnight. Drawn only while the switch is on, the lamps are on and the air is above 0; a dark
  light's cone has a zero scale. The mesh is in the scene from the sky host's construction,
  hidden, so the warm-up compiles its program as it does the hidden crossings'.

#### Rain, snow and lightning

Precipitation and bolts are scene objects the sky host makes, drawn after the world.

- **Rain and snow** (`precipitation.ts`): static buffers of 12,288 one-texel streaks and 36,864
  one- to two-texel flakes (0.84 MB), anchored to the world on the camera plane and wrapped by the
  vertex shader in a box around the focus (the widest zoom's view plus 4 m a side, in 16 m steps),
  so nothing is uploaded per frame and zooming never reshuffles them. The count shown is the draw
  range, from the mm/h at the focus; the fall is integrated on the CPU in float64 from sim seconds,
  slanted by the wind. Over the widest 1080p view the buffers keep thickening past the heaviest the
  weather sends on high ground, 30 mm/h of water: rain to about 57 mm/h at 16:9 and 38 at 21:9,
  snow to about 54 and 33. The flakes are laid in order, so snow under about 11 mm/h (6.5 at 21:9)
  draws only the first 16,384, as before the buffer grew. In this orthographic view rain falls in
  front of what it falls on, so the drops ignore depth.
- **Bolts** (`lightning.ts`): a fixed pool of 3 `LineSegments` in an HDR colour, depth-tested but
  writing no depth; each channel is drawn from its flash's seed and timed at the event's
  `step · STEP.dt`. The scene flash is one smooth pulse per flash, carried by the hemisphere, and a
  new pulse waits at least 0.4 s after the last, so the screen never flickers (WCAG 2.3.1). Under
  `prefers-reduced-motion` the bolt does not flicker and the flash is halved. An in-cloud flash
  draws no bolt, only the flash, and may lie off the map (`farTerrainY` clamps its ground to the
  map's). A bolt's ground is read through `farTerrainY`, the coarse grid's where its tiles are not in
  memory.

#### Shader warm-up and draw order

Every program is compiled before the first frame, and every transparent object has a fixed draw
order.

- `PixelView.compile(scene, extra)` binds the HalfFloat target, then compiles the scene and the
  stand-ins (`src/render/stand-ins.ts`): one tiny mesh per material the world and the actors draw,
  the blood pools' `bloodMaterial` included, built as the real meshes are (vertex colours; a tree
  instanced with instance colours; a car with its lamps off and its x-ray box shown, since a node
  builds its proxy only the first time it shows one, a mesh with lamps on, and meshes with the
  signal lamps on and off), never drawn and freed after. A train needs nothing more: its bodies,
  lamps and x-ray boxes use materials the stand-ins hold, so one first met mid-game compiles
  nothing. The level crossings' nodes are in the scene from the start (`makeEffects`), hidden until
  their ground is in memory; their materials are among the stand-ins'. Without
  the target bound, each program compiled as an sRGB-output twin no frame uses (26 programs at
  ready), and the real one again at the first draw. `stand-ins.test.ts` fails when a material a
  world build, an actor, a driven train with its lamps both ways or a crossing lit and dark draws
  is missing from the stand-ins.
- Transparent objects draw in an explicit `renderOrder` (`DRAW_ORDER` in `src/render/order.ts`),
  so their order never depends on three's sort by distance: blob shadows 0, tyre marks 1, smoke
  (tyres, engines, blasts), the falling leaves and the x-ray proxies 2, a wreck's flames and a
  blast's flash 3, a blast's fireball and embers 4, bolts 5, rain and snow 6, the lamp beams and the
  fireflies 7. The x-ray proxies and
  the ground cover are opaque, and three draws the opaque list by the same order before the
  transparent one: the proxies after the opaque world, the cover (3) after them, so a tuft never
  lights a proxy. The blob shadows draw
  in the tyre marks' material and vertex layout, so their program is the marks' and needs no
  stand-in of its own. The snow tracks share the tyre marks' order and program, and the spray and
  dust the smoke's (`render/trails`); three draws a tie in the order the meshes were made, and the
  tracks are made first, so a skid mark shows over the track it crosses. The lamp beams need none either: their mesh waits hidden in the scene from
  the sky host's construction, and three's `compile` builds hidden meshes too. Nor do the falling
  leaves and the fireflies: both wait in the scene from `makeEffects`, the leaves in the smoke's
  program and the fireflies' points with their own, whether Ambient life is on or off.
- 27 programs at "Press any key" (seed 42, 2026-12-25): the water reflections' depth blocks added 1
  to the 26 before them, drawn once behind the title card whether the switch is on or off; 27 held
  after the switch went off and on in play and behind the settings. 26 before it (2026-12-20): the
  fireflies' points added 1 to the 25 before them, and the falling leaves none; 26 held with 43
  fireflies drawn on a June night by the Magra and with 49 leaves in the air at a wood's edge on 5 November, each after every switch's
  every level set in play and behind the settings; still 26 once the leaves kept the higher alpha
  (a blend, not a program), with 119 leaves in the Windy regime there. 25 before it (2026-12-19):
  the ground cover's `weather-cover` added 1 to the 24 before it, compiled by its stand-in whether
  the switch is on or off; 25 held once the cover had drawn at High, and after every switch's
  every level set in play and behind the settings. 24 before it (2026-12-18): the lamp beams' cones added 1 to the 23
  before them; the sun shafts add none, a branch of the post pass, and Shine none, as the vehicles
  share the actors' program. The water reflections add none either (2026-12-19), a branch of the
  post pass and a line of the water variant, and 24 held after each preset, Shadows level and
  effect switch each way in the dialog and in play. Weather detail adds none (2026-12-19): the
  splashes are a branch of the post pass, the snow tracks a second ring in the tyre marks' program
  and the spray and dust a second pool in the smoke's; 24 held in a storm after each of its levels
  in the dialog and in play, with every preset, Shadows level and effect switch. The bloom's bright pass and blur (one program
  the blur draws with twice) had added 2 to the 21 before them, which were one more than before the blit's split into
  the post and present passes. Still 24 after every graphics preset, every Shadows level and every
  effect switch each way, in play and behind the settings, from a first start at High and from a
  stored Low (2026-12-18: each preset, Shadows level and effect clicked in the dialog, then each
  changed in play; 45 counts each; Shine kept 21 before the bloom, 23 with it and 24 with the lamp
  beams, through every preset and every switch's every level set in play through `gta.graphics`).
  One of them, not in the list below, is the lamp program a second time: each level crossing's
  lenses wait hidden on an empty geometry until their ground is in memory, and three's `compile`
  builds hidden meshes too, so the lamp shader compiles once more without a position or a normal, a
  variant no frame draws. 19 when counted after the see-through cut, still 19 after 15 s behind the
  houses with the cut open (18 before the cut's terrain variant, still 18 after a blast beside the
  player in a night storm; 10 before the day cycle; 16 with it before the wrecks and blasts, still
  16 after a tour of the map's corners, Monte Sagro and Viano at every hour and regime, bolts and a
  night drive): `weather-solid`, `-terrain`, `-cover` (the ground cover's, since 2026-12-19), `-road`, `-water` and `-tree`; `weather-actor` four
  times (people, animals, cars in `vehicleMaterial`, trains, the crossings' arms and blood pools;
  marks with vertex alpha; instanced smoke and the falling leaves; a blast's instanced debris); the
  glow and lamp materials (the vehicle and signal lamps share one); rain and snow; the lamp beams;
  the fireflies' points; the bolts' line material;
  the fire (a wreck's flames, a blast's flash, fireball and embers); the x-ray; two depth programs;
  the post pass, the bloom's bright pass and blur, and the present pass. All but the present pass
  write linear colour into a target.

#### Measured

Measured in headless Chrome (ANGLE Metal, 1280×720, seed 42, dev server), against `main` before
the day cycle:

| Measure | Day cycle | Before |
|---|---|---|
| "Press any key", warm server | 686–751 ms over 8 loads | 687–828 ms over 4 loads |
| programs at ready / after 60 s | 16 / 16 | 10 / 10 |
| JS heap after GC, after 60 s | 99.3 MB, a night storm | 97.2 MB, a clear noon |
| draw calls a frame (scene and blit) | 40, a night storm | 52, noon |
| 60 s of frames | 60 fps, worst 16.8 ms: a settled storm at 23:00, 5 mm/h, lamps on, 10 flashes with bolts | 60 fps, worst 16.8 ms: a clear noon |

A four-minute night drive in the storm also held 60 fps with no frame over 16.8 ms. In Node, 83
chunk builds swept through Monzone take 0.92 ms on average and 2.6 ms at worst, against 0.88 and
2.3 ms before the glow and water meshes and the lamps. With the rivers' level and current (the
water ribbons over the whole bed, with their own attributes), the 121 chunks within 640 m of Monzone
station build in 0.40 ms on average and 2.05 ms at worst, against 0.38 and 1.59 ms before (Node,
the third pass); a minute of a spate on the Lucido with the player swimming in it holds 60 fps
with no frame over 16.8 ms, 19 programs and 72 draw calls (headless Chrome, seed 1).

Running the post pass once per texel instead of once per device pixel (2026-12-14, headless
Chrome, ANGLE Metal, seed 42, `pnpm playtest frames` against `main` at fd63b268, the GPU's own
time per frame by `EXT_disjoint_timer_query_webgl2`, median of 5 rounds of 30 frames) kept every
frame byte for byte and cut the frame's GPU time:

| Spot | 1280×720 (scale 3) | 3840×2160 (scale 8) |
|---|---|---|
| Monzone station, clear noon | 0.875 → 0.537 ms | 3.80 → 2.05 ms |
| Sarzana, a storm at 23:00 | 0.679 → 0.359 ms | |
| Aulla, valley fog at 07:45 | 1.396 → 0.693 ms | 5.83 → 2.22 ms |

`pnpm perf` on the production build held every start-up budget: the desktop's first frame 0.65 s,
p95 16.7 ms, heap 147 MB; the phone's first frame 5.76 s, p95 16.8 ms, heap 149 MB.

The graphics presets (2026-12-15, headless Chrome 159, ANGLE Metal, an M4 Pro, seed 42, dev
server, a clear noon held, the game paused behind the settings) cost this much GPU time for one
`view.render`, by `EXT_disjoint_timer_query_webgl2`: the median of 24 rounds of 30 frames, the
four presets taking turns in one page. The frames lever times one preset a run, and the GPU's
clock between runs moves more than the 0.1 ms between Low and High.

| Spot | Size | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.533 ms | 0.502 ms | 0.508 ms | 2.434 ms |
| Sarzana | 1280×720 | 0.195 ms | 0.272 ms | 0.273 ms | 2.297 ms |
| Monzone station | 3840×2160 | 1.953 ms | 1.893 ms | 1.891 ms | 3.427 ms |
| Sarzana | 3840×2160 | 1.695 ms | 2.005 ms | 1.975 ms | 3.523 ms |

Round by round, Low against High:
- **Sarzana:** Low is 0.08 ms quicker at 1280×720, quicker in 23 rounds of 24. At 3840×2160 it is
  0.26 ms quicker, in 16 of 24.
- **Monzone station:** a tie, Low 0.04 and 0.03 ms slower, quicker in only 10 and 11 of 24.
  - Timed alone, Low is quicker there today (Timing each frame alone, at the end of this
    section). Queued timing turns the result over only at 3840×2160: today it reads Shadows Off
    quicker at 1280×720 too, so what made these runs tie is not known.
  - Medium against High (the same switches before the depth effects) puts the noise at about
    0.03 ms.
  - Off still samples the map in every lit program: only `shadow.intensity` drops to 0, so
    nothing compiles.
  - The blob shadows add one draw.

Timed queued, Sharp's 4096 pass read 1.5–2.0 ms more than Normal's everywhere; timed alone it
costs at most 0.21 ms more (Timing each frame alone, at the end of this section). It also takes
96 MB more of graphics memory in Chrome's GPU process (macOS `footprint`: 195 → 291 MB), back to
195 MB at Off or Normal.

With Shadows Normal, `pnpm playtest frames` is byte-equal to the merge-base at three spots:
Monzone station at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45.

`pnpm perf` on the production build held every budget, three runs each, the merge-base's build
taking turns with it in one Chrome:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.60–0.62 s (0.59–0.64) | 16.7–16.8 ms (16.7–16.8) | 143–144 MB (143–145) | 4.880 MB (4.878) |
| Phone at Medium | 5.62–5.72 s (5.61–5.63) | 16.8 ms (16.8) | 145–146 MB (146) | 4.880 MB (4.878) |

The very first desktop run after the two builds took 1.29 s to its first frame. A fresh Chrome
with either build first did not repeat it.

The depth effects (2026-12-16, the same Chrome, machine and lever, a clear noon held, the game
paused behind the settings, load average 8–9) cost this much GPU time for one `view.render`: the
median of 24 rounds of 30 frames, the four sets taking turns in one page, Shadows Normal in each.

| Spot | Size | Both off | Edge highlights | Ambient occlusion | Both |
|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.424 ms | 0.450 ms | 0.460 ms | 0.473 ms |
| Sarzana | 1280×720 | 0.351 ms | 0.415 ms | 0.469 ms | 0.502 ms |
| Monzone station | 1920×1080 | 0.476 ms | 0.519 ms | 0.548 ms | 0.551 ms |
| Monzone station | 3840×2160 | 1.043 ms | 1.411 ms | 1.536 ms | 1.697 ms |
| Sarzana | 3840×2160 | 1.799 ms | 1.970 ms | 2.102 ms | 2.173 ms |

- **The work is the same at every size.** 1920×1080 and 3840×2160 draw the same 480×270 texels.
  Timing each `renderer.render` alone (12 rounds of 20 frames, Monzone), the effects add the same
  at both sizes: 0.11 ms (edges), 0.17 ms (AO) and 0.22 ms (both) to the post pass, and 0.03–0.05
  ms to the scene pass for the wider margin.
- **How much of that a whole frame shows depends on its size.** The whole frame shows 0.075 ms of
  it at 1920×1080 and 0.63 ms at 3840×2160. Reversing the sets' order gave 1.080, 1.433, 1.598
  and 1.707 ms at 3840×2160. These frames were queued back to back. Timed alone (Timing each
  frame alone, at the end of this section; 2026-12-19, 12 rounds, load average 6–8), both effects
  add 0.076 ms at 1920×1080 and 0.185 ms at 3840×2160.
- **Sarzana costs more than Monzone at 1280×720.** Its roofs, walls and kerbs put more texels next
  to a step that falls away, and only those texels work out a neighbour's normal.
- **Compare numbers only within the page's own view.** At 3840×2160 the merge-base's view,
  timed first in each round, read 0.19–0.30 ms slower than the page's for the same frame (both
  effects off). At 1280×720 the two agree within 0.004 ms. Timed alone, the gap changes side and
  stays up to 0.13 ms (Timing each frame alone).

The presets in turns (1280×720 over 24 rounds, 3840×2160 over 12):

| Spot | Size | Low | Medium | High | Ultra |
|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.481 ms | 0.448 ms | 0.471 ms | 2.116 ms |
| Sarzana | 1280×720 | 0.254 ms | 0.505 ms | 0.685 ms | 2.634 ms |
| Monzone station | 3840×2160 | 1.421 ms | 1.474 ms | 1.851 ms | 3.495 ms |
| Sarzana | 3840×2160 | 1.770 ms | 2.053 ms | 2.218 ms | 3.994 ms |

- **Low is quicker than High** at Sarzana (by 0.43 ms at 1280×720) and at both spots at
  3840×2160 (by 0.43 and 0.45 ms).
- **At Monzone station at 1280×720 the two tie.** Three runs read Low 0.481, 0.479 and 0.415 ms
  against High 0.471, 0.481 and 0.469 ms. The merge-base's own Low read 0.50–0.54 ms there against
  its High 0.42 ms. Timed alone today, Shadows Off is quicker there; queued timing today reads
  it quicker at 1280×720 too, so what made these runs tie is not known.
- **The effects add little to Medium and High there:** 0.026 ms with edge highlights alone, 0.049
  ms with both.
- **The edge test's early-out cut the cost.** The edge test checks that a neighbour falls behind
  the texel's face before it works out that neighbour's normal. That cut Sarzana at 1280×720 from
  0.651 to 0.505 ms at Medium and from 0.769 to 0.685 ms at High, with every frame unchanged.

`pnpm perf` on the production build held every budget, three runs each, the merge-base's build
taking turns with it in one Chrome:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.62–0.63 s (0.62–0.63) | 16.7–16.8 ms (16.7) | 145–146 MB (145–146) | 4.903 MB (4.901) |
| Phone at Medium | 5.64–5.65 s (5.63–5.66) | 16.7–16.8 ms (16.7–16.8) | 147 MB (147) | 4.903 MB (4.901) |

With both effects off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station
at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false`), and at Low in every run above.

Distance haze and the golden hour (2026-12-17, the same Chrome, machine and lever, a clear noon
held, the game paused behind the settings, load average about 9) cost this much GPU time for one
`view.render`: the median of 24 rounds of 30 frames, the six sets taking turns in one page.

| Spot | Size | Low | Medium | High | Ultra | High, no distance haze | High, no golden hour |
|---|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.387 ms | 0.609 ms | 0.632 ms | 0.814 ms | 0.634 ms | 0.633 ms |
| Sarzana | 1280×720 | 0.192 ms | 0.314 ms | 0.448 ms | 2.628 ms | 0.411 ms | 0.387 ms |
| Fosdinovo | 1280×720 | 0.859 ms | 1.349 ms | 1.370 ms | 1.509 ms | 1.368 ms | 1.372 ms |
| Monzone station | 3840×2160 | 0.648 ms | 0.909 ms | 0.952 ms | 1.980 ms | 0.948 ms | 0.950 ms |
| Sarzana | 3840×2160 | 1.403 ms | 2.011 ms | 2.253 ms | 4.234 ms | 2.204 ms | 2.227 ms |
| Fosdinovo | 3840×2160 | 1.104 ms | 1.594 ms | 1.669 ms | 1.833 ms | 1.672 ms | 1.671 ms |

- **Neither effect costs more than the noise.** At Monzone station and Fosdinovo, High with one of
  them off reads within 0.004 ms of High at both sizes. At Sarzana the gaps reach 0.06 ms, but
  its High itself moved by 0.05 ms between two runs of the same sets (0.497 ms, then 0.448 ms at
  1280×720). Each effect is one branch on a uniform and a few operations per texel of the post
  pass, which works out the depth past the focus plane already.
- **Low is quicker than High everywhere:** by 0.25–0.51 ms at 1280×720 and by 0.30–0.85 ms at
  3840×2160.
- **The merge-base's column is not a preset's cost.** The lever copies the page's post cells to
  the merge-base's view once, at the first set (Low), and the depth effects' switches not at all,
  so only the page's numbers are given.

`pnpm perf` on the production build held every budget, three runs each, the merge-base's build
taking turns with it in one Chrome (before lamps were spared the twilight's blue, which adds a
`smoothstep` and a `mix` to the post pass):

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.63–0.65 s (0.64–0.67) | 16.7–16.8 ms (16.7) | 146 MB (146) | 4.921 MB (4.920) |
| Phone at Medium | 5.71–5.75 s (5.70–5.71) | 16.7–16.8 ms (16.8) | 149 MB (148–149) | 4.921 MB (4.920) |

With the new effects off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station
at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,goldenHour=false`), and at Low in every run above.

The bloom was measured on another machine, so compare its numbers only with each other: headless
Edge 159 on Windows, ANGLE D3D11, an AMD Radeon RX 9070 XT, 2026-12-18, seed 42, dev server, the
game paused behind the settings. GPU time for one `view.render`: the median of 24 rounds of 30
frames at 1280×720 and 12 at 3840×2160, the five sets taking turns in one page, Monzone station
and Fosdinovo at a clear noon, Sarzana at a clear 23:00.

| Spot | Size | Low | Medium | High | Ultra | High, no bloom |
|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.230 ms | 0.400 ms | 0.416 ms | 0.450 ms | 0.376 ms |
| Fosdinovo | 1280×720 | 0.338 ms | 0.547 ms | 0.586 ms | 0.595 ms | 0.527 ms |
| Sarzana, 23:00 | 1280×720 | 0.123 ms | 0.268 ms | 0.292 ms | 0.382 ms | 0.229 ms |
| Monzone station | 3840×2160 | 0.281 ms | 0.438 ms | 0.462 ms | 0.523 ms | 0.422 ms |
| Fosdinovo | 3840×2160 | 0.381 ms | 0.594 ms | 0.589 ms | 0.588 ms | 0.596 ms |
| Sarzana, 23:00 | 3840×2160 | 0.210 ms | 0.295 ms | 0.312 ms | 0.442 ms | 0.283 ms |

- **The bloom costs 0.03–0.06 ms**, High against High without it: 0.040–0.063 ms at 1280×720 and
  0.029–0.040 ms at 3840×2160. At Fosdinovo at 3840×2160 the two read within 0.007 ms, under the
  noise. Its three draws run over the ½ and ¼ grids, so their work does not grow with the screen;
  the present pass adds one texture read per device pixel.
- **Low is quicker than High everywhere:** by 0.17–0.25 ms at 1280×720 and by 0.10–0.21 ms at
  3840×2160.
- **Sharp shadows are cheap here too:** Ultra costs at most 0.13 ms more than High, as on the M4
  Pro once each frame is timed alone (at most 0.21 ms; the M4 Pro's queued 1.5–2.0 ms above came
  from the timing).
- Low is byte-equal to the merge-base at every spot and size of these runs.

`pnpm perf` on the production builds, the branch's and the merge-base's in turns in one Edge:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.76–0.79 s (0.75–0.76) | 16.8 ms (16.8) | 146–148 MB (146) | 4.923 MB (4.921) |
| Phone at Medium | 6.74–6.93 s (6.53–7.17) | 33.3–33.4 ms (33.3–33.4) | 148–149 MB (149–150) | 4.923 MB (4.921) |

- **The desktop holds every budget.** These are two runs each. A third pair ran while the map
  tests were running beside it and read 1.02 s on the branch (0.84 s on the merge-base).
- **This machine's phone breaks the budgets at the merge-base too**, under the 4× CPU slowdown.
  In six runs its first frame and its p95 frame broke them every time, and its longest load task
  (165–261 ms) in five. The branch's numbers lie within the merge-base's spread, except in the
  first pair, which ran beside the map tests (p95 50 ms on the branch, 33.4 ms on the merge-base).
  The phone half of the budgets was last shown on the M4 Pro above.

With the new switches off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station
at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,goldenHour=false,bloom=false`).

The sun shafts and the lamp beams were measured with the same Edge, machine and lever as the bloom
(2026-12-18, the game paused behind the settings). GPU time for one `view.render`: the median of 24
rounds of 30 frames at 1280×720 and 12 at 3840×2160, the six sets taking turns in one page. Monzone
station and Fosdinovo at a clear noon; Aulla and the woods south-east of it (-12600, 4700) in the
fog regime at 10:00, where the shafts march; Monzone station in rain at 23:00, where the beams
draw under the platform lamps.

| Spot | Size | Low | Medium | High | Ultra | High, no sun shafts | High, no lamp beams |
|---|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.151 ms | 0.270 ms | 0.275 ms | 0.377 ms | 0.265 ms | 0.276 ms |
| Fosdinovo | 1280×720 | 0.274 ms | 0.447 ms | 0.416 ms | 0.370 ms | 0.413 ms | 0.391 ms |
| Aulla, fog | 1280×720 | 0.110 ms | 0.260 ms | 0.277 ms | 0.375 ms | 0.241 ms | 0.278 ms |
| Woods, fog | 1280×720 | 0.146 ms | 0.253 ms | 0.264 ms | 0.434 ms | 0.260 ms | 0.276 ms |
| Monzone station, 23:00 rain | 1280×720 | 0.160 ms | 0.187 ms | 0.197 ms | 0.197 ms | 0.202 ms | 0.194 ms |
| Monzone station | 3840×2160 | 0.256 ms | 0.370 ms | 0.370 ms | 0.312 ms | 0.365 ms | 0.358 ms |
| Fosdinovo | 3840×2160 | 0.362 ms | 0.387 ms | 0.415 ms | 0.443 ms | 0.404 ms | 0.413 ms |
| Aulla, fog | 3840×2160 | 0.234 ms | 0.313 ms | 0.331 ms | 0.370 ms | 0.316 ms | 0.328 ms |
| Woods, fog | 3840×2160 | 0.231 ms | 0.331 ms | 0.343 ms | 0.342 ms | 0.344 ms | 0.350 ms |
| Monzone station, 23:00 rain | 3840×2160 | 0.263 ms | 0.294 ms | 0.320 ms | 0.292 ms | 0.287 ms | 0.293 ms |

- **The noise is about 0.03 ms.** Two sets that draw the same frame read up to 0.033 ms apart:
  High with and without the sun shafts at Monzone in rain at 23:00 at 3840×2160, where no fog
  lies and the march does not run.
- **The sun shafts cost at most 0.036 ms**, at Aulla in fog at 1280×720 (High 0.277 against
  0.241 ms without them), about the noise. The march is up to 16 shadow-map reads for each fogged
  texel of the post pass, about 100,000 texels at 1280×720 (scale 3). In the woods and at
  3840×2160 the two read within 0.015 ms.
- **The lamp beams' cost is under the noise**: 0.003 ms at 1280×720 and 0.027 ms at 3840×2160,
  Monzone in rain at 23:00, where 12 cones are one draw. Where no beam draws (a clear noon), High
  without them read up to 0.025 ms quicker (Fosdinovo at 1280×720).
- **Low is quicker than High everywhere:** by 0.04–0.17 ms at 1280×720 and by 0.05–0.11 ms at
  3840×2160.
- Low is byte-equal to the merge-base at every spot and size of these runs, and so is the
  "today's frame" set above (with both switches off) at Monzone station at noon, Sarzana in a
  storm at 23:00 and Aulla in fog at 07:45.
- **Ultra against High** moves both ways here (Fosdinovo at 1280×720 read Ultra 0.05 ms quicker):
  as with the bloom, Sharp shadows cost little here, and the gap is noise.

`pnpm perf` on the production builds, the branch's and the merge-base's in turns in one Edge:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.70–0.73 s (0.69–0.79) | 16.9 ms (16.9) | 146–147 MB (146–147) | 4.925 MB (4.923) |
| Phone at Medium | 6.39–6.49 s (6.39–6.43) | 33.1–33.2 ms (33.2–33.3) | 148–149 MB (149) | 4.925 MB (4.923) |

- **The desktop holds every budget** in four of its five runs. The first run of all, right after
  the two builds, read 1.14 s to its first frame; the merge-base's first read 0.79 s, and no later
  run of either repeated it, two of them with the merge-base's build first.
- **The phone breaks its budgets at the merge-base too** on this machine (first frame, p95 frame
  and longest load task, three runs each). The branch's numbers lie within the merge-base's: its
  longest load task 212–219 ms against 213–215 ms.

Shine was measured on the bloom's machine before the bloom was merged (2026-12-18, dev server,
High, the game paused behind the settings): GPU time for one `view.render`, by
`EXT_disjoint_timer_query_webgl2`, the median of 24 rounds of 30 frames, Shine off and on taking
turns in one page.

| Spot | What shines | 1280×720 | 3840×2160 |
|---|---|---|---|
| The Magra's mouth, clear noon | the sea sparkles, 1.5% of the frame | 0.181 → 0.201 ms | 0.272 → 0.268 ms |
| Monzone station, rain at 23:00 | a lamp's streak on the wet road, 0.1% | 0.195 → 0.240 ms | 0.299 → 0.330 ms |

- **It costs at most 0.05 ms.** The glint is a branch on `uShine` and a few operations per light
  in the lit fragments of the water, the roads and the vehicles, at texel resolution, so the
  frame's size changes little.
- **Low is quicker than High** at every spot and size, the four presets taking turns
  (`pnpm playtest frames`, 24 rounds at 1280×720 and 12 at 3840×2160; the lever times each set
  twice a round, and both timings agree on the order):

  | Spot | Size | Low | Medium | High | Ultra |
  |---|---|---|---|---|---|
  | Monzone station | 1280×720 | 0.162 ms | 0.260 ms | 0.263 ms | 0.362 ms |
  | Sarzana | 1280×720 | 0.092 ms | 0.269 ms | 0.233 ms | 0.368 ms |
  | The Magra's mouth | 1280×720 | 0.089 ms | 0.196 ms | 0.202 ms | 0.251 ms |
  | Monzone station | 3840×2160 | 0.276 ms | 0.338 ms | 0.342 ms | 0.286 ms |
  | Sarzana | 3840×2160 | 0.184 ms | 0.290 ms | 0.295 ms | 0.271 ms |
  | The Magra's mouth | 3840×2160 | 0.183 ms | 0.268 ms | 0.246 ms | 0.332 ms |

  Ultra at 3840×2160 read 0.393 and 0.414 ms in the same rounds' other timing at Monzone station
  and Sarzana: on this GPU the noise is as large as the gap between the upper presets.
- **`pnpm perf` on the production build** held every budget on the desktop profile at High, three
  runs: first frame 0.71–0.73 s, p95 16.8 ms, heap 146–147 MB, 4.923 MB downloaded (the
  merge-base's 4.921). The phone profile at Medium broke the first frame, the longest load task and
  the p95 frame on this machine for the merge-base and the branch alike, runs taking turns: first
  frame 6.56–7.76 s against 6.47–7.91 s, longest task 221–268 ms against 216–286 ms, p95 33–67 ms
  against 50–83 ms. The phone's budgets are the M4 Pro's above.

With Shine off, the lit materials draw the merge-base's frames. `pnpm playtest frames` cannot show
it, since both of its views draw the page's own materials. A scratch lever swapped the
merge-base's materials onto the paused scene's meshes instead, and 0 pixels differed in 33 frames:
Monzone station, Sarzana, the Magra's mouth and Aulla at noon, 16:15 and 23:00 in clear weather
and rain, Sarzana in a storm at 23:00, and Aulla in fog from 07:45 to 23:00. Over the bloom's
merge-base, at High with the bloom on, 0 pixels differed in 31 of 32 more: the four spots at noon,
16:15 and 23:00 in clear weather and rain, and Sarzana and Aulla at 07:45 and 23:00 in a storm and
in fog. At the Magra's mouth at 16:15 in clear weather, one texel, 9 of the frame's 921,600 pixels
(0.001%), drew 1/255 greener, in every run and at Low without the bloom too. The same frame was
byte-equal before the rebase, so it is the compiled shaders rounding differently, not light Shine
adds.

The water reflections were measured on 2026-12-19 in headless Chrome 159 (ANGLE Metal, an M4 Pro,
seed 42, dev server, a clear noon held, the game paused). GPU time is for one `view.render`, by
`EXT_disjoint_timer_query_webgl2`: the median of 24 rounds of 30 frames at 1280×720 and 12 at
3840×2160, the five sets taking turns in one page. The spots are Monzone station (-494, 437),
Sarzana (-13599, -5397) and the open sea off the Magra's mouth (-11420, -12560). Chrome reads
slower than the Edge above, so compare within this table only.

| Spot | Size | Low | Medium | High | Ultra | High, no reflections |
|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.405 ms | 0.654 ms | 0.710 ms | 0.853 ms | 0.706 ms |
| Sarzana | 1280×720 | 0.253 ms | 0.672 ms | 0.863 ms | 2.100 ms | 0.862 ms |
| The Magra's mouth | 1280×720 | 0.433 ms | 0.977 ms | 2.482 ms | 3.450 ms | 1.121 ms |
| Monzone station | 3840×2160 | 1.230 ms | 0.956 ms | 1.006 ms | 2.175 ms | 1.011 ms |
| Sarzana | 3840×2160 | 1.659 ms | 1.689 ms | 1.827 ms | 2.970 ms | 1.829 ms |
| The Magra's mouth | 3840×2160 | 1.723 ms | 1.839 ms | 3.114 ms | 4.043 ms | 1.930 ms |

- **The mirror costs where water fills the frame:** at the Magra's mouth, 1.36 ms at 1280×720
  (High 2.482 against 1.121 ms without it) and 1.18 ms at 3840×2160 timed queued, and 0.45 and
  0.39 ms timed alone (High 0.955 against 0.509 ms, and 0.937 against 0.543 ms: Timing each
  frame alone, 24 and 12 rounds, load average 8). That frame is 97% open sea, and each water
  texel's ray marches to the target's top and meets nothing: about 100,000 texels, each reading
  up to 270 depths. A river in a town (Sarzana) costs under the noise in both timings. The target
  is the size of the texels, so the screen's size changes the cost little.
- **A coarser march was tried and dropped.** It read every 4th texel, and every texel of a run
  that started or ended near a drawn surface. Timed queued, that cut the sea's cost to 0.75 ms
  (every 8th: 0.51 ms), but a bare tree's thin branches stand far clear of the ground behind
  them, so it drew the tree's mirror at Sarzana in stripes. Against the fine march in one page,
  1,656 pixels differed, where a step of 1 differs by 9–63 pixels of float rounding. The depth
  blocks (2026-12-25, below) skip empty texels exactly, at the price of a pass, a target and a
  program.
- **Low is quicker than High** at every spot and size except Monzone station at 3840×2160. There
  Low read 1.230 against 1.006 ms, and the merge-base's view read the same way (1.544 against
  0.847 ms). Shadows Off read 0.4–0.5 ms dearer there: Medium 0.952 ms, 1.429 ms with Shadows Off,
  and Low with Normal shadows 0.858 ms. The queued timing caused it, not Shadows Off: timed alone,
  Low is quicker there too (Timing each frame alone, at the end of this section).
- **Ultra's Sharp shadows** read up to 1.2 ms more than High here timed queued, and at most
  0.21 ms timed alone (Timing each frame alone).
- **The merge-base's view differs at the Magra's mouth only in alpha:** 97% of the pixels, by at
  most 102 of 255, which is 0.4 × 255. The frames lever's base view draws the page's water
  material, and the merge-base's present pass hands that material's mirror share to the canvas. The materials
  lever below checks the colour.

With the new switch off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone
station at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false`). The
water material writes its mirror share whatever the switch says. Swapped for the merge-base's on
the paused scene's water meshes, it drew 0 pixels differently in 32 frames: Monzone station,
Sarzana, the Magra's mouth and Aulla (-12975, 5867) at noon, at 16:15 in rain, at 23:00 in a
storm and at 07:45 in fog, each at today's set and at High without the reflections.

The switch changes the frame only on the water. Across 28 previews (Monzone's Via delle Cave
bridge, a Sarzana canal, the pier at the Magra's mouth and pools on a gravel bank at Aulla, at
noon, 16:15 and 23:00 in clear weather and rain, and at 07:45 in fog), no pixel changed more than
2 pixels from the water. The share of the water that mirrors something:

| Spot | Mirrored share of the water |
|---|---|
| Monzone, Via delle Cave bridge | 92–94% |
| Aulla, pools on a gravel bank | 43–51% |
| Sarzana canal | 22–27% |
| The Magra's mouth, open sea | 1.4–2.6% |

`pnpm perf` on the production builds, the branch's and the merge-base's in turns, three runs
each:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.63–0.64 s (0.63–0.72) | 16.7 ms (16.7–16.8) | 145–147 MB (146–147) | 4.927 MB (4.926) |
| Phone at Medium | 5.63–5.78 s (5.65–5.73) | 16.8 ms (16.7–16.8) | 148–149 MB (149) | 4.927 MB (4.926) |

- **The desktop holds every budget.**
- **The phone's longest load task breaks its 200 ms budget at the merge-base too** on this
  machine: 221–233 ms against 223–224 ms. Every other phone number holds.

The depth blocks were measured on 2026-12-25 in a Linux container of 4 cores with no GPU: headless
Chromium on SwiftShader, 1280×720, High, a clear noon held, the game paused. The shaders counted
their own depth reads: a march of a texel a step, against the blocks' march with the reads that write them.
This is the cost of this one pass, not of the frame.

| View (heading 0) | Water, share of the frame | A texel a step | With the blocks | Fewer |
|---|---|---|---|---|
| The Magra's mouth (-11420, -12560) | 91% | 14.51 M | 2.75 M | 5.3× |
| The Magra by Aulla (-13281, 6491) | 73% | 10.90 M | 2.17 M | 5.0× |
| The same, upstream (-13321, 5745) | 49% | 7.67 M | 1.79 M | 4.3× |
| Sarzana's river (-13709, -5158) | 25% | 3.78 M | 0.83 M | 4.6× |
| A lake (625, 20232), heading 2.1 | 75% | 13.61 M | 2.48 M | 5.5× |
| Monzone's river (-483, 370) | 26% | 3.60 M | 0.86 M | 4.2× |
| Monzone, a sloping reach (-751, 474) | 6% | 1.20 M | 0.63 M | 1.9× |
| Aulla, little water (-13418, 5732), heading 4 | 3% | 0.253 M | 0.259 M | none written |
| Monzone station, Sarzana, Aulla | none | 0 | 1,728 | none written |

- **The frame is the same to the byte** as the merge-base's view draws, in all 348 frames compared
  (318 with water in view, a lake's among them): at noon, in rain at 16:15, fog at 07:45 and a storm
  at 23:00, at headings 0, 2.1 and 4, at all three zooms, at 1280×720 and at 1003×617. The last 192
  had the skip's 1 cm to spare and `plus`; the table and the other 156 came before them, and both can
  only step over less.
- **What it costs where it cannot help:** at most 7,528 reads more than a texel a step, in views with
  little water or none: the 1,728 samples and one block read a water texel.
- **SwiftShader's times** are a hint only, as it runs shaders on the CPU. Over 7 rounds of 3
  frames in turns, the Magra's mouth took a median 109.1 ms (100.5–110.2) against the merge-base's
  153.4 (146.3–154.6), and 88 to 89 with the switch off, so the mirror took 20.5 ms against 65.2; the
  Magra by Aulla (-13321, 5745) 138.3 (131.3–141.2) against 161.0 (157.8–163.2), the mirror 10.6
  against 33.3. With no water in view the ranges overlap: Sarzana 140.2 against 131.6 ms, Monzone
  station 222.9 against 214.6. GPU times are not measured.
- **The step has to add the stride as the march does.** A prototype that jumped by the stride times 8
  drew 18 pixels differently, by up to 12 of 255, at Monzone (-483, 370), heading 2.1. The water's
  depths round, so level water's ray drifts too, there by 0.007 texel a step; after 69 steps the
  march's ray stood at column 138.9999 and the jumped one at 139.0002, and the two met neighbouring
  texels. On that frame's depths, worked through in 32-bit floats, 14 rays met another texel with
  the product, and none with the additions.

Weather detail was measured on 2026-12-19, before the review fix in 9d75393a (an alpha and an
outline test in the splashes' early exit, no texture tap), with the same Chrome, machine and lever
as the water reflections, a storm at noon held (the rain the splashes need), the game paused: GPU time for one
`view.render`, the median of 24 rounds of 30 frames at 1280×720 and 12 at 3840×2160, the six sets
taking turns in one page, at the same three spots.

| Spot | Size | Low | Medium | High | Ultra | High, detail Off | High, detail Low |
|---|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.406 ms | 0.485 ms | 0.584 ms | 0.593 ms | 0.545 ms | 0.579 ms |
| Sarzana | 1280×720 | 0.405 ms | 0.787 ms | 0.947 ms | 0.980 ms | 0.931 ms | 0.956 ms |
| The Magra's mouth | 1280×720 | 0.445 ms | 0.778 ms | 2.447 ms | 2.449 ms | 2.443 ms | 2.458 ms |
| Monzone station | 3840×2160 | 1.135 ms | 1.489 ms | 1.639 ms | 1.683 ms | 1.638 ms | 1.701 ms |
| Sarzana | 3840×2160 | 1.655 ms | 1.502 ms | 1.673 ms | 1.630 ms | 1.676 ms | 1.680 ms |
| The Magra's mouth | 3840×2160 | 1.837 ms | 1.607 ms | 3.062 ms | 3.028 ms | 3.048 ms | 3.092 ms |

- **The splashes cost at most 0.04 ms** (Monzone station at 1280×720, High against High with the
  detail Off), and within the noise elsewhere: the hash comes first, and only the 5% of cells
  that splash read their slopes. The paused frame lays no trails, so the table times the splashes
  alone; the trails draw at most 4,096 more quads and 256 more puffs in programs the frame
  already runs.
- **Low is quicker than High** at every spot and size. Ultra costs no more than High in a storm:
  the overcast skips the shadow pass, Sharp's 4096 map included.

With the switch off, `pnpm playtest frames` is byte-equal to the merge-base at Monzone station at
noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off`).
That lever draws both views with the page's materials, so it cannot see the actors' new alpha:
the merge-base's actor materials swapped onto the paused scene's opaque actor meshes drew 0
pixels differently with Weather detail Off, today's set and High's, at the same four spots as
the water reflections' materials check, at noon, 16:15 in rain, 23:00 in a storm, noon in rain
and 07:45 in fog (40 frames). At High in rain they differed at Monzone station by 267–477
pixels: the splashes the merge-base's material let land on the actors there.
Across 28 previews (Monzone's Via delle Cave bridge, a Sarzana canal, the Magra's mouth and
Aulla, at noon, 16:15 and 23:00 in clear weather and rain, and at 07:45 in fog), the switch
changed the frame only in the rain, by single texels on the ground and roofs, and on the water
only where it mirrors nothing.

`pnpm perf` on the production builds, the branch's (before the review fix in 9d75393a, which
adds no load work) and the merge-base's in turns, three runs each, while other work kept the
machine's load average at 13–26:

| Profile | First frame (merge-base) | p95 frame (merge-base) | Heap (merge-base) | Downloaded (merge-base) |
|---|---|---|---|---|
| Desktop at High | 0.61–0.68 s (0.61–0.63) | 16.7–16.8 ms (16.7) | 146 MB (145) | 4.929 MB (4.927) |
| Phone at Medium | 5.96–6.43 s (5.93–6.20) | 16.8 ms (16.8) | 148–149 MB (147–148) | 4.929 MB (4.927) |

- **The desktop holds every budget.**
- **The phone's first frame passed its 6 s budget in 2 runs of 3 on each build** under that load
  (the water reflections' runs read 5.63–5.78 s): the merge-base's too, so this slice did not
  cause it. Its longest load task held (167–172 ms against 167–183 ms), as did every other phone
  number.

Timing each frame alone (2026-12-19, the same Chrome, machine and lever, seed 42, dev server, a
clear noon held, the game paused behind the settings) puts Low below High everywhere, Monzone
station at 3840×2160 included. Until this date the frames lever timed 30 frames queued back to
back. ANGLE's Metal timer adds up the GPU spans of the command buffers inside a query
(`QueryMtl.mm`, `mtl_command_buffer.mm` in ANGLE), and a frame queued behind another overlaps it
on the GPU, so its span takes in its neighbour's work. At Monzone station at 3840×2160, 30 queued
frames of High with Shadows Off took 0.497 ms a frame from the first draw to the last read back,
while their queries added up to 1.633 ms a frame. The lever now drains the GPU after each timed
frame with a 1 px read back, as the game draws one frame a display refresh. High against High
with Shadows Off there, 12 rounds of 30 frames in turns in one page:

| Timing | High | High, Shadows Off |
|---|---|---|
| Queued (the lever before) | 1.012 ms | 1.633 ms |
| Each frame alone (the lever now) | 0.836 ms | 0.620 ms |
| Wall time of a draw and a read back | 1.833 ms | 1.393 ms |

- **Skipping the shadow pass is what read dearer.** Off's three parts timed apart: the pass
  skipped alone read 1.716 ms queued against High's 1.020 ms; the map's darkening at 0 and the
  blob shadows each read within 0.007 ms of High. Timed alone, the skipped pass saves 0.21 ms.
- **The lever's two views still read apart, so compare sets within one view.** At Low both draw
  the same frame byte for byte. At Monzone station at 3840×2160 the merge-base's view and the
  page's read 1.456 and 1.222 ms queued, and 0.532 and 0.526 ms timed alone. Across the three
  runs below, timed alone, the page's view reads from 0.02 ms quicker to 0.13 ms slower. At the
  other sets the merge-base's view reads lower still: the lever copies only the post pass's
  cells into it, so its depth effects and bloom stay off.

The presets timed alone, the median of 24 rounds of 30 frames at 1280×720 and 12 at 3840×2160,
the five sets taking turns in one page, load average 3–4:

| Spot | Size | Low | Medium | High | Ultra | High, Shadows Off |
|---|---|---|---|---|---|---|
| Monzone station | 1280×720 | 0.497 ms | 0.904 ms | 0.882 ms | 0.869 ms | 0.474 ms |
| Sarzana | 1280×720 | 0.343 ms | 0.719 ms | 0.560 ms | 0.726 ms | 0.412 ms |
| The Magra's mouth | 1280×720 | 0.139 ms | 0.342 ms | 0.839 ms | 0.932 ms | 0.585 ms |
| Monzone station | 3840×2160 | 0.524 ms | 0.811 ms | 0.845 ms | 0.969 ms | 0.626 ms |
| Sarzana | 3840×2160 | 0.381 ms | 0.705 ms | 0.741 ms | 0.955 ms | 0.458 ms |
| The Magra's mouth | 3840×2160 | 0.287 ms | 0.476 ms | 0.967 ms | 1.038 ms | 0.662 ms |

- **Low is quicker than High at every spot and size**, here and in two more runs taken while
  other work kept the load average at 6–11: by 0.15 ms at the least (Sarzana at 1280×720, 0.467
  against 0.619 ms).
- **Shadows Off is quicker than Normal everywhere**, in all three runs: 0.15–0.41 ms below High
  in this one.
- **Sharp shadows cost at most 0.21 ms**, Ultra against High.
- **Runs differ by up to 0.77 ms under load** (Medium at Monzone station at 3840×2160: 0.811,
  1.037 and 1.578 ms), so compare sets only within one run. Medium read above High at Sarzana at
  1280×720 in this run, and below it in the other two and in a separate page with the presets in
  both orders (0.390 and 0.375 against 0.414 and 0.438 ms).
- The tables above keep their numbers as measured, queued.

The heap cut (slice 10) changes no draw call, buffer or program: its figures are under [Start-up
budgets](#start-up-budgets). With every new switch off, `pnpm playtest frames` is byte-equal to the
merge-base at Monzone station at noon, Sarzana in a storm at 23:00 and Aulla in fog at 07:45.

The ground cover (slice 11) has its lay time, GPU time, heap, budgets and slowest frame in
[Ground cover](#ground-cover)'s Cost bullet. With its switch off, `pnpm playtest frames` is
byte-equal to the merge-base (42902076) at Monzone station at noon, Sarzana in a storm at 23:00
and Aulla in fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off,groundCover=false`;
2026-12-19, run again after its review's fixes, which test the cover's alpha in the post pass and
draw it after the x-ray).

The ambient life (slice 12) has its gathering, GPU time, heap and budgets in its Cost bullet under
`DrawEffects` ([Rendering](#rendering)). With its switch off, `pnpm playtest frames` is byte-equal
to the merge-base (a5a12195) at Monzone station at noon, Sarzana in a storm at 23:00 and Aulla in
fog at 07:45 (`--graphics
medium,edgeHighlights=false,distanceHaze=false,shine=false,goldenHour=false,bloom=false,weatherDetail=off,groundCover=false,ambientLife=false`;
2026-12-20).

## Audio

The audio schedule (`src/audio/index.ts`) is host code beside render. Its one system,
`Lunigiana/Hear`, reads the player, the vehicles that run, move or burn (with the revs and load the
sim's drivetrain gives for their `Chassis`, speed, pedal and `Damage` at the `Time` step, and
whether their wheels are down), the people on foot (who they are, their mood, who they walk with
and their `Footing`, the player's the ears' on foot), the animals (on theirs too),
every train car by car (its power packs' revs and load from `trainRevs`, its brakes, its cab and
which cars stand in a tunnel), the `LevelCrossings` (whose bells ring, by
`crossingAt`), the `Impact`, `Skid`, `Honk`, `Cry`, `Lightning`, `Explosion`, `Whistle` and
`MeleeSound` events (a
hit with a train in it rewritten as bodies the director knows, `railImpact`), the horn key, the
view's turns (the stereo image turns with the screen), the game clock (the Rome day, the time of day
and the sun's elevation, `skyAt`) and a copy of the `Weather`, and hands them as plain `Heard` data
to the `Audio` service. `main.ts` provides the director (`src/audio/director`, plain TypeScript),
which works out the weather at the ears with the sim's `conditionsAt`, runs the outdoor acoustics,
holds each thunder until its sound arrives, and drives the Web Audio speaker
(`src/audio/speaker.ts`) and its synths (`src/audio/synth`). Talk, animal calls, explosions
and thunder, which are new every time, are rendered in a worker (`src/audio/sound-worker.ts`,
[The sound worker](audio.md#the-sound-worker)), or on the page where there is none. The speaker
starts its AudioContext on the first key, click or tap once it exists (made during the last loading
steps, so normally the one that dismisses the title card), and suspends it while the full map or the
settings are open or the tab is hidden. In dev builds `gta.audio` exposes the speaker, its output
level and the context. Everything else is in [audio.md](audio.md).

## HUD

The HUD (`src/hud`) is plain DOM over the canvas, with its markup in `index.html`. It reads only
the `PlayerView` and `SkyView` inspectors (`src/sim/views.ts`, `hud.update(view, x, y, angle,
yaw, sky)`) and the map; the handling store also reads the `HandlingView` inspector, the dev
sky store `SkyView`, and the dev trains store `TrainView`:

- `PlayerView` returns a `PlayerViewModel`: previous and current pose, velocity, mode (`foot`,
  `driving`, `down`, `dead`), the driven vehicle's label and speed (a car's `model`, for the dev
  teleport's `clearSpot`; `kind: "train"` for a train, its speed toward the active cab's way), the
  player's `Footing` (`z`, m a.s.l.: on foot the ground they stand on; driving a car the ground
  under it on its wheels' ground, `wheelsAt`; driving a train the rail head under the active cab),
  the vehicle or train in reach (label, occupied by a driver, stolen), and the view's quarter
  turns. It includes melee health when below full and distinguishes a knockout from a fatal
  incident. The `Score` is not in it: the HUD shows no score until its design is settled.
- `TrainView` (`src/sim/rail/view.ts`) returns a `TrainViewModel` for the dev trains store, which
  the debug menu's Trains area and `gta.trains()` read: per line the seconds until its next train
  may enter (null when none is due) and the end it enters from; per train its id, label, line, s,
  speed, facing, its AI driver's state, the station it calls at next (or stands at), who drives it
  (`ai`, `player` or `none`) and whether it is stolen; per crossing its centre, road, whether it is
  a foot crossing, its phase and what it shows (`crossingAt`).
- `SkyView` returns a `SkyViewModel`: the game time (`seconds`) and `rate`, the Rome wall clock at
  that time (`local`), the `Weather` value, its seed and day plan included, and what the rivers
  carry (`flow`, m³/s per km² of catchment). Host code calls the
  sim's pure sky functions on it itself (`conditionsAt`, `sunOver`, `describeWeather`, `regimeAt`,
  `untilChange`), so the HUD reads the weather as the physics and the sound do; the month's odds
  are module content, which the menu reads with `oddsAt` at `place()`'s latitude.
- The clock and weather readout (`src/hud/clock.ts`, `.when` in `index.html`): `#hud-clock`, a
  `<time>`, shows Rome's time as a 24-hour "HH:MM" (`clockText`), and `#hud-weather` (`lang="en"`)
  the sim's word for the weather where the player stands and the air's temperature at the ground
  under them, to the whole degree ("Rain · 9 °C", `weatherText`). The ground's height is looked up
  with the place names, after 2 m of movement; the DOM is touched only when a text changes; neither
  is a live region, so screen readers are not told every minute. The top row is a three-column
  grid (`.top`: place, clock, and an empty right column), so the clock stays at the screen's
  centre and a long road name wraps in its own column. At 600 px wide or less the clock moves to
  the top-right corner; under 360 px the clock keeps its narrowest width and the road name may
  break inside a word.
- Killed (mode `dead`), the HUD darkens the screen, the minimap included, and shows "Sei morto"
  (`#hud-wasted`, an alert, so screen readers announce it), fading in over 1 s (at once under
  `prefers-reduced-motion`), until the player is back at the start; the touch controls hide all but
  ↺ and ↻, as on a keyboard only Q and E still act on the game; the full map (M, or a tap on the
  minimap) and the settings (Esc) still open.
- Waiting for a tile ([Host loop](#host-loop)), after 300 ms `hud.loadingMap` shows "Loading map…"
  (`#hud-loading`, `role="status"`, so screen readers hear it politely), in the prompt's panel above
  the prompt; the frame is not drawn meanwhile, so the HUD keeps its last text.
- `boardingAt` (`src/sim/rail/boarding.ts`: the vehicle in reach by `vehicleInReach` in
  `src/sim/body.ts`, else the nearest train door in reach, each only on the level of the player's
  `Footing`, `onOneLevel`) answers both the HUD prompt and the `EnterExit` action, so the
  prompt never offers something the key will not do; so does `boardable` for getting out of a
  train, which only slower than 1.5 m/s lets the player out. The touch controls' action button
  shows the prompt's verb (`actionFor` in `src/hud/hud.ts`).
- Location (`src/hud/location.ts`): the name of the road the player is on or nearest, within 15 m,
  if it has one (tracks and paths skipped, and a class the build does not emit read as a path, so an
  unnamed road never borrows a side street's name), and the district disc from `districtAt`. The
  road is searched among the roads of the player's place (`placeAt`: the tile's vectors, every road
  within 32 m of it), with their names from `MAP.roads`, in the whole map's order, so a tie goes to
  the lowest road index, then its first segment; where that place is not in memory, which never
  happens under the player, it names none. It is told the player's `Footing` (`PlayerViewModel.z`,
  `roadOn`): a bridge or a tunnel `ONE_LEVEL` (2 m) or more over or under it is passed over, and for
  a player that far off the ground at grade (on a deck, in a bore, on a train's bridge) so is a road
  at grade. Someone on a deck or in a bore, out to its verges or its bore's walls and not past its
  road's ends, is on that road, whatever other line lies nearer in plan: by the nearest line alone a
  car by the kerb of the A15's Galleria Albiano read "Via Serra", the road over the hill (issue
  #269). Where two decks or bores overlap (a twin's edge, a fork), it is the one they lie deepest in
  as a share of half its carriageway. Looked up again only after moving 2 m, up or down too.
- The minimap (`src/hud/minimap.ts`) is blitted around the player, 300 m across, turned with the
  view so that screen-up is up, from offscreen canvases of one 2 km tile each. At 0.3 px/m, the
  minimap's own scale (90 canvas px over 300 m, so the blit is 1:1), a tile's canvas is 602 × 602
  px: its 600 px and 1 px past each side, so neighbours overlap under a turned nearest-neighbour
  blit instead of leaving a seam (0.36 MP, 1.45 MB). One canvas of the whole region would pass
  Safari's 16.7 MP limit as the map grows (Lunigiana's was already 2340 × 3000 px, 7 MP). A tile
  is painted from that tile's own vectors (`tileLayers`: its areas (the lakes and river polygons
  over the land, the gravel bars over those and the sea, in `seaDeep`, last, its pieces as one
  fill, as they meet edge to edge on the tile lines; a beach in `sand`),
  water, roads and buildings, every
  one within the tiles' 32 m halo of its square, in the whole map's order, the roads' attributes
  from `MAP.roads`) and the global rail whose boxes reach it (± 1 px and 20 m, the widest stroke's
  half, inside the halo, so the tile holds every feature its canvas can show), in the minimap's
  look (`src/render/map-style.ts`, which the full map's overview and detail share: water in one
  opaque colour at least 1 px wide, since a faded stream showed darker wherever two strokes
  overlapped; a road in a tunnel dashed in its own look along its whole line, its dashes and the
  gaps between them each twice its width and 2 px long from its first vertex, `dashesOf`, so the
  SR445 reads unbroken through its tunnel by Groppoli; a path in a tunnel, as every path, left
  out), on grass over the play area and clipped to it (`MAP.outline`: an area reaches the built
  terrain's box, an L's notch included). It is painted once the player comes within 1 km of it
  along either axis and the tile is
  in memory (`residentTile`): one a frame, nearest first. The minimap never asks for a tile; the
  stream fetches every listed tile within 1 km of the player (`NEAR`) anyway, so painting waits
  only for the download. Only listed tiles are painted (`isListed`), so an L's notch shows the dark
  background. Past 1.5 km it is let go (its canvas set to 0 × 0, since Safari caps the memory of all
  canvases), so at most 9 are kept (≈ 13 MB). The blit draws the tiles within 212 m, the turned
  square's half-diagonal. Painted from the global vectors, a tile took about 3 ms in headless Chrome
  (Monzone's village tiles, -1_0 and 0_0), 1.3 ms (-1_-1, 0_-1) or 0.9 ms (2_-4), where the whole map
  took 18.8 ms; from its own vectors it paints the same fills and strokes in the same order
  (`minimap.map-test.ts`), not timed again in the browser. hud.css shows its 90 px at 180 CSS px
  (120 in mobile mode), and a click or tap on it opens the full map.
- The full map (`src/hud/worldmap.ts`, `#hud-map` in `index.html`): the key labelled M toggles it
  (matched by the character it types, so AZERTY works; non-Latin layouts fall back to the key's
  position) and Esc closes it; repeats and Ctrl/Cmd/Alt chords are ignored. A click or tap on the
  minimap opens it, one on the map closes it, but a click that ends a drag or a pinch of the map
  (one that moved more than 6 px, `TAP_SLOP`) leaves it open. In dev builds a click or tap on the
  play area teleports the player there first, keeping their heading (`pickOnMap` in `hud.ts`,
  `pointAt` in `worldmap.ts` and `mapPointAt` in `map-view.ts`, the same jump as `gta.teleport`,
  where the map is zoomed to), and the header says so; one in the margins, the header or outside the
  outline only closes it. The click's offset is read in the dialog's own box, so it lands true on a
  phone held upright too. It shows the whole area north-up in its own box (the page's, which a phone
  held upright lays out sideways), fitted inside its margins, in a frame round the bounds. It zooms
  and pans (`src/hud/map-view.ts`): the mouse wheel zooms about the cursor (e^(−deltaY / 500) a
  notch, a trackpad's pinch, which Chrome sends as a wheel with Ctrl, e^(−deltaY / 100)), a pinch
  zooms about the fingers' midpoint and pans with it, and a drag with the main button or one finger
  pans; the header names the gestures. Each opening shows the whole map again. Zoomed in, the map
  fills the room inside the margins and never pans past its own edges, and along a side where it
  still fits it stays centred; the frame is drawn round the part on screen, the north arrow and the
  scale bar stand at that part's corners, and only the places on it are named, so zooming in names
  the ones the whole map leaves out. Cesena's landmark labels appear from 0.3 px/m
  (`LANDMARK_SCALE`), so they do not crowd the regional overview. The most zoom is 2 px/m
  (`MAX_SCALE`: 1 km 2000 px). The scale bar is 1 km, or, once that
  passes 160 px, the longest of 500, 200, 100 and 50 m that does not. A gesture repaints at the next
  animation frame, the overview's part under the frame drawn alone. hud.css gives the dialog
  `touch-action: none`, so a desktop touch screen's pinch and drag move the map and not the page.
  The overview's lines are baked as wide as the whole map needs them (a road at least 7.5 overview
  px, tens of metres at the whole map's scale), so zoomed in they would grow wider than the villages.
  Once the frame shows 64 km² or less (`DETAIL_AREA`, 16 tiles' worth: from 0.107 px/m at 1280 ×
  720, 0.058 on the phone and 0.167 at 1920 × 1080), the detail (`src/hud/map-detail.ts`) paints the
  tiles under the frame over it from their own vectors, in the overview's look at screen resolution
  (`paintMap` with `overviewRoad`: roads 1.6 times their width, or `OVERVIEW_MIN` px, whichever is
  wider), each clipped to its own square on whole device pixels so no seam shows the overview
  through. A tile in memory lends its vectors (`residentTile`); any other is downloaded (`tileUrl`,
  the stream's own files, which the browser caches) and only its JSON line and its first section,
  the vectors' coordinates, read (`tileFileVectors` in `src/sim/map/tiles.ts`, which refuses a tile
  from another build as `provideTile` does), the vectors kept while the map is open (past 16,
  `KEPT`, those off the frame go first) and let go when it closes. The detail is painted once for
  the frame as it stands and again 120 ms (`SETTLE`) after the map last moved or a tile came; in
  between, it is drawn moved and scaled with the gesture over the overview. The map itself is
  the build's overview, a picture of the whole play area (`overview.png` beside the map's tiles,
  [map.md](map.md#the-overview)): drawing it from the vectors would need every tile's at once, and
  the game holds only those round the player. The overview is painted in the minimap's layers and
  order (`paintLayers` in `src/render/map-style.ts`, on grass over the play area and clipped to it,
  transparent outside it), but roads light (motorways and trunk roads yellow) and at least 1.5–3 px
  wide by class (`OVERVIEW_MIN`: 3 motorway and trunk, 2.5 primary and secondary, 2 tertiary) so the
  network reads; both paint the roads narrowest class first, so the main roads lie on top at
  junctions and overpasses. Its look is that of a map about 820 CSS px on its long side, painted at
  5 overview pixels a CSS pixel (`OVERVIEW_RATIO` 5 in `src/tools/overview.ts`, about
  `OVERVIEW_SIDE`, 4096 px, on its long side), and it is drawn scaled to the fit and smoothed
  (`imageSmoothingQuality` "high"). So its lines are as wide as the live paint drew them before the
  overview on a map that long, scale with the map elsewhere (narrower in a 1280 × 720 window, wider
  in a 1920 × 1080 one), and are antialiased where the live paint drew them crisp at screen
  resolution. The first time M opens, the small overview downloads and is shown
  ([map.md](map.md#the-small-overview)), then the overview's own file downloads behind it
  (`overviewPicture`): 777 kB, then 8.0 MB. From the key to the picture took 0.76 s at 1.5 MB/s and
  100 ms of latency and 2.46 s at 0.4 MB/s and 400 ms, against 5.69 and 20.68 s with the overview
  alone (one run each at 1280 × 720, headless Chrome on a 4-core machine with no GPU, 2026-12-25).
  The overview is decoded and takes the small one's place only once the map is shown at more than 1
  device pixel for 1.5 of the small one's (`SHARP`): zoomed in past 2.3 times at 1280 × 720 and 1.4
  at 1920 × 1080, or at once in a window whose map is over 1,280 device pixels wide. If the small
  one does not come, the overview is shown as soon as it does; if the overview does not, the small
  one stays. A failed download is tried again at the next opening; the overview's also at the first
  zoom that wants it, if it failed before the map was shown that large, so on a map that wants it
  from the start only the next opening does. Each is decoded with `createImageBitmap` at each
  opening that shows it and released when the map closes (`overviewBitmap`): decoded, a picture
  holds 4 B a pixel, 63 MB for Lunigiana's overview and 15.7 MB for its small one. The frame, the labels, the
  north arrow, the scale bar and the player are painted live at screen resolution over it. It names
  the OSM towns, villages and hamlets (`place=*` POIs, localities left out), then the peaks inside a
  HUD landmark district of their name (Monte Sagro, Pizzo d'Uccello...), once per place: two of one
  name within 1 km (`SAME_PLACE`) are one (OSM's two Argigliano nodes, 198 m apart), farther apart
  two (Sarzana's village Castello and Bagnone's hamlet: once per name, the hamlet's lower OSM id had
  taken the village's label). A peak is named only inside its own landmark's disc (`PLACES` in
  `worldmap.ts`): OSM names five peaks Monte Grosso, and read by the landmark's name alone,
  Sarzana's Monte Grosso (issue #20) would have put its label on the first of them, Fivizzano's. A
  town's name is 16 px and a village's 14 px, both yellow capitals, and a hamlet's or a peak's 11 px
  and white. A village's name is smaller than a town's because at 15 px or more every side of Piano
  di Valeriano's 18 letters (below) covers another town's or village's dot at 1280 × 720, so no
  placement names them all. A name goes above its dot, else below, right or left of it; a town's or
  a village's may also take the corners round it (above or below it, to the right or the left),
  which the dense villages of the plains need. A hamlet's or a peak's keeps the four sides: with the
  corners too, more names fit, but round Monzone the hamlets take each other's room and Campiglione,
  which the user asked for, goes. A name slides across to stay inside the frame. Where that leaves
  out a town, a village or the player's place and the whole map is narrower than the room within
  the margins (`room` in `map-view.ts`'s fit), the names are placed again with theirs free to slide
  out into the side margins, and that stands if it leaves fewer of them out. A hamlet's or a peak's
  name always stays inside the frame across (sliding them into the margins too, the phone drew
  Monte Borra Grande, Cima Belfiore and Monte Tondo wholly outside it). Zoomed in, the frame fills
  the room across. The places the user asked the map to name (`ASKED` in `worldmap.ts`: Monzone,
  Equi Terme, Gragnola, Colognola, Campiglione, Viano, Vinca, Ugliancaldo, Tenerano, Monte Sagro
  and Pizzo d'Uccello) are placed with the majors, ranked between the towns and the villages
  (`VILLAGE − 0.5`), and a hamlet's or a peak's name among them may take the corners round its dot
  as a village's does (the user's choice on issue #21): placed after the villages (`HAMLET − 0.5`,
  issue #22's rank), Colognola found no side free of the villages round it at 1920 × 1080 on a
  taller map. The majors among them keep their own ranks. A small screen names the rest of the
  places with the zoom, not with smaller labels (the user's choice): the whole map fitted names
  every town on every screen, and zoomed on a place it leaves out, the frame names it
  (`worldmap.map-test.ts` checks both, and that some are left out, so it checks something). The
  placement lives in `src/hud/labels.ts`, which reads no map: `worldmap.ts` hands it each place as
  a `Label`, its rank (the order labels are placed in, the player's place first), whether it is a
  major (the player's place, a town or a village) and whether it is a first (`first`: the player's
  place or a town), its dot's box and the boxes its name may take, best first. `placeLabels` places
  the majors first, together: the place named after the player's district (the one the header
  shows), the towns and the villages, the label with the fewest free sides next (the earlier on a
  tie), so a name with room to spare does not take another's last side. A side is free when it
  overlaps no name or dot placed, the north arrow, the scale bar, its own dot or the dot of a major
  still to place (a name over a dot reads as that place's), and of its free sides a major's name
  takes the one that takes the least room from the hamlets and peaks (`roomTaken`: each of their
  sides it overlaps, and all of a place's when it covers its dot), the earlier on a tie. When that
  leaves out a town or the player's place, the majors are placed again rank by rank, the player's
  place, the towns, then the villages, each name on its first free side clear of its rank's dots
  still to place, and that stands if it names more of the firsts, the towns and the player's place,
  so a crowded map (a phone) names the place the player is in and the towns before the villages. A
  village left out alone, or a player's place no order names, keeps the majors named together:
  sending them all rank by rank then left out more villages. The hamlets, then the peaks, always go
  after, rank by rank in the same way. A place with no side free, or whose dot lies under a name or
  dot placed, the north arrow or the scale bar, is left out with its dot. The side that leaves the
  hamlets the most room is seldom the one above: taking each major's first free side instead named
  fewer names, and Tenerano, which the user asked for, went at 1280 × 720. The names go one by one,
  each on the side best then, so where a placement naming every village exists it can miss it, and
  a small screen showing the whole map leaves villages of the plain unnamed; zoomed in, it names
  them. A player elsewhere can cost villages their names, as their place's name joins the majors.
  Cima Belfiore's dot lies under the north arrow, so it is not named even for a player on it (the
  header names it). Chrome measures and draws a canvas's text with the canvas's CSS
  letter-spacing, so hud.css gives the map's canvases none: with the HUD's 0.06 em each name was
  0.9 px a letter wider than the tests measure it, measured and drawn alike, so the game named
  fewer places than the tests check. `placeGroup` (`labels.ts`, which places one group: the majors
  together, or one rank) counts the free sides once a group and keeps the counts up to date:
  counted afresh at every step, the placement took ten times as long. It files the boxes by the
  16 px rows they cross (`filed`), tests each only against those level with it, and drops at once
  the places whose dot something taken covers, with their sides. A zoom or a pan places the labels
  again every frame. With every box tested against every other, placing the whole map's 626 places
  took 42.1 ms at 844 × 390 and 40.7 ms at 1280 × 720 in Node (medians, on a 4-core container,
  2026-12-26); it takes 6.2 ms and 8.8 ms. The browser measures each name once (`widthOf` in
  `worldmap.ts`), where the whole map took 1253 measurements a frame: neither the pixel ratio nor
  the zoom moves a width, and the font is the system's, so none arrives late. The player is a red
  arrow in a red ring (no label is red), drawn on its own canvas over
  the map, which a timer shows and hides every half second ([Host loop](#host-loop); steady under
  `prefers-reduced-motion`; zoomed away from the player, it
  is not drawn), with a scale bar and the player's district in the header. It is repainted on open,
  on resize, when the pixel ratio changes, when either overview arrives while it is open, and at the
  next frame after a zoom or a pan. The dialog takes focus when it opens, so screen readers announce
  its title and the district. The data credits (`.credits`) show along its bottom edge; hud.css
  hides them while the map is closed, so play keeps a clear screen.
- The settings (`src/hud/settings.ts`), in every build: Esc opens and closes them, except that
  Esc closes the full map first while it is open, and does nothing on the title card. In mobile
  mode the pause button (`#hud-pause`, II, top right) opens them, and Resume
  closes them; the button gives up focus before the dialog opens, so closing it does not leave
  focus on the button for Space (the handbrake) to click again. The title stays at the top and
  Resume at the foot, and the body between them (the sections and the data credits) scrolls when
  the screen is short, so Resume is always one tap away (a touch screen has no Esc): on an
  844 × 390 screen the body overflows, and mobile mode sets it in smaller type. They pause
  the game as the map does, the last frame drawn dimmed behind them (drawn again when the window
  is resized or a graphics setting changes: the sky host's draw, the blob shadows, then the view).
  Their Gameplay section holds "Vehicle physics": a radio button for each preset
  (`HANDLING_PRESETS`, with its description), the current one checked, and none with a Custom note
  when the knobs match no preset ([gameplay.md](gameplay.md#presets)). Their Graphics section
  holds a radio button for each graphics preset (`GRAPHICS_PRESETS` in `src/render/graphics.ts`,
  with its description) and under it a row per graphics switch, each level with its "what you
  see" line: Shadows' radio buttons (Off, Normal, Sharp: [Lights](#lights)), then an Effects
  checkbox for each on/off switch (`EFFECT_ROWS`: Ambient occlusion, Edge highlights, Distance
  haze: [Post pass](#post-pass); Shine: [Surface weather](#surface-weather); Reflections,
  Golden hour: [Post pass](#post-pass); Bloom: [Bloom](#bloom); Sun shafts: [Post
  pass](#post-pass); Lamp beams: [Night lights and glow](#night-lights-and-glow); Ground cover: [Ground
  cover](#ground-cover); Ambient life: the falling leaves and the fireflies, under `DrawEffects` in
  [Rendering](#rendering)), then Weather
  detail's radio buttons (Off, Low, High: the rain splashes in [Post pass](#post-pass), the trails
  in [weather.md](weather.md#what-it-looks-like)). With Shadows Off the Sun shafts checkbox is
  disabled, and its line says it needs Shadows (`whyBlocked`). A set of switches no preset sets
  checks no preset and shows a Custom note.
- The graphics store (`src/hud/graphics.ts`) holds the player's graphics switches and applies them
  (`applyGraphics`: the sky host's Shadows level and its Sun shafts and Lamp beams switches, the
  blob shadows, the post pass's depth effects, water reflections, rain splashes, distance haze and
  golden hour, the lit materials' `uShine`, the bloom's switch, the trails' Weather detail
  level, the world's ground cover (`World.groundCover`) and the ambient life (`AmbientLife.show`)) at once and on every change. It keeps them in `localStorage` under
  `gta-lunigiana/graphics`: a preset's name while the switches match it, else the switches. No two
  presets set the same switches, so the preset shown is the one the switches
  match (`presetOf`): High with Ambient occlusion unchecked is Medium. A first launch starts at
  Medium in mobile mode (a coarse pointer) and High elsewhere; a stored choice it cannot read (an
  unknown preset, a missing or unknown switch, a value of the wrong kind) falls back to that preset
  switch by switch; where the browser blocks storage the choice lasts until a reload. It is host
  state, never in a save.
- The handling store (`src/hud/handling.ts`) holds the player's handling for the settings and the
  debug menu, so both show the same choice: it sends each change as `SetHandling` events and
  keeps it in `localStorage` under `gta-lunigiana/handling`. A preset is stored by its name, so a
  preset retuned in a later build reaches the player; knobs set by hand are stored as the knobs.
  At load it sends the stored handling before the first step.
- The combat subtitles checkbox keeps its on/off choice in `localStorage` under
  `gta-lunigiana/combat-captions`. With storage unavailable it lasts until a reload.
  Subtitle timing follows the AudioContext clock so both speech and text pause together.
- While the full map or the settings are open, or a tile the next step reads is still downloading
  ([Host loop](#host-loop)), the host pauses the game: `pausable`
  (`src/hud/hud.ts`) skips the sim update and `main.ts` skips the frame
  (no world render, so actors do not jitter between `PrevPose` and `Pose`, and no audio tick) and
  suspends the AudioContext (`speaker.pause`). With no update the game clock stops too. Each
  skipped update drains the controls' press edges, keys and touch, and so does waking the loop, which
  rests while a paused frame has nothing to do, so a key tapped on the map (F,
  Enter) does nothing on resume, while a key held through the pause is still held.
- The debug menu exists in dev builds only: `main.ts` loads it inside its `import.meta.env.DEV`
  block, beside the Ritmo monitor, so production builds leave it out. P or the Debug button beside
  the Ritmo monitor's (bottom left; under the minimap in mobile mode, off the touch controls and
  the clock) opens and closes it, and keys pressed inside it do not reach the game.
  `src/hud/debug.ts` is the shell (the panel, its keys and styles, focus on the first control at
  open); it holds four areas, each a `section` under an h3 heading, whose readouts refresh in an
  animation-frame loop that runs only while the menu is open and never moves a focused slider or
  date input:
  - Time (`debug-sky.ts`): the rates Stopped, Normal (a game minute a second), ×10 and ×60, a
    time-of-day slider, a date, and Sunrise and Sunset buttons from the sim's `sunTimes`, with the
    sun and moon read out.
  - Weather (`debug-sky.ts`): Auto and a button for each regime (`REGIME_SPECS`), "Settle now",
    readouts of the regime (and when the day's plan next changes it, `untilChange`), the air, the
    ground, the snow line, the wind and the sky where the player stands, and the weather seed in
    hex (`seedText`); then an Odds group, an h4 headed with Rome's month ("Odds (October)"), a line
    naming the map's latitude, and one row per `DayOdds` field from `oddsAt` through `oddsReadout`,
    snowfall at the player's ground height ([weather.md](weather.md#the-hud-and-the-dev-menu)).
    Over the paused map a regime sent but not yet taken reads "(on resume)".
  - Handling (`debug-handling.ts`, [gameplay.md](gameplay.md#handling)): a button for each preset,
    Custom shown when the knobs match none, and a control for every knob. It reads the handling
    from the store, not from the game: the game applies a `SetHandling` event only on its next
    step, and not while the full map or the settings pause it, so reading the game could show and
    store a stale value. What it sets goes through the store, so the settings show it and a reload
    keeps it.
  - Trains (`debug-trains.ts`): "Call trains now" (`#debug-trains-call`, the trains store's
    `call`), then readouts of each line, named by its first and last stations ("Equi Terme –
    Gragnola"), or, where those are one, by its one station and the compass points its ends lie
    toward ("Aulla Lunigiana, north – south": `endsOf`), with when its next train is due (in real seconds) and the end it enters
    from, named the same way ("the Gragnola end", "the north end");
    each train by its entity id, with its model, line, km along it (on a run-out, how far short of
    its start or past its end), speed forward or backing up, the end it faces, who drives it (an
    AI driver and its state, the player, or no one), whether it
    is stolen and the station it calls at next or stands at; and each level crossing by its road,
    with its phase, its arms' share down, its road light and its bell. Nothing in it names a line,
    a station or a crossing of this map: they come from `MAP.railway`, `LINES` and `TrainView`.
- The sky store (`src/hud/sky.ts`, dev builds only) holds the clock and the weather for the debug
  menu and for `gta.sky` in the console, so each shows what the other set. It checks a request as
  the sim does (`setClock`, `isRegime`), sends `SetClock` or `SetWeather`, and shows what it sent
  only until the game has stepped (the game takes requests on its next step, and not while
  paused), then the game's own state, whoever set it: the host holds the clock behind the title
  card, so it reads Stopped there. `heading()` is the regime the weather moves toward: the one held,
  else (Auto) the game's, or, while a hand-back to Auto has not been taken yet, the day's plan's
  regime now (`regimeAt`); "Settle now" sends one request, `{ regime, settle: true }` with the
  regime held, or in Auto `{ regime: null, settle: true }`, which hands the weather back to the
  day's plan settled on its values. It stores nothing: the clock and the weather are saved sim
  state.
- The trains store (`src/hud/trains.ts`, dev builds only) holds the railway for the debug menu's
  Trains area and for `gta.trains` in the console: `now()` reads `TrainView`, and `call()` sends
  `SetTrains`. Until the game has stepped (the view reads saved state only, so it changes only on a
  step) `now()` shows the call taken, each line it reaches with its next train due now, by the rule
  `ApplyTrains` applies (`takesCall` in `src/sim/rail/dispatch.ts`); so over the paused map the
  menu shows the trains called. It stores nothing: the service is saved sim state.
- Mobile mode: an inline script in `index.html`'s head marks the page `touch` when a touch screen
  is the main pointer (`(pointer: coarse)`), before the first paint, so the title card shows right.
  hud.css then shows the touch controls and a smaller HUD (the minimap top left, the pause button
  top right, the speedometer
  and the full map's credits between the left controls and the right ones) and hides the key
  prompt: the action
  button shows its verb, without the vehicle. The card trades its key list for three touch hints and
  "Tap to play", and hides on the tap's click, not its press, so the click cannot land on the
  minimap under it. The keyboard keeps working. In headless Chrome emulating an 844 × 390 phone at 3× on an M4
  Pro, the view is 633 × 293 texels and runs at 60 fps with no frame over 30 ms while the stick is
  held; no real phone has been measured.
- Touch controls (`src/hud/touch.ts`, `#hud-touch`): Ritmo's `Touch` tracks the fingers on the
  canvas. On foot, a thumb on the left half brings the stick under it (full tilt at 56 px), and
  Run shows on the right. In a car the stick goes, and buttons hold the arrow keys like the
  keyboard: ◀ and ▶ on the left steer, Gas and Brake take the bottom right, and Hand brake, the
  action button and Horn a row above them. In a train, which has no steering, ◀ and ▶ hide
  (`draw` sets `data-vehicle` to the view's vehicle `kind`, and hud.css hides `.steer` under
  `train`); the rest stay. The action button shows only when it would act; ↺ and ↻ only out of a
  car (driving, the view follows it). Grab and Insult move left on short play areas to clear
  the turn and pause buttons, including when the page is rotated. The zones are read from the drawn
  buttons on every snapshot and every new touch, so they follow hud.css, the mode and the vehicle:
  a control they hide is
  `null`, and `Touch` lets go of it under a thumb that stays down, so its key releases once.
  `withTouch` turns them into keys ([Input](#input)).
- Landscape only: a phone held upright lays the page out sideways (`width: 100dvh`, the height
  Safari's toolbars leave) and turns it a quarter clockwise, to be held sideways (hud.css). The
  renderer and the full map size to the page's box, not the window, and each touch is turned back
  through the inverse of the page's transform about its origin (`unturn`) before `Touch` reads it.
  The settings dialog opens in the top layer, which the page's turn does not reach, so it turns
  on its own.
  On the first tap's click, `holdLandscape` asks for the full screen and then locks the screen to
  landscape, which Android grants; iPhones grant neither to a page, so the page turns itself there.
  It waits for the click because the full screen uses up the tap's user activation, which the
  speaker needs first, on the `touchend`, to start the sound.

## Checks

`pnpm check` runs the format, type, lint, test, long-test and map-test gates in that order; CI runs
them as jobs side by side ([CI](#ci)), and git hooks run the first three before a commit or push.
The lint and the tests read the built maps, which are not in git: CI restores them from its cache,
or builds them from the pinned inputs and checks a second build on another runner matches
([map.md](map.md#pinned-inputs-and-ci)).

- `oxfmt --check` (`.oxfmtrc.json`): no semicolons, double quotes, 100 columns, sorted imports,
  over the code, JSON, YAML, HTML and CSS. Markdown is skipped: oxfmt pads every table cell to
  its column's width, which turns the docs' long tables into rows hundreds of characters wide,
  and the docs keep their own wrapping (see CODING_STANDARDS.md). `pnpm format` rewrites the
  files.
- `tsc`: strict TypeScript with `noUncheckedIndexedAccess`, no emit.
- `oxlint --deny-warnings --report-unused-disable-directives` (`.oxlintrc.json`), type-aware
  through `oxlint-tsgolint`:
  - the `correctness`, `suspicious`, `perf` and `pedantic` categories as errors, minus the rules
    whose fix would change behaviour (`| 0` wraps to int32 in the seeded generators,
    `Math.trunc` does not), that misread the code's idioms, or that only restyle it; each turned
    off with its reason beside it in the config;
  - a few style rules on top: `eqeqeq`, `prefer-const`, `object-shorthand`, `prefer-template`,
    inline `type` imports, `no-explicit-any`, `prefer-optional-chain`, `prefer-nullish-coalescing`
    (a string's `||` still treats `""` as absent), `switch-exhaustiveness-check`,
    `import/no-cycle` and `node:` imports;
  - `max-lines` at 500 code lines a module, blank lines and comments not counted (tests exempt);
    five modules over it when the limit came down from 700 keep 700 in an override until each is
    split (`src/sim/testing.ts`, `src/sim/systems/perceive.ts`, `src/sim/systems/traffic.ts`,
    `src/tools/features.ts`, `src/tools/region.ts`), and the list only shrinks;
  - `node:test`'s `test` and `describe` may float their promises; any other promise is awaited or
    `void`ed;
  - the Ritmo plugin everywhere: `handle-tick-result`, `prefix-descriptor-and-system-names`,
    `use-cell-value`;
  - the project's own plugins in `lint/`, one file each, named after its plugin (a unique name,
    never a shared project-wide one): `test-files/in-tests-folder` (`lint/test-files.ts`) fails a
    `*.test.ts` or `*.map-test.ts` that does not sit directly in a `__tests__` folder;
  - in `src/sim/**`: `use-clock-for-time`, `use-random-for-randomness`, `use-ops-for-math`,
    `keep-simulation-headless`, `no-infinity-in-simulation-data`, and a ban on importing
    `render`, `hud`, `audio` or `main.ts`;
  - in `src/audio/**`: a ban on importing `hud` or `main.ts` (they wire the audio host, never the
    reverse).

  A rule broken on purpose takes an `oxlint-disable-next-line <rule> -- <reason>` comment.
- `ritmo-devtools lint src/lint.ts`: loads `lintTarget` and lints the `setup`, `update` and
  (described, not run) `render` and `audio` schedules. Any warning fails: without the audio schedule
  described, `Cry`, which no sim system reads, would be `event-never-read` (`CrashDamage`,
  `Perceive` and `Startle` read `Impact` in `update`, `Perceive` and `Animals` read `Honk` and
  `Whistle`, which the audio's `Hear` reads too; `Lightning` has two readers, the render's `DrawSky`
  and the audio's `Hear`). `lintTarget` declares `SetHandling`, `SetClock`, `SetWeather`,
  `SetTrains` and `SetPlayer` host events (`hostEvents`), since only the host sends them; undeclared
  they would be `event-never-written`. It also fails if a module the sim loads is not covered by the
  oxlint simulation override.
- `knip --exports` (`knip.jsonc`): fails on an export, type or enum member that no other module
  imports, starting from the entry points the config lists (the two pages, `src/lint.ts`, every
  test tier and each script run with `node`). Such an export is deleted, or loses its `export` when
  its own module uses it; a new script run with `node` joins the entry list, or the exports only it
  imports read as unused.
- `node --test` over every `*.test.ts` in `src`, `lint` and `.claude/hooks`. A test lives in a
  `__tests__` folder beside the module it tests (`src/sim/route.ts` is tested by
  `src/sim/__tests__/route.test.ts`; `test-files/in-tests-folder` enforces it). Beside the unit
  tests, these guard the architecture (where a module's long ones sit in its `*.long-test.ts`, run
  by `pnpm test:long` below, both files are named):
  - `determinism` (`src/sim/__tests__/index.long-test.ts`): `Determinism.check` runs a 600-frame
    scripted
    joyride twice, with the handling off its real values (`SetHandling`), the clock at ten game
    minutes a step (`SetClock { rate: 600 }`: 100 game hours of weather, its days planned from the
    weather seed, the roads wetting and drying under the car), a car crashing into a house wall to
    drive on misfiring and a wreck blowing up beside a passer-by, and requires identical state,
    transient components included. Its cast reaches the population's state: a mother, her son and
    their dog on a lead come on a man lying dead (shocked, they run), a cat sits across the street,
    and `PopulateParked` parks cars 90–300 m round the player (`Parked`) and takes a parked car's
    wreck out of view, its spot then empty for good (`Parking.wrecked`).
  - `saves`: a snapshot taken mid-joyride, with a changed handling, the clock at rate 600, a forced,
    settled thunderstorm, cars parked round the player and the wrecked spot kept empty
    (`Parking.wrecked`), goes through JSON, restores into a fresh runtime of another seed (its
    streams and `Parking` come from the save), and plays on identically for 1,200 frames, its
    lightning included (some, and the same); so does one taken while a walker stands shocked by a
    body (a `Witness`), whose choice to gather or run comes out alike.
    `src/sim/__tests__/animals.test.ts` (and `animals.long-test.ts`) replays a walk about a farm
    with its animals, and restores
    animals mid-roam and a save taken in the step a car strikes a dog, the cat by it scared in that
    step (`Startle`).
  - `src/sim/__tests__/sky.test.ts` (and `sky.long-test.ts`): the clock in the runtime (08:00 in
    Rome on the start day, each
    step's rate, none at rate 0, through a save), `SetClock` and `SetWeather` sent before the first
    update still applied, a forced storm's lightning (bolts on the map, with the clock stopped, the
    same in the same game), the weather seed kept through a save and replaying the same days, the
    seed alone planning the days whatever the storms drew, the weather's stream never reaching
    traffic or pedestrians, and a car braking further on a wet road.
  - `src/sim/sky/__tests__/*.test.ts`: the calendar (every day from 1900 to 2100, the summer-time
    switches), the sun and the moon against JPL Horizons and USNO, the national normals, the odds
    and the day plan against their tables (300 years at 38, 42 and 45.5 N), the weather as it falls
    against the table and the snow targets (30 years, `calibration.long-test.ts`), the weather's
    steps,
    ground, fog, wind, storm cell and lightning, the woods' season (`leaves.test.ts`: the fronts'
    days by height against MeteoSwiss's fits, every front a number and every crown bare over the
    turn of the year, the leap year 2028 between), and the readout's words; `mapfree.test.ts`: the
    schema, the train models and the map-free sky modules decode no map, and once the map is decoded
    `place()` is its origin and the floor and slope the build baked.
  - `src/sim/__tests__/trains.test.ts` (and `trains.long-test.ts`): the service (a new game's train
    dwelling at the station
    nearest the start and its body passing the line's point nearest the start within 2 minutes, for
    seeds 1–8; a train running the whole line both ways, calling at every station within 3 m of its
    stop on dry and wet rail and under snow, never reaching a road box before its arms are down,
    laying over and removed the step it runs past the drawn run, whistling for the long tunnels;
    keeping 30 m behind a train ahead, and dropping back to it from 15 m behind a moving one; the
    dispatcher waiting for its braking distance clear, 1 m either side of it, and stopping behind on
    its plan; `SetTrains`, a call sent before the first update applied after another schedule's
    tick; a dwell held while the clock stands), Via Riolo's cycle for a train leaving Monzone, a
    train standing short of an open box closing it and waiting where it stands, one past its hold
    point never on the road before the arms are down, one standing 900 m out demanding the box from
    its strike-in and never braking for it, no train past its run-out's end and dry rail in tunnels,
    `RailRng` never reaching traffic, people or `Rng` (with other dwells, and with no trains at
    all), a `Determinism.check` over 60 s of the whole `update` on a staged map (a train leaving
    Monzone over the crossing through its whole cycle, one arriving at a station, one whistling into
    a tunnel), and a save taken while the arms come down playing on alike. Its long runs step the
    railway alone (`railStep` in `src/sim/rail/testing.ts`). Beside it, with the whole `update`:
    `trains-traffic.test.ts` and `trains-traffic.long-test.ts` (a queue at Via Riolo's closed box
    clear of the box and of the junction
    before it, patient, and a walker holding short of the track, all going on once it opens; a queue
    for a box a standing train holds down honking 6 s after 120 s, and a walker there going another
    way after them; keep-clear at an open box, and of a car standing on the road's axis past the box
    with the widest lanes, no car at cruise standing on the track; the warning's gentle stop or
    clearing; no car onto the track from Via Riolo's south-east arms, the arms down or no room past,
    nor a truck from the north-west at 13 m/s), `trains-strikes.test.ts` and
    `trains-strikes.long-test.ts` (a car struck at 80 km/h wrecked and thrown off; a car into a
    standing train taking a wall's hit; the player sprinting
    into a standing train's side stopped, not knocked down; a train creeping into a car pinned
    against a wall across the track (`acrossWall()`) shoving it unharmed, one at 6 m/s wrecking it
    with two hits in all; a car shoved
    against a wall beside the track (`besideWall()`) scraped past at a walk, unwrecked and never hit;
    a man on the track running off at the alarm and the train stopping short; a train held for a car
    sounding the horn 10 s, keeping the box ahead down and creeping on; the player stepping on and
    off the track's edge in front of a held train hearing its alarm every 2 s, never two at once;
    someone too near struck, the player killed and back at the start; a `Determinism.check` over 20
    s of a train held, striking and wrecking a car, and a save taken mid-hold playing on alike) and
    `trains-world.test.ts` and `trains-world.long-test.ts` (a car and a walker under the two rail
    bridges by Monzone as with no train; a swimmer under the Aulella's rail bridge in a spate as
    with no train; the player on the track over a road tunnel struck, and a man there held for;
    walking in along every road into the road tunnels under the line (`underpassWays()`), the
    footing their floor under the track, and the player there not struck by a train passing over;
    walking down a road onto a level crossing (`downToBox()`), struck by a train passing over;
    animals brought out along the line within 1.5 km of Monzone station (`broughtOut` in
    `railway.ts`: 40 games 125 m apart, 164 animals), none on its track at grade (along the whole
    line in `trains-world.map-test.ts`); a cow over the tunnel unmoved and one beside the track at
    grade running from the train's body and from a whistle, a cow keeping to its side of the track
    for 3 minutes, and traffic, people, animals and `Rng` the same with a train far off as with
    none) and
    `trains-driving.test.ts` and `trains-driving.long-test.ts` (the player's train, driven with
    `liveKeys`, keys a test plays as it
    goes, through `start`'s `keys`, or seated aboard with `aboard`: a train stolen at Monzone, its
    driver running from the cab's other door; the lever forward ringing Via Riolo's bell before the
    train moves; an AI train boarded at its far cab with its active cab on a bridge, its driver out
    of the far one; driven to the next station and stopped on its platforms, backed up no faster
    than 30 km/h and boarded at its far cab; no getting out above 1.5 m/s, over a stream or inside a
    tunnel's mouth, where the player goes through to the far cab, and stepping down at grade over a
    road underpass and under a road bridge; the view's ground on the highest rail bridge; SCMT
    stopping it at the buffer stop, and one too fast striking it; a train driven into an AI train,
    running or dwelling, both stopping; a stolen train left removed once out of view and its line's
    next train due; a knockdown scored; a save taken while driving playing on alike; and a
    `Determinism.check` over 30 s of the theft and the drive). `src/sim/rail/__tests__/*.test.ts`:
    the lines (their s, run-outs from the end speeds, a stored run-out run out to the run-out's
    length and straight on along its heading at its last height past it, points, speed limits,
    `linesNear`, stops, shared track over three synthetic lines, one stretch over their joints; the
    map's within 4 km of Monzone station, `lines.test.ts`, each run-out on the stored track vertex
    by vertex and straight and level past its end, and over the drawn run, within the bounds, off
    bridges and out of tunnels, the terrain at most 0.05 m over its bed and 0.5 m under it, the
    rail bed's `BED` and `BANK`: `checkTerminals` in `railway-checks.ts`, which the map before the
    run-outs failed, 16.75 m over the bed 192 m past Rometta), the cars on their pivots, the
    crossings' cycle, demand and
    strike-in (`barriers.test.ts`), the boxes within 4 km of Monzone station (all five today), their
    lines at grade and their approaches with a second box on one road (`crossings.test.ts`), the
    train's dynamics against the FSE poster's figures, the AI driver's stops and limits, and in
    `service.test.ts` (and `service.long-test.ts`) a map whose second line runs the first's track
    the other way round: every box
    closing for either line's trains, an AI train keeping behind the other line's, and the
    dispatcher keeping an entry clear of it on their shared run-out, and the two lines' trains
    meeting on it, two AI trains running at each other both stopping 30 m apart, the dispatcher
    holding a train back from the other line's running at its end, a new game standing their first
    trains on platforms apart and the same way, with no hit and nobody face to face in its first 15
    min, and two trains overlapping over a piece joint pushed apart just to touch; boarding and
    getting out (`boarding.test.ts`), SCMT, the end stops and trains meeting (`collisions.test.ts`);
    the trains as bodies, fouling the track and the animals' side, kept 3 m off the nearer of two
    lines side by side at Aulla and short of a bridge it crosses at grade (`bodies.test.ts`), the
    look-out's reach, its held states and its alarms at least 2 s apart, held again and again for
    someone stepping on and off the track included (`lookout.test.ts`), the crossing rules for
    traffic, a car already braking stopping at 6 m/s² in the warning and one too fast for the line
    holding short of a full way in's junction included (`roads.test.ts`), and the senses with the
    train's death curve (`senses.test.ts`).
  - `src/sim/__tests__/handling.test.ts`: each handling knob's effect, the weather grip loss's
    included (a Panda brakes about 1.3 times further on a wet road and 3 times on packed snow, and
    turns its wheels less at speed; at 0 the weather changes nothing), each preset's behaviour, and
    `SetHandling` kept in range and through a save.
  - `src/sim/__tests__/walls.test.ts` (traffic): a driver stops for a car standing across its lane,
    backs up short of the car queued behind, waits for a car beside its front as it steers back
    into its lane, backs up straight past a car alongside, and keeps slower and further back on a
    wet road, each on the first seed from 1 on which its car backs up rather than turns round.
  - `src/sim/__tests__/viaduct.test.ts` (parapets, issue #91, at the crossing `viaduct.ts` finds
    for the level tests too): a Panda driven across the SR445's viaduct west of Gragnola over the
    residential road under it, either way, stays on the deck (before, it dropped 8 m onto that
    road), and a traffic car on that road passes under it (with the parapets meeting every level,
    it stops 9.1 m off the deck's centreline).
  - `src/sim/__tests__/tunnels.test.ts` (bore walls, issue #265, in the SR445's straight tunnel
    south-east of Gragnola, 552592651): a Panda and a bus with their sides 0.5 m into the kerbs,
    either side, from just inside its east mouth, drive on along the floor with no impact (before,
    they met the hill over the tunnel, rolled onto their roof or were thrown back out), a Panda
    coming in off the approach at 43 km/h in either lane or on the centreline meets nothing in it
    (before, a step at the mouth, or the hill over it), a Panda steered into either wall meets
    a wall, no ground, its wheels on the floor, and someone walking into either wall, square on or
    at 30° to it, stops there on the floor (before, they stood on the hill, issue #268), while
    someone on that hill walks across the walls under it.
  - `src/sim/__tests__/under-decks.test.ts` (issue #87): under the decks of Via Nuova in Gragnola,
    Via Borgo Lucido and Via delle Cave (each the road bridge nearest the point the issue walked
    from), the player walking up the bank with the arrow keys, from beside the wall where there is
    2.7–3.3 m of room under the deck's top (on Via delle Cave's bank, 1.85 m steep a metre, the
    nearest spot clear of the wall with more), ends up against a wall more than 0.5 m under the
    deck's top (before, it stepped from 164.27 m onto Via Nuova's 164.76 m, from 158.03 onto Via
    Borgo Lucido's 158.52 and from 210.03 onto Via delle Cave's 210.48), and from 6 m back on the
    road at each end the player walks onto the deck and a Panda rolling from 8 m back drives across
    it to 4 m past its far end, its wheels within 0.3 m of the deck's top all the way over it.
  - `src/sim/__tests__/freeze.test.ts`: `inReach` (within `FROZEN_BEYOND` along both axes, and
    everywhere with no player); a car rolling at 5 m/s and a parked car touching its tail about
    5.7 km from the start, their tiles dropped and no tile source, keeping their state bit for bit
    for 120 steps and moving again once `SetPlayer` brings the player within reach; a destroyed
    traffic car there abandoned only then, reading no tile before, its driver fleeing only when the player
    comes within `PEOPLE_BEYOND` of it; a jump leaving
    no one behind, and 60 steps run with only the target's tiles in memory; a walker 0.32 m short
    of the end of its lane at a node 300–500 m from a far parked spot (found by geometry, one that
    reads a way ahead past the spot's step reach) gone after a jump to the spot, and 20 steps run
    with only the spot's step-reach tiles and no tile source (reading "map tile i_j not loaded"
    with the bound at 500 m); `SetPlayer` on foot and
    driving, and its bad requests dropped. `src/sim/__tests__/seams.long-test.ts`: two cars driven
    across
    the x = 0 and y = 0 seams on Via Borgo Monzone by the station, every frame's world and the final
    save the same with the tiles read in lazily and dropped every 20 steps as with the nine tiles
    round (0, 0) in memory.
  - `src/sim/map/__tests__/tiles.test.ts` (0.39–0.40 s) and `tiles.long-test.ts`, both reading
    their fixtures from `tile-kit.ts`: in the long file, `wallsNear` the same whatever is in memory
    and in whichever order it came (three boxes by Monzone station and a fourth on a bounds wall
    reaching into the next tile, where the play area's outline crosses a tile seam nearest the tile
    corner (0, 0), found by geometry: today (4900, −2000); the tiles they read and their neighbours
    in, both ways round; each box holding a wall of every kind itself, not merely in the 16 m cells
    round it that its broad phase reads, whose corner, the kind's lowest wall, moves as a part grows
    the box); in the quick one, every wall whose box overlaps a query found among the walls of the
    tiles within `walls.reach` of it, and a lookup in a tile not in memory throwing with its name, and
    `cellCorners` reading a cell's nodes as four `nodeAt` calls do round Monzone
    station's seams; `ground-model.test.ts`: the ground model's rules on hand-made scenes
    (`ground-scenes.ts`, no map loaded): the terrain split along its cells' diagonal, a deck within
    `ON_DECK` of the last level holding an actor and a deck's end at grade, the walkers' verges and
    their end cap, a tunnel's floor, a junction's blend (continuous, the higher ribbon drawn over it),
    a platform's top, a road's level within the halo, `facingAt`, `rolledTo`, the buckets refusing
    roads out of index order, and the model's imports reaching no module that decodes the map;
    `vectors.test.ts`: `buildingsIn` the same buildings in the same order, each once,
    whatever is in memory and in whichever order it came (boxes across the x = 0 and y = 0 seams by
    Monzone station and round the tile corner (0, 0)), a lookup at a point reading its tile alone
    (a road's line there, none far from it), a building by its index near it, and
    `buildingsInMemory` reading no tile not in memory; `ground.test.ts`: the ground, the surface and
    the water the same whatever tiles are in memory and in whichever order they came, round the
    tile corner (0, 0), and a road's level its surface's within the halo of it and none farther off;
    `src/render/__tests__/ground.test.ts` also reads `groundY` on every SS62 segment within 100 m of
    the Passo della Cisa (y 34.4 km), within 0.5 m of the road's surface and over the terrain;
    `buckets.test.ts`: buckets 4096 apart north and one west hold their own items (the key was
    once `bx * 4096 + by`, which aliased them from y 32.8 km at 8 m); `graph.test.ts` and
    `graph.map-test.ts`: `graph.edgesAt` lists each edge at both its ends in edge order, for the
    nodes within 1.5 km of Monzone station and for every node (the map has no self-loop to list
    twice).
    `src/sim/population/__tests__/worked-out.test.ts`: the residents of the walk edges within 150 m
    of the start are float32 counts, the same on every ask, and an edge nobody walks has none (no
    map file holds them).
    `src/sim/population/__tests__/density.test.ts` and `farms.test.ts`: round Monzone station (625
    points every 50 m and 2,401 every 25 m, out to 600 m, across the x = 0 and y = 0 seams), the
    residents round a point, the farms' ground checks, the buildings near a point, the farms'
    buildings and the spots off their walls the same with every tile dropped and read lazily as with
    only the tiles that run read, handed over in key order and reversed with no tile source.
    `src/tools/__tests__/bake.test.ts` and `cesena-bake.test.ts`: the parked spots, water beds and
    farms within 1 km of Monzone station and of Cesena's start are what the game's code makes of
    them now ([map.md](map.md#checks-and-tools)).
  - `src/__tests__/stream.test.ts`: the tile stream on fakes: the tiles the next step reads asked
    for first, then the rest within 1 km, three at a time, with a fourth for a tile
    the next step reads when the three are not; `ready` round the player and the extra
    point; a tile let go only past 1.5 km, never while the view or the extra point needs it and only
    at the second update that would let it go (the frame after a jump), the world told first; a
    failed download tried again after a wait that doubles, within half a second once the browser is
    `online`, within 2 s without it when the next step reads the tile, and no sooner when the server
    answered with an error; the `online` listener there only while a failed tile waits, and not once
    one is gone; one stalled for 15 s, or that trickles, cancelled and tried again, one that brings
    16 kB in every 15 s never; one nothing needs any more cancelled with no failure; a tile the
    store refuses or the server has not (404) gone, named and never asked for again; a download that
    lands once nothing needs it let go; the files gunzipped as they arrive, their bytes counted; a
    failed download naming the file and its status. With a decoder off the page: a tile put together
    2 ms a frame, more on a slow host, one at a time; one the game stands still for, a jump's four, or that the player
    comes to while it is away or half together, in memory at once; one that could not be decoded
    there decoded on the page from the file it has; one from another build gone with the store's
    words; one nothing needs any more let go at either stage and downloaded again when needed.
    `src/__tests__/tile-decoder.test.ts`: the tile worker started by the first tile and never before,
    and each way it can fail giving every tile back. `src/__tests__/tile-parts.test.ts`: Monzone's
    tile through the worker's parts the one `decodeTile` gives, to the bit and key for key, and of the
    same hidden classes to the engine;
    `tile-parts.map-test.ts`: every tile of both maps and the test region.
    `src/__tests__/maps.test.ts`: a tile each map's
    global file lists has its file at its tile URL, in the map's own directory.
    `src/__tests__/browser.test.ts`: no module the pages load (`src/boot.ts`'s,
    `src/audio/lab.ts`'s and the tile worker's imports, followed by `importClosure` in `map-key.ts`)
    imports a Node built-in, which Vite leaves out of the page, so the game would
    fail to start on reading it: the game reads the map tools' `geometry.ts` (`hash01`, `segDist2`),
    and through it `region.ts`; and `main.ts` starts the tile worker by the literal URL Vite needs to
    build its script, `boot.ts` not at all.
  - The `notch.test.ts` beside each runtime reader of the map's tiles and play area, each on
    Lunigiana's global file rewritten before the map module decodes it (`notchMap` in
    `src/sim/map/__tests__/edit-map.ts`), cut to lucido's rectangle with its four tiles north-east
    of (2000, 0) unlisted and an L outline, as a region of parts in an L gives, a notch that stays
    put however the region grows: in `src/sim/map/__tests__` the lookups there read
    the nearest listed tiles' nodes and cells and never throw, `tilesOver` and `isResidentAt` name
    those tiles, and `inPlay` and `outlineDistance` answer on the L; in `src/render/__tests__` the
    render plans every chunk once; in `src/sim/__tests__` a teleport into the notch is dropped,
    herds keep to the L, and so do pigs where every pen in their reach lies in the notch; in
    `src/sim/sky/__tests__` bolts strike only the L; in `src/hud/__tests__` the minimap paints only
    listed tiles and lays its grass on the L and clips to it (the overview's transparency outside
    the L is in `src/tools/__tests__/overview.test.ts`); in `src/audio/places/__tests__` no owl
    perches on an unlisted tile. In `src/sim/map/__tests__` a vector lookup in the notch reads the
    vectors of the listed tiles round it, merged.
    `src/sim/map/__tests__/anchor.test.ts`: Lunigiana's global file rewritten to start its
    heightmap a tile east and north of its anchor, which it names (`ax`, `ay`), as a region whose
    parts lie east or north of its anchor gives: `heightAt`, `terrainZ` and `coverAt` at 440 points
    round Monzone station (40 of them a hair short of a line of the 4 m lattice) the same to the bit
    as on Lunigiana itself, read in a process of its own (`lookups.ts`); `kinds.test.ts`:
    `anchorOf`, `laneOffset` (a oneway 11 m motorway's lane inside its right lane) and `laneWidth`;
    `src/render/__tests__/lines.test.ts`: `roadLines`, the white lines along the main roads.
  - `src/hud/__tests__/handling.test.ts`: the handling store (what it stores, restores and
    sends); `src/hud/__tests__/settings.test.ts`: the settings' keys (Esc on to the router, every
    other key kept from the game) and the preset they show (Custom for a hand-set mix);
    `src/hud/__tests__/hud.test.ts`: the Esc and M routing (`overlayKey`), the pause, the loop's rest
    and its waking (`restingSource`), and a train's prompt offering to get out only below
    `BOARD_SPEED`;
    `src/hud/__tests__/minimap.test.ts`: the minimap turned screen-up to the top at every yaw, the
    tiles its turned square can reach, nearest first and none off the map, Monzone's tile canvas,
    painted from only its own vectors, getting every fill and stroke (points, colour, width,
    opacity) the 3 × 3 tiles round it would draw on it, in order (`tile-paint.ts`), and a tile
    painted only once it is in memory, nearest first, the minimap never asking for one;
    `src/hud/__tests__/location.test.ts`: the road named in a tunnel under a road, beside another
    bore and by its mouth, on a deck and under it, on hand-built roads; on a grid round Monzone and
    at every road vertex in it, away from bridges and tunnels, the old answer over every road near
    them, in two residency orders, and none where the tile is not in memory (every named tunnel and
    bridge of the built maps in `location.map-test.ts`); `src/hud/__tests__/worldmap.test.ts`: the places the user asked
    for, one place each, each in play and in the HUD district of its name; zoomed in, only the
    places on the frame named, inside it, some the whole map leaves out among them; the whole map's
    names inside the room within the margins and a hamlet's or a peak's inside the frame; and the
    full map's canvases free of the HUD's letter-spacing, and the player marker's blinking, which
    ends with the map's closing; `labels.test.ts`: the labels (ranks in
    order, the fewest free sides first, each name on its first free side and never over a dot, a
    dot under a name going with its label; the majors named together, a town's name taking its
    second side to leave a village its only one, on the side that leaves the hamlets the most room,
    rank by rank, the town first, when together they leave out a town, and together still when a
    village or the player's place no order names is left out; crowded, where the same rule tested on
    every pair of boxes puts them, and twice as many for about twice the tests);
    `map-view.test.ts`: the fit inside the margins, centred, north up and its aspect kept, and the
    room within the margins, a point on its screen the map point painted there, the zoom about the
    cursor, the pan never past the map's edges, and the gestures; `overview-bitmap.test.ts`: the overview's download (once, and again
    after one that failed while the map was shut), decode (at each opening) and release (at each
    closing, a late one included), and the small overview shown before it, kept where it is as
    sharp, and shown alone when the overview's download drops, the overview alone when the small one
    is missing, drops or does not decode, one decode however often the map is zoomed, and nothing
    held once it closes; `src/tools/__tests__/vite-overview.test.ts`: the small overview's size,
    palette and clear ground, and the plugin that emits and serves it (`vite-overview.long-test.ts`:
    a build with the project's config holds both maps' under hashed names, listed in `sw.js`);
    `src/tools/__tests__/overview.test.ts` and `paint-raster.test.ts`: the overview's size under
    Safari's 16.7 MP, the full map's look in it (grass on the play area only, roads by class
    narrowest first, a tunnel dashed, buildings on top, the sea's pieces with no seam on the tile
    lines between them), the same bytes every run, and the raster
    painter's fills, strokes and clips; `src/render/__tests__/map-style.test.ts`: the areas in the
    land cover's order, the water opaque, and a road in a tunnel dashed in its own look from its
    start, half its line drawn, a path in a tunnel left out;
    `src/hud/__tests__/touch.test.ts`: the stick and buttons as keys, a hidden control letting go
    of its key, and in a train only ◀ ▶ hidden (read from hud.css and
    index.html, and marked by `draw` on the controls, `data-vehicle="train"`).
  - `src/hud/__tests__/trains.test.ts`: the trains store (a call shown taken until the game steps,
    by `takesCall`, and over a real game read as the game holds it after the step);
    `src/hud/__tests__/debug-trains.test.ts`: the Trains area's texts (lines and their ends named
    by their stations, or by compass points where a line calls at one station alone, waits, trains,
    crossings).
  - `src/hud/__tests__/clock.test.ts`: the clock's and the weather's texts;
    `src/hud/__tests__/sky.test.ts`: the sky store (clamped as the sim clamps, what it sent shown
    until the game steps, Auto heading for and settling on the day's plan, the title card's hold);
    `src/hud/__tests__/debug-sky.test.ts`: the menu's rates and readouts, the odds and seed texts,
    the odds readout equal to `oddsAt`, and the regime's countdown;
    `src/hud/__tests__/title.test.ts`: the clock held behind the title card while the world moves
    on.
  - `src/render/__tests__/index.test.ts`: every system of every described schedule (`render` and
    `audio`) declares no writes; a detached node frees its frames, pool and proxies, not a
    vehicle's or a train's shared bodies; people, animals, vehicles, trains and the crossings' arms
    draw with the actor material; traffic and the player's car shine and get the headlight beams,
    parked cars stay dark; the player's and an AI train shine, the player's beam
    in the driven slot from its leading nose, its x-ray shown and the cut at its cab, a train left
    alone dark; a crossing drawn as `LevelCrossings` has it at the drawn moment, step plus alpha;
    under the decks over roads within 1.5 km of the SR445 viaduct west of Gragnola (found by
    geometry in the tiles, `underpasses.ts`: three today, the issue's own among them), the player
    after a jump, the camera's ground (`PlayerView.z`) and the cut on the road, a passer-by and a
    cat appearing there on it too, and one walking the bridge
    on its deck at its verge; driving, the camera and the cut on the road with the car after a jump
    under each.
  - `src/render/__tests__/effects.test.ts` and, on the shipped map's coast, `effects-coast.map-test.ts`
    (`pnpm test:map`; both through `skidding.ts`): `DrawEffects` lays a tyre sliding on gravel
    under the Lucido's mean flow, and on the sand under the sea off Marinella, as a mark with no
    dust, and on the dry gravel of the Lucido's bank and Marinella's dry beach as a mark and dust
    (10 and 15 puffs in half a second at 10 m/s).
  - `src/render/__tests__/train.test.ts`: every car on the rail head under its pivots at grade, on
    the highest deck and round the sharpest curve, both ways; the train's s blended, never the
    cars' poses; the same cars with the cab facing either way; the head lamps at the leading nose
    and the tail lamps at the trailing one, none on a train left alone; the x-ray boxes trimmed and
    open at the joints; a train node frees only its x-ray boxes.
  - `src/render/__tests__/crossings.test.ts`: a barrier and a road light per way in at each road
    box within 4 km of Monzone station (all four today), none at the foot crossing; a box hidden
    until the ground under its ways in is in memory, then standing on its road; the arms standing up
    open and in the warning, across the road to the left of the way in closed, at 45° halfway; a
    demand while they rise lowering them from where they stood; the lamps and lights lit from the
    warning until the arms are up; the skirt plumb at every angle and folded flat standing up.
  - `src/render/__tests__/rail.long-test.ts` (0.5 s alone): the chunks in the box −1000…128 ×
    −128…900 by Monzone station (a chunk's side past the x = 0 and y = 0 seams, wherever the chunks'
    squares fall), built from the pieces of the tiles under them with every tile dropped first and
    the tiles handed in key order and reversed, keeping exactly their cut of the whole build (track
    and stations, roads and rivers, lamps, buildings). `src/render/__tests__/rail.test.ts`: over the
    railway within 4 km of Monzone station (its five crossings, Monzone's, Gragnola's and Equi
    Terme's, and seven of its eleven tunnel mouths, drawn from the pieces within 100 m more), nothing 3D in a crossing's carriageway and
    the bed stopping a metre short of it; each panel, its rails and the stop lines over the road
    ribbon, and no road's centre dash under a panel (the roads within 25 m of a crossing drawn);
    sleepers and rails at reading widths; the bed's top within 0.15 m of the terrain on 90 % of the
    line at grade; a portal at every tunnel mouth, its mouth open to the dark at its throat's end;
    each arm hinged on its housing and the road light's plate behind its lens, all clear of the
    trains.
    `src/render/__tests__/drawn-runs.test.ts`: `drawnRun`, the track past a terminal as its trains
    ride it over the drawn run, walked away from the terminal in stretches of one level, at the bed
    under the rail head (the walk on along OSM's track that stores it is the build's,
    `src/tools/__tests__/rail-runouts.test.ts`, [map.md](map.md#checks-and-tools)).
    `src/render/mouths/__tests__/edge.test.ts`: Lunigiana with its outline's east side moved onto
    its easternmost tunnel mouth (`editMap`), as a region whose outline cuts a tunnel gives: no
    portal there, one at each of the other seven mouths, and a road tunnel ending on that edge baked
    a mouth at its other end alone. `src/render/mouths/__tests__/mouths.test.ts`, where the mouths'
    portals and head walls stand, with no drawing, found by geometry (the tiles round them read; the
    tunnels in `src/render/mouths/__tests__/tunnels.ts`): a portal at the end of both the SR445's
    mouths and both of the 196 m track's, crowned over the road's clear height and standing on no
    other road nor the track (`checkClear` in `src/render/mouths/__tests__/mouth-checks.ts`: the
    tops of its face wall, cornice and throat every 0.25 m against their carriageways); the 87 m
    path under the line at Equi Terme, its south portal stood back 5 m or more from the tertiary
    road it opens onto and on its line, both clear; Pieve San Lorenzo's underpass under the station,
    a head wall at its south mouth (`checkHeadWallStands`: at its end, its top 0.25 m or more under
    the bank its throat meets) clear of Via della Stazione over it, and its north mouth open, the
    ground over its end too low (`whyOpen`); a house standing at the road's level over the first
    metres of the SR445's east mouth opening it, a covered way (`whyOpen`: "housed"), and one on the
    hill 20 m in, some 16 m over the road, keeping its portal, which `whyOpen` finds no reason to
    leave open; the SR445's tunnel sunk 5 m, the ground at both its mouths over its clear height,
    both open (`whyOpen`: "buried"); Pieve San Lorenzo's underpass split into two ways 2 m from its
    south mouth, on the same line, keeping its head wall and its throat, the ground over its end
    read on along the second way, by the bake and by `whyOpen` alike; and those eight mouths baked
    as `bakeMouths` makes them now (six portals, a head wall and an open mouth).
    `src/render/__tests__/tunnels.test.ts`, the same tunnels as drawn: the SR445's drawn at its
    floor every 0.5 m, its bore's dark walls in the chunk's buried layer, nothing of it in the solid
    one, on both sides every 2 m where the hill stands 0.5 m over the floor and every edge of them,
    every 0.1 m, 0.2 m or more under the terrain; a concrete portal at both its mouths, an old stone
    one at both of the 196 m track's and where each of the path's stands, each mouth open to its
    throat's end over the road and over its clearance, no lining over the road in its throat (as on
    the SS665's by Comano, whose road falls into the hill), the dark there over the bore's walls alone
    and facing out of the hill, and each throat clipping the terrain while it is the nearest the
    focus (`checkPortal` in `src/render/__tests__/portal-checks.ts`, its top where its shape puts
    it); Pieve San Lorenzo's old stone head wall (`checkHeadWall`: its opening as wide as the bore
    and flat at its clear height, open to its throat's end, with no dark) and no portal at its
    north mouth; Via Casola's building passage drawn at its floor with no wall and no portal; and
    a ribbon on its profile, a tunnel's and a deck's, holding it along its line through a sharp bend
    on a slope (Giucano's path 1326730181 as a line of its
    own, 12% down through an 85° turn, 3 cm under its profile past the bend when its quads were
    drawn whole).
  - `src/render/__tests__/drape.test.ts`: a ribbon's triangle over the road's surface everywhere
    between its corners drawn whole; one over a peak of the terrain mesh cut along its folds, the
    peak on the surface, the mesh nowhere more than 2 cm over it, and the triangle across each of its
    sides meeting it there with no step, one drawn whole across a side the surface folds under
    included (without the straight side, a 0.48 m crack); a painted line over a fold of its ribbon
    cut along it 2 cm over both sides, and whole over one plane; and round the west mouths of
    Fivizzano's underpass
    under the SS63 and of Sarzana's service tunnel 376037643, the roads at grade over the terrain
    and their lines over their ribbons (`checkLaid`; read at their corners alone, the SS63's centre
    line sank 0.13 m under its ribbon and the mesh stood 0.56 m through the footway 1462688623).
  - `src/render/__tests__/stations.test.ts`, over the stations within 4 km of Monzone station
    (Monzone's, Gragnola's and Equi Terme's): the platforms' tops following the rail profile, their
    yellow lines, nothing standing in a train's way, one name board per platform people wait on,
    the platform lamps, a canopy only where a platform runs along a station building, and no render
    code naming a station.
  - `src/render/__tests__/atr220.test.ts`: no piece of an ATR 220 car's side, its livery's
    patches included, painted twice over itself.
  - `src/render/sky/__tests__/*.test.ts`: the light (the settled look at 50.4°, the key's aim and
    floor, clouds taking the sun only under their shadows), the post and present passes against a
    mirror of their GLSL (fog, grades, the limit), the surface shader's key lines verbatim and its port against the
    sim's snow cover and wetness (its melt band's straight line equal to `celsiusAt`), the host (the
    shadow skip, the fog's colour, the puddles' mirror, the key fixed in the sky at four yaws, the
    sun and the moon over the loaded map's place, the shadow box held on its steps through an E at
    Monzone), the lamps' placement and lanterns, the bolts and
    the flash's limits, the drop counts and wrap (both buffers under their cap at 30 mm/h), the
    headlight pool, the lamp field (every lamp in reach of a street in its cell), the houses' shadows in it against the straight line to each lamp, the phase-locked sines, every lamp material, a vehicle's or a signal's, one
    program with its own day term, a tree's values (`treeValues`) whole in its instance
    colour's floats, its season code never rounded up by its tint's share, the tree and floor
    shaders' season against a mirror of their GLSL (`season.test.ts`: in leaf as the sight lines
    have it, the fresh green, the autumn colours, the blossom, the oak's dead leaves, the tint, the
    floor, the drought by exposure, the evergreens' bow), a crown's snow by its tree's face as the
    ground under it holds it (`surface.test.ts`), and the host holding the day's season and the
    woods' dryness from DrawSky on; in `src/render/__tests__/`, `stand-ins.test.ts`: every
    material a world build, the actors, a driven train and the crossings draw has a stand-in;
    `pipeline.test.ts`: `compile` builds into the scene's target; `shadow-box.test.ts`: the shadow
    box over a slope falling away and a gully between the view's edges, and its steps (the home
    view's 50.2 m on foot, growing at once with a tenth to spare, dropping at once from two steps
    above the fit, shrinking a second after the view asks for less, no step within a tenth of the
    300 m cap, and a zoom change on the flat moving it once); `actors.test.ts`: the vehicle
    lamps and the x-ray's yellow; in `src/render/buildings/__tests__/`, `footprints.test.ts`: a
    rectangle recovered whichever way it faces, and the wings of an L, a T, a U and a Z, the surveys'
    noise dropped; `roofs.test.ts`: every form over them covering its walls, no wall over its roof
    between the corners or at them, no roof past its eaves or over a neighbour, no slope past its
    pitch; `facades.test.ts`: the columns clear of the corners and one another on every type's walls;
    `piece.test.ts`: half the windows lit of every type people use and of no other, no window in the
    ground or over the door, a flat roof's parapet round its courtyard too, and what a building's
    walls and roof are drawn up to against `topOf`; `details.test.ts`: a church's front on the end
    its street, its neighbours or the west choose, its back down to the ground, a belfry's arches
    clear of the windows, merlons
    round a courtyard and a round tower, no corbel on a shared wall, no chimney on an annex, and the
    outside stairs near the spawn clear of every building; `frontage.test.ts`: each sign's colours by
    day and in the glow layer, none lit out of use, the windows a shop takes and those it leaves,
    on a slope too, a board and a pharmacy's cross under low eaves, a town hall's portico, balcony and
    flag, a barracks', a school's and a hospital's fronts, no canopy or awning over a road and no
    awning on a walker's head; and over the whole map
    `roofs.map-test.ts` (no hole over a footprint, no wall over its roof),
    `building-variety.map-test.ts` (the types, forms and looks at the six baseline spots, no flat
    roof in tiles, the slabs' share by part), `building-details.map-test.ts` (the rose window of
    Sarzana's cathedral, the Campanone's belfry, Sarzanello's battlements, how many churches have a
    front, no lantern inside one or over a flight of stairs, and no flight on end) and
    `frontage.map-test.ts` (Pontremoli's post office's sign in the glow layer, the share of the signed
    buildings with a board, and of the town halls and the barracks with a flag); `world.test.ts` (and
    `world.long-test.ts`): the glow and water meshes, the SR445 tunnel's walls in a mesh of the
    solid's material that casts no shadow, the clock moved across the seasons turning the trees'
    uniforms with no chunk built again, the world and the crossings' nodes made
    without reading a tile, a chunk built only once every tile its build reads is in and dropped
    when one goes, the same chunks vertex for vertex with the tiles handed in either order or one
    let go and handed back, and the tiles only chunks behind the near plane read not wanted;
    `chunk-tiles.test.ts` (and `chunk-tiles.long-test.ts`): a chunk's base holding its terrain's
    tiles and one tile owning each chunk over the four tiles round (0, 0), a view finding the chunks
    that measuring every chunk finds, in the same order, and a frame measuring at most 1,000 chunks,
    by Monzone and by the unlisted tiles, a chunk's build reading the ground round the segments it
    draws past its square and across a seam, a piece's own reads box across a seam making its chunk
    read that tile, and with only some tiles in every chunk that builds reading only those and
    building as with every tile in, round (0, 0), the x = 0 seam east of Monzone station and its
    level crossing and platforms;
    `trees.test.ts`: each chunk's trees from its tiles the whole map's bucket for it, the apron's
    mirrors and order included, over the six tiles by Monzone and on the west edge, each drawn as
    its site's kind and a mirror as its tree, a variant and its variations drawn from the seed, each
    tree's phase (its phase height and face, a draw within `DRAW`, its season code with its exposure
    at its ground: half the oaks marcescent, most of the broadleaf chestnut, a snag none) and its
    tint's share spread from shaded to sunlit, in its instance colour, its shadow dropping its
    leaves out of leaf and bowing under heavy snow on the day's fronts and snow line, a tree
    standing its crown as wide as its size's, its crown's height by its variant's proportions within
    the crown's share, and no vertex over its height whatever its lean (a snag too), from 3 m to
    31.5 m tall, and its crown where its size puts it (`inCrown`: every point of the drawn crown,
    none of a snag, a tree bare in January or over the top, an oak's dead leaves for the half that
    keeps them); `tree-species.test.ts`: the species, phase height and face by cover, height and
    aspect (`speciesAt`: the beech's share rising with the height, under 5% below 700 m and over 85%
    above 1250 m; conifer and mixed woods, oaks, pines), the riparian kinds at
    `RIPARIAN`'s share and split on a bank (`riparianOf`), the bank index (`bankIndex`, `onBank`)
    against a brute-force distance to every stream and river polygon, bounded to a region or not,
    an olive grove's tree an olive by its id, the snags' share; `tree-models.test.ts`: each kind's
    3–4 variants, a deciduous one's bare tree inside its leafy crown with 3–5 branches, the vertex
    weights (nothing of a snag bends), the unit crown space, the age shares, one model for every
    read, and a model dropping its arrays on upload and getting them back when a context is
    restored; `chunks.test.ts`: the box from the tiles' lowest and highest
    nodes holding the exact one, for every chunk of the four tiles by Monzone; `ground.test.ts`:
    `farTerrainY` the terrain where it is in memory and the coarse grid's height where not, and a
    car and a walker on the deck of every drivable bridge within 2 km of Monzone (the walker kept to
    its footing as `FindFooting` settles it, drawn by `footY` on that); `terrain-ceiling.test.ts`:
    `terrainAgainst` answering as `farTerrainY` does over a tile seam, at a notch's edge, past the
    map and as tiles go and come back, and the shadow box (`shadow-box.test.ts`) fitted against it
    as on the terrain itself, on a mountain and a plain; `index.test.ts`:
    no x-ray in the water, a swimmer floating at its shoulders; `sightline.test.ts`: a person behind
    a house near the spawn, under a chestnut's crown (in leaf: out of it the bare twigs hide
    nothing, and the cut opens under it in July and not in January from the sky host's day) or
    under the ground is hidden, the player at the
    spawn is not, a hill hiding a road within 1.5 km of the spawn says where it meets the line, 60
    lines round it, in leaf and bare, meet what a look round each of their steps meets
    (`stepByStep`), as do lines that keep what the ones before read while the day, the view, the
    town, the height and the tiles in memory change, and
    the cut's easing, hold, radius, ground depth, reduced motion and sim time going back.
  - the audio tests, in Node without Web Audio (see [audio.md](audio.md#tests)).
  - `lint/__tests__/markdown-links.test.ts`: every relative link and `#anchor` in the tracked
    Markdown files resolves: the link names a tracked file or folder, and the anchor a heading of
    the file it names, by GitHub's slug rules (lower case, punctuation dropped, spaces to hyphens, a
    repeated heading numbered). A renamed or deleted heading once broke dozens of links unseen.

  Its tests read the tiles round the spots they name (`residentAround` in `src/render/testing.ts`
  and `src/audio/testing.ts`), never the whole map, and no test in it checks every tile, chunk or
  feature of a layer: those checks are the map checks below.
- `node --test` over every `*.long-test.ts` in `src` (`pnpm test:long`): the long checks, each a
  test that takes about 0.4 s or more alone, so `pnpm test` stays near 10 s. Each file sits beside
  the quick tests of its module and holds the long ones the bullets above name:
  `src/sim/__tests__/index.long-test.ts` the `determinism` and `saves` replays and the 30 s traffic
  runs; `animals`, `population`, `people`, `parked` and `reactions` the minute-long village, farm and
  rural-road stands, the chats, the fill round a moving player, the drive across the map and the
  quiet Gragnola; `aftermath`, `explosions`, `sky` and `water` the small-talk watch, the player dying
  in a wreck, the weather seed after a storm and the spate replay; `seams` and `parked-far`, whole;
  the `trains`, `trains-driving`, `trains-strikes`, `trains-traffic` and `trains-world` ones the
  railway's `Determinism.check`s and saves, its own stream, the whole line on dry and wet rail, the
  drive to the next station, the creeping shoves, the queues at Via Riolo and the world with a train
  far off; `src/sim/rail/__tests__/service.long-test.ts` the two lines' first 15 minutes;
  `src/sim/map/__tests__/tiles.long-test.ts` the walls' order whatever tiles are in memory;
  `src/sim/sky/__tests__/calibration.long-test.ts` (whole) and `plan.long-test.ts` the 30- and
  300-year statistics; `src/render/__tests__/world.long-test.ts` and `chunk-tiles.long-test.ts` the
  streaming and partial-tile builds, `shadow-box.long-test.ts` the shadow box through whole turns,
  Q and E, the follow spring's half turn and a zoom change on a slope at Cortila, Monzone and the
  SR445 viaduct; `src/audio/synth/crash/__tests__/crash.long-test.ts`
  every check over the twenty-seed matrix, `thunder.long-test.ts` and `explosion.long-test.ts`
  theirs;
  `src/audio/speech/__tests__/render.long-test.ts` and `lines.long-test.ts` every line rendered and
  200,000 gibberish words; `src/tools/__tests__/walls.long-test.ts` the walls round a staged lake
  and river polygon, and a house's walls kept out of the middle w/2 of a path reaching into it
  (Giucano's 1326730180 and Fivizzano's 1065669242); `net.long-test.ts` the real 2 s retry and
  `pin-raw.long-test.ts` the 1,001-file upload. The fixtures a file and its long tests share live in
  one helper module in the same `__tests__` folder (`railway.ts` for the trains, `joyride.ts`,
  `farms.ts`, `spots.ts`, `parking.ts`, `crossing-traffic.ts`, `killings.ts`, `lucido.ts`, `flows.ts`,
  `viaduct.ts`,
  `battisti-lane.ts`, `two-lines.ts`, `plans.ts`, `cases.ts`, `thunders.ts`, `speakers.ts`,
  `pin-fakes.ts`, `wall-segments.ts`, `shadow-turns.ts`, `tile-kit.ts`). `two-lines.ts` stages its
  map as it
  loads, so it is imported first and its files
  run in a process of their own, as every test file does.

  `pnpm test`, `test:long` and `test:map` set `NODE_COMPILE_CACHE` to
  `node_modules/.cache/node-compile`, where Node keeps each module's compiled code: a test process
  that loads the whole sim (`src/sim/index.ts`, as 59 of `pnpm test`'s 204 files do; 184 load the
  map) then takes 0.39 s of CPU, not 0.53 (8 runs each, 2026-11-01).
- `node --test` over every `*.map-test.ts` in `src` (`pnpm test:map`): the map checks, each over
  every tile, chunk or feature of a layer of the shipped maps, so their cost grows with the map;
  where one guards code rather than data, `pnpm test` keeps it over the tiles or features round
  Monzone station. `pnpm test:map` runs half as many files at once as the machine has cores
  (`--test-concurrency`, `os.availableParallelism()` halved, 7 on a 14-core Mac), not `node
  --test`'s one fewer than the cores: its files are long and each loads the whole map, so all the
  cores but one held the machine for its whole run, from every worktree running it. Over its 313
  tests on the 14-core Apple-silicon Mac (10 performance and 4 efficiency cores, 2026-12-18), 13 at
  once (within a `pnpm check`) took about 550 s of wall clock and 5,400 s of CPU on 12–13 cores; 7
  at once 628 s and 4,711 s on 7.5; 4 at once 939 s and 4,452 s on 4.7. Fewer at once spend less CPU
  on the same tests, and half the cores keeps the wall clock within 15% of all but one. The peak
  memory stays 24–29 GB summed whatever the count: a single file reaches 6–8 GB. CI runs these files
  in six shards of its own (`--test-shard`), not through this script, two at once: three of the
  ground's slices, about 5.5 GB each at their peak, took down its 16 GB runners.
  The suffix is not `*.map.test.ts` because `node --test` cannot leave files out of
  a glob, and that name matches `*.test.ts`. They sit in `__tests__` beside the tests (the lint rule
  above), and their shared checks in helper modules there (`route-checks.ts`, `trunk-corners.ts`,
  `verges.ts`, `chunk-tile-checks.ts`, `chunk-tile-spots.ts`, `chunk-trees.ts`, `chunk-cut.ts`,
  `slices.ts`, `rail-checks.ts`, `station-checks.ts`, `railway-checks.ts`, `rail-bed.ts`,
  `bridges.ts`, `lamp-checks.ts`, `tile-paint.ts`, `track-checks.ts`, `bakes.ts`, `decks.ts`,
  `parapets.ts`, `bore-walls.ts`, `under-decks.ts`, `overpass-checks.ts`, `ground-checks.ts`,
  `ground-slices.ts`, `ground-oracle.ts`, `ground-scenes.ts`, `vectors-near.ts`,
  `road-oracle.ts`, `shadow-turns.ts`, `joint-checks.ts`). A few name the failures Sarzana's part
  left after three rounds of fixes, which the user chose to list as known limits (issue #20,
  [map.md](map.md#known-data-limitations)), each by its OSM ids: the check fails on any other
  failure and on a listed one that passes, so a fix drops it from the list. They are, in
  `src/sim/map/__tests__`, `levels.map-test.ts`'s six crossings; and in `src/sim/__tests__`,
  `water.map-test.ts`'s
  flooded verge of the service bridge 205066208 over the canal by the Magra's mouth (issue #21) and
  of the estuary's boardwalks 203887802 and 203887804 (issue #26, accepted by the user on
  2026-12-11):
  - `src/sim/map/__tests__/map.map-test.ts`, `profiles.map-test.ts` (class grades, deck and
    underpass clearances, no perched water; its helpers with `map.map-test.ts`'s are in
    `map-checks.ts`), `water.map-test.ts`, `rail.map-test.ts`,
    `railway.map-test.ts`, `clearance.map-test.ts`, `levels.map-test.ts`, `carriageways.map-test.ts`
    (every region's motorways within their grade) and `approaches.map-test.ts` (every path at
    grade meeting its path deck at its level, but at an end OSM's tags put indoors, at a lift or a
    door, which it reads off `data/raw`): the generated map's invariants, read whole,
    its tiles joined, every vector layer included (see [map.md](map.md#checks-and-tools));
    `rail.map-test.ts` also keeps every line within the rail pass's 2.5 % over any 100 m, and the
    lines reaching y 32,100, the Borgallo tunnel's end at the Emilia border;
    `vectors.map-test.ts`: each tile
    holding, whole and in the whole map's order, exactly the vectors with a segment's or a ring's
    box within the halo of it, or of an unlisted tile it is round, and the waterways of each river
    polygon it holds, and `buildingsIn` answering as one 64 m broad phase over the whole map's
    buildings (the same buildings, in the same order, over 1,500 boxes 1–600 m across, half of them
    within 80 m of a seam, the rest within 300 m of a building) with its lattice on their lowest
    corner; `joints.map-test.ts`, `joints-cesena.map-test.ts` and `joints-l.map-test.ts` (the test region
    skipped without its build): a driver coming onto
    or off a bridge or a tunnel reads a car standing
    in its lane past the joint on its level (`joint-checks.ts`, see
    [map.md](map.md#checks-and-tools)); `ground-slice-1.map-test.ts` to
    `ground-slice-16.map-test.ts`, `ground-cesena.map-test.ts` and `ground-l.map-test.ts` (the test
    region skipped without its build): the ground, the surface and the water read from the
    tiles answering to the bit as the
    whole map's do (`ground-oracle.ts`: the ground model over the whole map's roads and platforms,
    `wholeGround`, and the old broad phases of the surface and the water), so the tiling stays
    unobservable, at 6,000 seeded points (half of them within
    40 m of a seam) and 4,000 more over the coast's nine tiles, every road and river vertex and every 16 m bucket of road;
    `src/sim/population/__tests__/density.map-test.ts` and `farms.map-test.ts`: the residents round
    6,000 points at four reaches, and the farms' ground checks and buildings near 20,000 points and
    every farm (half of the random points within 40 m of a seam), as one 64 m broad phase over the
    whole map's buildings gives them, and each farm's building read at its baked centre the one its
    index names; `tiles.map-test.ts`: the tile list (the region's, south to north then west to east,
    each with a file and the notches' tiles with none)
    and its lowest and highest nodes, each wall and tree in its tile and no wall reaching past
    `walls.reach`, `heightAt`, `terrainZ` and `coverAt` bit for bit as the whole heightmap and land
    cover give them (in a notch the nearest listed node and cell; at points read in every tile of
    the box and far past each of its corners, with a notch at a corner of the box, found from the
    list: Lunigiana's south-east one today), and `wallsNear` and `treesIn`
    answering exactly as one broad phase over the whole map (the same items in the same order, over
    1,500 boxes 1–60 m across, half of them within 40 m of a seam; the trees' on the region's fixed
    corner, which need not be their lowest); `olives.map-test.ts`: Lunigiana's olive groves growing
    olives, and every olive of Lunigiana, Cesena and the L within 2.1 m
    of an olive grove (the scatter's 2 m mask pixel and the metre's rounding).
  - `src/sim/__tests__/route.map-test.ts`: every dead end flagged one way, every lane AI traffic may
    drive clear of the walls, and `edgeIndex.nearest` the nearest edge by brute force over the map
    and 300 m outside it; `lane-climbs.map-test.ts` and `lane-climbs-cesena.map-test.ts` (issue
    #270): no lane steeper than its class starts on from rest, each class's network one piece, the
    trucks' and the buses' all loops, and on Lunigiana a truck, a bus, a tractor and an Ape stopped
    on the steepest lanes left to them moving off; `walls.map-test.ts`: a box touching only a corner
    of a trunk's square returning its four edges, for every tenth tree and every one within a metre
    of a seam; `under-decks.map-test.ts`, `under-decks-cesena.map-test.ts` and
    `under-decks-l.map-test.ts` (the test region's skipped without its build): on every road bridge
    of each, a walker from where there is room to stand under the deck, and a Panda from where there
    is room for the truck, never come up onto it, and the roads meeting its ends still lead onto it
    on foot, on their centreline and their verges, and by car ([map.md](map.md#checks-and-tools));
    `water.map-test.ts`: every bridge's verges over the water on the deck in a spate;
    `trains-world.map-test.ts`: animals brought out along the whole of Monzone's line, 250 m apart
    (92 games, 337 animals), none on its track at grade;
    `src/sim/water/__tests__/channel.map-test.ts`: the whole rail bed dry where a stream crosses it;
    `spans.map-test.ts` beside it: where every waterway runs in its river polygons, to the bit as
    `insideSpans` finds it; `rivers-shared.map-test.ts`: the river polygons a tile takes from the
    others in memory, to the bit those it works out alone; `rivers-walked.map-test.ts` and
    `rivers-walked-cesena.map-test.ts` beside it: the water in and by every river polygon as a walk
    over all its edges and reaches answers; `season-snow.map-test.ts`: Monte Alto's north face white
    on a new game started on 15 January or 1 March and bare on 15 July (issue #23);
    `src/sim/rail/__tests__/lines.map-test.ts` and `crossings.map-test.ts`: `lines.test.ts`'s and
    `crossings.test.ts`'s checks over every line, its run-outs included, station and level crossing;
    `roads.map-test.ts`: the middle of every traffic step into a box inside its clearance, or the
    step long.
  - `src/render/__tests__/chunk-tiles.map-test.ts`: a chunk's base holding its terrain's tiles and
    one tile owning each chunk, a view finding the chunks that measuring every chunk finds and a
    frame measuring at most 1,000 wherever on the map it looks (`chunk-tiles-cesena.map-test.ts`:
    on Cesena), every chunk's build reading its
    base and some chunk reading past its square (a crossing's chunk the ground under its road
    ribbons); `chunk-tiles-slice-1.map-test.ts` to `chunk-tiles-slice-4.map-test.ts`: with only some
    tiles in every chunk that builds reading only those and building as with every tile in, at every
    level crossing, platform, tunnel mouth, road tunnel portal and head wall, and corner of the map
    (the 244 spots of `chunk-tile-spots.ts`, spot k in slice file (k mod 4) + 1; the one test took 184 s in one
    file); `trees.map-test.ts`, `chunks.map-test.ts` and `rail.map-test.ts`:
    their checks over every chunk (`trees.map-test.ts` also the beech's share of the woods' trees in
    each band of height within 10 points of the forest inventory's,
    [map.md](map.md#known-data-limitations)), `rail.map-test.ts`'s every chunk over the box and its
    apron built from the pieces of all the listed tiles, handed in reverse key order, against its
    cut of the whole build of every tile's vectors joined (`chunk-cut.ts`), `rail.test.ts`'s checks over every crossing and
    tunnel mouth, and both rails drawn every metre of every drawn run out of a tunnel, where the
    trains ride (`checkDrawnRuns` in `rail-checks.ts`: it failed on all three maps
    before the run-outs); `rail-cesena.map-test.ts` and `rail-l.map-test.ts`, each in a process of
    its own: on Cesena and the L, `checkTerminals` (`lines.test.ts`'s run-out checks) and
    `checkDrawnRuns` (1,536 and 768 points); `stations.map-test.ts`: `stations.test.ts`'s over every
    platform and station; `tunnels.map-test.ts`, `tunnels-cesena.map-test.ts` and
    `tunnels-l.map-test.ts`, each in a
    process of its own (`tunnel-checks.ts`): over every road in a tunnel of Lunigiana, Cesena and
    the L, its
    ribbon at its floor every 0.5 m (a bend's mitre skews a ribbon within about a metre of its
    vertex, which 2 m samples passed over), its bore's walls as `tunnels.test.ts` checks the SR445's
    (none through a building passage), the baked mouths exactly the tunnels' mouths found again from
    the roads, a stood-back portal on its road's line facing out along it, a portal with its mouth
    open to its throat's end in its road bridges' colour, or a head wall at its road's end as
    `mouths.test.ts` checks Pieve San Lorenzo's, either clear of every other road and the track, at
    each with one, none at an open one and a reason for it from a closed set, by geometry
    (`whyOpen`: the ground at the mouth the clear height over the road, buried; a house over the way
    at its level within the
    mouth's end of the tunnel, the ground over that end lower than `leastWall`, or another road or
    the track in the room a head wall and its box would take, a road leading out of the mouth among
    them where its carriageway reaches past the arch's side, else it fails), round each mouth, 12 m,
    the roads at grade with the terrain 2 cm at most over them and their painted lines 1 cm or more
    over their ribbons at every point of a 0.25 m lattice on the mesh's grid, and no step where a
    ribbon's triangles meet (`checkLaid`: [Roads at grade](#roads-at-grade)), and the chunks within
    60 m of every road in a tunnel built from the tiles' pieces as a whole-map build cuts them; each
    pins its counts (roads in tunnels, passages, metres, wall triangles, mouths, portals, head walls
    and the open mouths buried, under a house, under too low a bank and with no room), so a new
    part's tunnels show, and so does a change to the ground by their mouths
    (the wall triangles were 3,459 and 633 while each road was cored at its chain's widest piece).
    Among Lunigiana's buried mouths are Vezzano Ligure station's stair stubs 1419380924 and
    1419380925: the path pass (issue #20) fits the subway's stairs over them at grade from their
    clearance over the bores ([map.md section
    7](map.md#7-road-and-rail-profiles-profilests-profile-fitts-deck-humpsts-chain-orderts-chainsts-lifted-runsts-grid-claimsts-terraints-rail-levelsts-road-levelsts-junction-reachts-path-passts)),
    so the stubs sink under the stairs and the ground at their mouths stands the bores' clear height
    over them; the same pass moves the ground round three mouths, one of which gets a portal and two
    of which are no longer crowded (29,764 wall triangles, 41 portals, none buried, 215 low and 22
    crowded before it); `ground.map-test.ts`: every drivable bridge;
    `terrain-ceiling.map-test.ts` and `terrain-ceiling-cesena.map-test.ts`: no terrain node standing
    over its block's ceiling, nor the coarse grid along a tile's last row and column;
    `shadow-box.map-test.ts` and
    `shadow-box-cesena.map-test.ts`: the shadow box through whole turns at the map's steepest fall,
    deepest gully and flattest ground, found over its whole coarse lattice (Lunigiana's and
    Cesena's); `sightline.map-test.ts` and `sightline-cesena.map-test.ts`: on every tile, by its
    seam and its first bridge and tunnel too, a sight line meeting what a look round each of its
    steps meets; `src/render/sky/__tests__/lamps.map-test.ts`: every lamp placed again as baked, on a
    wall between its windows, by a lit street and whole by day;
    `src/hud/__tests__/minimap.map-test.ts`: a tile's canvas, painted from only that tile's vectors,
    getting every fill and stroke the whole map would draw on it, in order and alike;
    `worldmap.map-test.ts`: the names the full map draws over the whole
    map's places with the player at the start: every town on 1920 × 1080, 1280 × 720, 1280 × 800 and
    844 × 390 screens, and every one of the 11 asked-for places and most of the towns and villages
    (fewer than half left out for the zoom to name) at 1920 × 1080; zoomed on each village and
    asked-for place the fitted map leaves out (4 times at 1280 × 720, 3 times at 1280 × 800, 8
    times on the phone), the frame naming it, and some
    being left out so the check checks something; two places of
    one name far apart being two (Sarzana's village Castello and Bagnone's hamlet, Zeri's hamlet,
    Aulla's Groppo and Bagnone's, while OSM's two Argigliano nodes stay one); and a player in each
    village's or asked-for place's district finding it named at all three sizes, but Monzone, whose
    dot lies in Monzone Alto, one of the start's districts that name no place (the first check finds
    it named there); `worldmap-cesena.map-test.ts`: the Cesena city appears at 1920 × 1080, 1280 × 720 and
    844 × 390; `src/audio/__tests__/places.map-test.ts`: the ambience over the whole map and
    its dogs and owls; `src/audio/places/__tests__/track.map-test.ts`: the rails' joints and
    switches along every line, end to end; `water.map-test.ts`: the rivers' sound's reaches, over
    1,500 boxes (half of them within 80 m of a seam), as one 32 m broad phase over every reach of
    the whole map's water gives them, in the same order, each once.
  - `src/tools/__tests__/bake.map-test.ts` and `cesena-bake.map-test.ts`: each map's baked tables
    and its place are what the game's code makes of it now ([map.md](map.md#checks-and-tools));
    `cesena.map-test.ts`, on Cesena read whole: every road with its line, every piece of the Savio
    over 8 m and at most 120 m wide, the clearance under every road bridge, and its trunk road and
    slip roads driven by traffic but no Ape, and nobody walking or parked by them;
    `overview.map-test.ts`: each built overview the image its whole map paints now (a stale one,
    after a change to the look, the palette or the vectors, wants `pnpm maps`);
    `playtest-drive.map-test.ts`: the playtest bot's default drive, the SP59 from Monzone to Vinca
    across the x = 0, y = 0, y = −2000 and x = 2000 seams, chained from the whole map's road lines;
    `src/__tests__/maps.map-test.ts`: every tile of both maps and, built or in CI, of the test
    region (the L) at its URL, at most 0.7 MB, and each map's global JSON line at
    most 8,000,000 B (format versions 6 and 7 moved the graph, the lanes, the residents, the parked
    spots, the farms, their centres and the lamps off it into packed sections to stay under it);
    `src/tools/__tests__/seams.map-test.ts`: on both maps, one height for every node two tiles
    share, and every wall stored once, those across a seam carrying on and found from either side
    within `walls.reach`.
  - `src/tools/__tests__/l-region.map-test.ts`: the L test region `lunigiana-l` as built in
    `test-maps/` (`pnpm maps` builds it; skipped, saying how, without the build, but failed in CI,
    which builds it): its outline walls close it, its road exits are capped, a flood on foot from
    the start stays in it, every graph node, spawn, POI, platform and building lies in it, no wall
    lies far outside it, no tree beyond it stands on a road, stream or building of lucido's, and no
    road, river, rail or barrier of it repeats a vertex in a row where the outline cuts it (road
    1002673816 repeated (0, 1912.5) at its notch's side until a cut on a vertex's 0.1 m point took
    its place; [map.md](map.md#test-regions));
    `coast-sea.map-test.ts` and `coast-shore.map-test.ts`: the shipped map's coast, its nine tiles
    x −14000…−8000 by y −16000…−10000 (`readMapWindow`, `coast-map.ts`): the sea's nodes under 0 m but at the
    coastline, its floor on the survey's isobaths, the sand beaches at 0–3 m, the pebble beaches at
    0–3 m by the sea and to their recorded limit further in, the Magra and every piece ending in
    the sea at 0 m, the catchments' outlets, no walk wall on the sand from a slope or the sea, every
    pier walked from its landward end, the breakwaters walled for vehicles and crossed on foot, no
    parked car or tree on the sand or in the sea, the coast's districts
    ([map.md](map.md#test-regions));
    `x3-region.map-test.ts`: on the 3x test region against lucido alone (`lunigiana-lucido`, as
    the shipped map is no longer lucido), every terrain node in lucido's rectangle is lucido's, its
    land cover more than 50 m inside lucido's edge, and the lamps, water beds and parked spots'
    levels it bakes, every platform lies in its play area, and after a 60 s stand at the start, on
    seeds 1–6, the parked cars within 300 m of it are the dice's and the same on both maps, spot,
    model and paint (`stand.ts`, a process each; skipped without both builds, which only a hand
    builds; [map.md](map.md#test-regions));
    `src/sim/__tests__/parked-far.long-test.ts` the dice's with three times the spots, the new ones
    far away, and `parked-place.test.ts` the same car on a spot listed at two indices.

  Measured on 2026-10-30 on a 14-core Apple-silicon Mac under a load average of 50–95 from other
  work, each file run alone: the split took `pnpm test` from 1,177 tests in 181 files and 228 s of
  CPU (user and system, summed over the files) to 1,141 in 177 files and 207 s, and `pnpm test:map`
  then held 58 in 20 files and 28 s (chunk-tiles 6.2 s, the map invariants 4.8 s) and took 5.2–11 s.
  The wall clock of `pnpm test` stayed about 28 s (28.6, 28.1 and 48.2 s before; 26.4, 40.7 and
  28.3 s after): it is the longest file's, `population.test.ts`, 17.6 s of CPU alone. On 2026-10-31
  the rail checks moved the same way: `rail.test.ts`, which drew every road and river to find the
  dashes by the crossings, went from 30 tiles read and 2.1 s of CPU to 8 tiles and 1.3 s. With the
  seams, the two test regions, the water areas, and the lines, crossings, traffic steps, stations,
  rail bed and rail joints moved or added since, `pnpm test:map` holds 100 tests in 29 files (2026-10-31, under a
  load average of 4–26): 36 s of CPU with each file alone (chunk-tiles 6.2 s, the map invariants
  4.7 s) and 5.9–6.3 s of wall clock, with the 3x test region's 5 checks skipped; with the 3x built
  they add 46 s of CPU (`stand.ts` on 12 games, a process each) and the wall clock is 8.8–9.5 s.
  With the vectors in the tiles (#63), the checks that read them whole (the ground and surface
  oracles, the vectors' cut, the residents and the farms, the overview, the location, the rivers'
  sound, the default drive) joined `pnpm test:map` and `pnpm test` keeps their sampled versions
  round Monzone: with the water areas (#73) too, `pnpm test` holds 1,299 tests in 213 files and
  `pnpm test:map` 133 in 41 files, 128 passing and the 3x test region's 5 skipped, and `rail.test.ts` reads 7 tiles. What still
  grows with the map in `pnpm test` is setup, not checks: every process that loads the sim decodes
  the whole global file, though it now holds no vector geometry, and each
  `World` plans every chunk
  ([Rendering](#rendering)).

  On 2026-11-01 (#70) the long checks left `pnpm test` for `pnpm test:long`, the chats' watch
  stopped once every talker had left (seeds 12 and 20, which start four chats, two running their
  course, instead of 9–16, whose four ran 7,500 steps each: 9.2 s to 1.6 s), the compile cache came
  in, and two lookups every wheel and foot makes each step got cheaper with the same answers to the
  bit (`terrainZ` reads a cell's four nodes in one tile lookup off its tile's last row and column,
  over 2.6 million points; `rigFor`'s key above): a 3-minute joyride in Gragnola went from 3.77 to
  3.21 s. Each file alone, `pnpm test` went from 1,246 tests in 203 files, 169 s of wall clock and
  226 s of CPU summed, to 1,180 in 200 files, 62 s and 92 s; `pnpm test:long` holds 68 in 29 files,
  73 s and 99 s, its longest `crash.long-test.ts` at 11.8 s. Run whole, `pnpm test` took 26.7–28.3 s
  on main (246 s of CPU) and 10.8–10.9 s now (102–103 s), `pnpm test:long` 16 s; with #73's water
  areas in, `pnpm test`'s 1,208 tests in 204 files take 10.9–11.6 s (105 s) and `pnpm test:long`'s
  71 in 30 files 15 s, on the 14-core Apple-silicon Mac (10 performance and 4 efficiency cores)
  under a load average of 11–48, two performance cores held by other work throughout. It is
  throughput, not a long file, that sets the wall clock now: the 13 workers stay busy to the end,
  and the slowest file takes 1.9 s alone.

Git hooks come from `lefthook.yml`; `pnpm install` installs them (lefthook's own install script,
allowed in `pnpm.onlyBuiltDependencies`). Before a commit, `oxfmt` rewrites the staged files and
stages the result, with any unstaged edits to them held aside, then `oxlint` checks them. Before a
push, `pnpm format:check`, `pnpm typecheck` and `pnpm lint` run in parallel; the tests are left to
CI. `git commit --no-verify` skips the hooks, never CI.

Agents get one Claude Code hook, from `.claude/settings.json`: before every Bash or Monitor call
it runs `.claude/hooks/no-poll.ts`, which refuses a foreground polling loop (an `until` or `while`
loop round a `sleep` or on one, `while sleep 10; do …`, or a `for` loop round a `sleep` of 5 s or
more) with exit code 2 and a message telling the agent to start the build with
`run_in_background` or wait on a condition with the Monitor tool. The hook's matcher is
`Bash|Monitor`, and it passes every Monitor call: with `Bash` alone, Claude Code would run it on
each Monitor call as a Bash call, a foreground loop to the hook, and refuse the wait its message
asks for. Such loops held each session blocked until the build ended, up to the Bash tool's
10-minute cap per call, about 19 h over the parts #19–#26; the same loop with `run_in_background`
passes, as does a short `sleep` outside a loop (`sleep 2 && curl …`). It reads the command's text
less what no shell runs: a heredoc's lines (a script written with `cat > x.sh <<'EOF'`, a commit
message through `git commit -F - <<EOF`) and every quoted span (`grep -E "(until|while)"`) are
text, but a shell's own script still counts, the span after `bash -c` or `sh -c` and the heredoc
fed to `bash`, `sh` or `zsh`. `pnpm test` runs its tests (`.claude/hooks/__tests__/`), one of them
the hook itself fed a call's JSON on stdin, as Claude Code runs it, and `pnpm typecheck` and
`pnpm lint` cover it.

`src/sim/testing.ts` is the headless test kit:
`start(timeline, staging, { alone, trains, keys, seed })` makes a runtime of the game's `seed` (1 by
default) with scripted keys (or `keys`, a source the test plays as it goes) and collects every
`Impact`, `Honk`, `AirBrake`, `Cry`, `Lightning`, `Explosion` and `Whistle` emitted (`heard`); it has no train
unless `trains` (it ticks `noTrains`, from `src/sim/rail/testing.ts`, before setup: every line's
service off, so setup stands no train and no test meets one it did not ask for; the direct
`makeRuntime` tests by the line tick it too); with `alone`, whatever `Populate` brings is despawned
the step it comes, so a staged scene plays out undisturbed. `stage` clears the map (vehicles,
trains, people and animals) and places exactly the cars, trains, pedestrians, animals, bodies lying
dead, parked cars burnt out on their spots (`wrecks`) and parties with their followers a test needs
(`battistiTraffic(color, at?, speed?)` a traffic car on Via Cesare Battisti), `wear` sets every
vehicle's damage, `burning` makes a wreck that blows up at a given step, `World` inspects everything
as plain data (each person's look, mood, route, leader, `Down`, `Dead` and `Witness`, each animal,
the handling, the damage, the clock, the weather and the world's random stream, `rng`, the parked
cars' `Parking`, and through `TrainWorld` the trains, whether stolen, `Railway`, `LevelCrossings`
and `RailRng`), `LOOK` is a test person, `facing` places things in front of a house wall on Via
Cesare Battisti, and `drive` steps one vehicle with `advance` alone (test ground, no walls) under a
given handling, its engine worn as given, on ground as wet and snowy as its `weather` (dry when
omitted); after `stage` a game started with `trains` runs only the cast's trains until a
`SetTrains`, since setup's first trains are gone and no line has another due.
`src/sim/rail/testing.ts` adds `placeTrains` (replace every train), `railStep` (the railway's
systems alone, in `update`'s order), `groundTo` (wet or snowy ground everywhere), `setCrossing(box,
state)` (a box's cycle), `aiTrain(s, dir, v?, until?)` (an AI train on Monzone's line, running or
dwelling), `crossedBy(box, line)` (where a box crosses a line), `wayInto(box, approach)` (the tabled
traffic step farthest back into a box and the one leading into it), `liveKeys()` (keys held, let go
and tapped as a test goes, for `start`'s `keys`), `aboard` (the player seated in the first train's
active cab), `atDoor(s, facing, end, side)` (where someone stands to board at a cab door) and the
fixtures `MONZONE` (the station nearest the start) and `RIOLO` (its level crossing), and the spots
`railBridge()` (the line's highest bridge), `lowBridge()` (its longest over a stream, the ground
beside on the rail's level), `tunnelMouth()` (3 m inside a portal whose cutting is on the rail's
level), `underRoad()` (at grade under the road bridge by Equi Terme), `overRoad()` (at grade over a
road tunnel, the pedestrian underpass at Equi Terme), `besideWall()` (the first two stretches at
grade with a wall 3.3–5 m off the centreline), `acrossWall()` (the first metre at grade crossing a
drive wall on the track's level, a cutting's slope), `downToBox()` (a way on foot down a road onto a
level crossing, along the box's road line the global file keeps, `MAP.derived.crossings`) and
`underpassWays()` (every way on foot along a road into a road tunnel under the line, to under the
track, among the roads of the tiles Monzone's line crosses, in the whole map's order, and at each
tunnel mouth those of the mouth's tile), found by geometry the first time a test asks for one: each
searches the line, and most of the 55 test files that load the kit (37 of `pnpm test`'s 204) read
none; found as the kit loaded, they cost each of those processes about 75 ms. `src/sim/scene.ts`
holds the
reaction tests' scenes on Via Cesare Battisti and a `start` on a seed of the test's choosing, so a
rule that rolls dice is checked over several rolls.

### CI

`.github/workflows/ci.yml` runs every gate of `pnpm check` on each pull request, as jobs side by
side, and deploys `main` to GitHub Pages once they pass. A pull request merges minutes after CI
turns green, so CI's wall time is what it waits on; `pnpm ci-times` measures it, and every deploy
against its check ([docs/specs/faster-merges.md](specs/faster-merges.md)).

- `plan`: the maps' cache key and whether the cache holds it, and `src/tools/ci-plan.ts`'s
  outputs: the tree the run checks out; `markdown`, a pull request that changes only Markdown or
  files under `docs/`; and, on `main`, `promoted`, the merged pull request's last successful run
  when it tested this very tree.
- `format and types` (`pnpm format:check`, `pnpm typecheck`), from the start.
- `raw inputs`: `data/raw`, fetched once for the run ([map.md](map.md#pinned-inputs-and-ci)).
- `maps`, and `reproducible` when the key misses the cache: the x64 and arm64 builds side by
  side.
- `lint and tests` (`pnpm lint`, `pnpm test`), `long tests` (`pnpm test:long`) and `map tests 1/6`
  to `6/6` (`node --test --test-concurrency=2 --test-shard=<i>/6` over the `*.map-test.ts` files,
  every sixth file a runner), once the maps are in. A shard waits for its slowest file, so a map
  check that takes over 150 s alone is cut into slices (CODING_STANDARDS.md). A Markdown-only pull
  request skips the long and the map tests, which read no Markdown, and keeps lint and `pnpm test`,
  which checks every Markdown link and anchor (`markdown-links.test.ts`) and two of whose tests read
  README.md (`pin-raw.test.ts`, `title.test.ts`).
- `check`, the job the ruleset requires: it fails when a job before it failed or was cancelled,
  when a job the change needs was skipped, or when the two builds' hashes differ. Then it caches
  the new maps, and on a pull request it uploads an artifact named `tested-<tree>`.
- `pages` and `deploy`, on `main` after `check`: `pages` runs `pnpm build --base=./` with the maps
  from `main`'s cache and uploads the site, and `deploy` publishes it on GitHub Pages from a job of
  its own (on 2026-12-10, deploy-pages in the uploading job listed no artifact half a second after
  the upload). When
  `plan` found the merged pull request's run for this tree, `main` skips the
  raw inputs, the builds and the tests: `check` copies that run's maps and raw inputs into `main`'s caches, and
  the deploy goes out minutes after the merge with the maps that run tested. The squash merge and
  the ruleset's "up to date" rule give `main` the tree the run tested; a push that bypassed them
  finds no such run, and `main` runs every job first. Before this (to 2026-12-10), Pages deployed
  on every push without waiting for CI, and built or restored the maps on its own.
