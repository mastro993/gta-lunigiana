# Simulation and system order

`src/sim/index.ts` is the entry. It re-exports the schema, defines the schedules, and exports
`makeRuntime({ seed, start?, gunplay?, services, debug? })`, which makes a runtime with the starting
resources: `Time` (60 Hz clock), `Rng` (seeded from `seed`), `WeatherRng` (seeded from `seed ^
0x9e3779b9`), `RailRng` (seeded from `seed ^ 0x7f4a7c15`), `GunRng` (seeded from `seed ^
0x94d049bb`), `Gunplay` (`gunplay`, false when omitted), `Parking` (`seed` itself, as an unsigned
32-bit integer, and no spot wrecked), `Score` (zeroed), `View` (home view), `Handling` (a new game's
knobs, `DEFAULT_HANDLING`: the Balanced preset), `GameClock` (`start` at rate 1), `Weather`
(`initialWeather(start, weatherSeed)`, `weatherSeed` being `WeatherRng`'s first state: clear and
calm, dry ground, the season's snow line, and a calm plan the first step draws that holds clear for
90 game minutes, so the tests' first 600 steps stay storm-free), `Rivers` (`initialRivers(start,
weatherSeed)`: the year before the start run an hour at a time under the weather seed's plans,
[water.md](../water/flow.md#a-new-games-rivers)), `Railway` (every line's next train due at step 0,
from its start), `LevelCrossings` (every crossing open) and `Input` (idle controls).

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
  dwells and the layovers ([gameplay.md](../gameplay/trains.md)), so the railway's draws never change
  what traffic, people or animals draw (a train in a car's way still changes when it draws its next
  turn). Its seed is `seed ^ 0x7f4a7c15`, another offset on the same mulberry32 cycle.
- The guns draw from their own stream as well, `GunRng`, so a shot never changes what the others
  draw ([Firing](../gameplay/guns.md#firing)).
- The parked cars draw from no stream: whether a spot holds a car, and which, comes from a hash of
  the spot's place and `Parking.seed` (`src/sim/population/parked.ts`), so a spot holds the same
  car each time the player comes back, whatever was drawn in between, and keeps it when a build
  adds or drops other spots ([gameplay.md](../gameplay/population-traffic.md#parked-cars)).
- The clock, the sun and moon, the climate and the weather are pure functions in `src/sim/sky/`
  ([weather.md](../weather.md)). The host calls the same functions to draw, play and show them, so the
  snow it draws is the snow the tyres feel.

### Schedules and system order

`setup` runs once after the runtime is made:

1. `SpawnWorld` (`systems/spawn.ts`): the player (with their first gun in a game with guns), the two
   Carabinieri cars and the parked cars the spots' hash gives the spots within 300 m of the start,
   including Cesena's reserved Panda (`PARKING`,
   [gameplay.md](../gameplay/population-traffic.md#parked-cars)).
2. `applyDeferred`
3. `FillPeople` (`systems/populate.ts`): the first fill, as many people out around the player's
   start as `Populate` keeps at the clock's hour and in the weather, each party out for what the
   hour draws, from 4 m to 120 m ([gameplay.md](../gameplay/population-people.md#the-first-fill)).
4. `FillAnimals` (`systems/populate-animals.ts`): the animals `PopulateAnimals` keeps there at the clock's hour. The
   farm lists of the tiles round the start are worked out by its first count of the farms there.
5. `FillTrains` (`rail/dispatch.ts`): each line's first train, dwelling at its station nearest the
   player's start that no train placed already stands on, facing the way past the line's point
   nearest the start, never toward a train placed ahead on shared track that faces it
   ([gameplay.md](../gameplay/trains.md#the-service)). It comes after the people and animals
   so they take the same entity ids as in a game without trains: a gatherer's distance from a body
   hashes its id.
6. `FillPlatforms` (`rail/passengers.ts`): the passengers waiting at the stations round the
   player's start, from 4 m to 140 m ([gameplay.md](../gameplay/trains-passengers.md#how-many)).
7. `applyDeferred`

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

### The `update` schedule

`update` is one fixed step (`STEP = Clock.hz(60)`):

| # | System | File | Does |
|---|---|---|---|
| 1 | `AdvanceTime` | `index.ts` | advances `Time` (Ritmo `Clock.system`) |
| 2 | `CaptureInput` | `index.ts` | copies the `PlayerInput` snapshot into `Input` |
| 3 | `StorePrevious` | `index.ts` | copies every `Pose` into `PrevPose` (for interpolation) |
| 4 | `TurnView` | `index.ts` | turn keys: the view's quarter turns (`View`); driving, the seat nearest the car's heading |
| 5 | `ApplyHandling` | `index.ts` | each `SetHandling` request sets its knob in `Handling`, kept in the knob's range |
| 6 | `ApplyClock` | `index.ts` | each `SetClock` request sets the game time and/or its rate in `GameClock`, kept in range (2000-01-01 to 2100-01-01, rate a whole 0–3600); a time set back or into another Rome year also starts `Rivers.low` again from the soil |
| 7 | `ApplyWeather` | `index.ts` | each `SetWeather` request forces a regime or hands the weather back to the day's plan, settled at once when asked, under the plan of the day the clock is on |
| 8 | `ApplyTrains` | `rail/dispatch.ts` | each `SetTrains` request makes a train due now on every line no AI train runs on (`Railway`) |
| 9 | `ApplyPlayer` | `systems/reach.ts` | each `SetPlayer` request puts the player at its pose, standing still (`Pose` and `PrevPose`, no `Motion`): on foot on the ground there at the terrain's level (`Footing`, as `Respawn` does), driving a vehicle with it, settled on its springs (`settle`), their footing under it; dropped when a number in it is not finite, it lies outside the play area (`inPlay`: inside `MAP.outline`, its edge included) or the player drives a train; each it applies is a `Jump`, from where the player stood |
| 10 | `AdvanceClock` | `systems/sky.ts` | moves `GameClock` on by its rate (a game second a step at rate 1); at rate 0 it stands still, unwritten |
| 11 | `AdvanceWeather` | `systems/sky.ts` | over the step's game seconds, draws the day's plan from the weather seed when a new Rome day begins (at rate 0 only that), moves toward the regime it sets for the hour and eases `Weather` toward it, wetting, drying, snowing and thawing the ground; over its real time, drifts a thunderstorm's cell and emits `Lightning`, drawing from `WeatherRng` |
| 12 | `AdvanceRivers` | `systems/sky.ts` | over the step's game seconds, the weather's precipitation fills the catchments' snow, soil and stores and they drain into the rivers (`Rivers`, [water.md](../water.md)); `low` follows the soil down while the woods' drought window is open and restarts from it outside |
| 13 | `GrabBody` | `systems/dragging.ts` | G grabs or releases the one pedestrian in reach; combat, guarding, the action key and entering a vehicle release a held body first, and a committed combat pose cannot start a grab |
| 14 | `EnterExit` | `systems/enter-exit.ts` | action key: enter, steal, carjack, get out; a train at its cab doors (`rail/boarding.ts`): its AI driver flees (out of the far cab where the active one has no door at grade), the far cab becomes the active one; getting out needs a stand at grade, the platforms' side first, and with none the player goes through to the far cab; out, the player stands on the ground beside it on their footing's level (`Footing`) |
| 15 | `applyDeferred` | | applies the enter/exit commands, so the blast knows who sits in which vehicle |
| 16 | `FlyRockets` | `systems/rockets.ts` | moves the rockets in flight and bursts those that meet something or reach their range (`RocketBurst`) |
| 17 | `applyDeferred` | | takes the burst rockets away |
| 18 | `Explode` | `systems/explosions.ts` | lights a burning wreck's fuse; a wreck whose fuse has burnt down blows up, and so does this step's `RocketBurst` (`Explosion`): hits and shoves the vehicles near it, kills, knocks down and scares the people; a vehicle beyond the player's reach (`inReach`) is left as it is: its fuse waits and no blast reaches it |
| 19 | `Wade` | `systems/water.ts` | who is in the water: every person on foot and every animal in a river, a stream, a lake or the sea gets `InWater`, swimming once off its feet, and loses it on dry ground |
| 20 | `applyDeferred` | | applies the blast's deaths and knockdowns and who is in the water, before anything moves |
| 21 | `Melee` | `systems/melee.ts` | advances strikes and NPC decisions, resolves contact, health and falls, and emits `MeleeSound` |
| 22 | `applyDeferred` | | makes new combat poses and knockdowns visible to the foot controllers |
| 23 | `HandleGuns` | `systems/handle-guns.ts` | takes the guns asked for (`GiveGun`), switches between the slots and hands free, loads the gun in hand, and keeps it in hand (`Aiming`) only where it can be used |
| 24 | `applyDeferred` | | makes the gun just taken in hand or out of it visible to the next two |
| 25 | `Shoot` | `systems/guns.ts` | raises the gun, finds the crosshair, opens and closes the spread, and fires: one line check a bullet or pellet, or a launcher's `Rocket` sent on its way, told by a `Shot` ([Guns](../gameplay/guns.md)) |
| 26 | `Wound` | `systems/wounds.ts` | takes the damage of this step's `Shot` from the people and animals it hit: pushed, staggered, bolting or dead ([Wounds and health](../gameplay/guns.md#wounds-and-health)) |
| 27 | `applyDeferred` | | makes the staggered and the dead visible to the foot controllers |
| 28 | `Heal` | `systems/wounds.ts` | the player's health climbs back to half, 10 s after the last hit |
| 29 | `PlayerFoot` | `systems/foot.ts` | player walking the way `move` points, as fast as it is pushed, sprinting, sliding when down; in the water wading or swimming with the current |
| 30 | `PlayerDrive` | `systems/drive.ts` | the player's controls into the driven car's or train's `CarInput` |
| 31 | `Crossings` | `rail/systems.ts` | each level crossing moves on through its cycle (`LevelCrossings`: open, warning, lowering, closed, raising) from whether a train demands it now: moving at it, standing ready (an AI train about to go, the player's with its lever forward) or on it |
| 32 | `TrafficAI` | `systems/traffic.ts` | AI drivers write their `CarInput`, aiming down their lane as far as they go straight clear of the walls and of drops past the road's edge (`aimAlong` in `systems/aim.ts`) and, by a bridge's ends, as near the middle as on it (`besideRailings` in `drive-line.ts`), braking for vehicles, people, animals and the cars of trains on their level (`onPathLevel`: the ground the driver's wheels come to rolling along its path to where each reaches into it, `rolledTo` in `map/ground.ts`, on one level with the other's there, `onOneLevel`), slower and keeping further back where the road is wet or snowy; at a level crossing (`rail/roads.ts`, reading `LevelCrossings` this step) they stop for a box not open (from the lowering on always, and short of the trains' envelope) and keep it and the junction before it clear, patient while it is closed for a train; a driver held up honks (`Honk`), then backs up, no farther than a drop, or turns round within the carriageway in as many moves as that takes (`turnStep` in `systems/turning.ts`), never beside a line's track; a bus brakes for the bus stop ahead on its lane and stands there 15–20 s, its brakes' air venting as it comes to stand (`AirBrake`), the cars queued behind it patient (`bus-stops.ts`); a car beyond the player's reach (`inReach`) is skipped, its route and controls kept |
| 33 | `TrainAI` | `rail/service.ts` | AI train drivers write their lever (`CarInput`): line speed, braking curves to the next station's stop point, behind a train ahead on their track (any line's, on shared track; short of where one coming at them will stand) and short of a crossing whose arms are not down, standing where they are while one within their braking distance comes down; they dwell at stations while the game clock runs (`TrainRun`), drawing from `RailRng`, and whistle entering long tunnels (`Whistle`); a person, an animal or a vehicle on the track ahead on their level, a vehicle touching their body alongside, or another train against either end, holds them (`rail/lookout.ts`): the emergency brake and the urgent whistle, the horn, then a creep on; shoved while dwelling, they pull the emergency brake |
| 34 | `Pedestrians` | `systems/pedestrians.ts` | people move as their mood says: walk their routes, keep by their leader, stop, gather, run; the down and the dead slide except the held body, whose constrained drag move runs next; out of their depth in the water they make for the bank, and the current takes the down and the dead |
| 35 | `MoveDraggedBody` | `systems/dragging.ts` | the held person's constrained follow point, swept through walk walls; releases on a stretched tether, a missing body or incompatible combat, vehicle or down/dead player state |
| 36 | `Animals` | `systems/animals.ts` | animals rest, wander (in the play area, never onto the track), keep by their walker and run from what scares them, a vehicle or a train only on their level, and this step's whistles too; free dogs bark; the down and the dead slide; out of their depth in the water they paddle for the bank; cries are `Cry` events |
| 37 | `VehiclePhysics` | `systems/physics.ts` | every vehicle moves on its springs and tyres from its `CarInput` under the `Handling`, each tyre's grip lowered by the wet and the snow under it, buoyed and dragged by a river, and its engine drowned for good once one stands over its air intake (`Damage.drowned`); a fence or a hedge it hits hard enough breaks and leaves a breach (`Breaches`); wall and ground hits are `Impact` events, sliding tyres `Skid` events; a vehicle beyond the player's reach (`inReach`) is skipped, before its sleep and its water are looked at, and tagged `Frozen`; back in reach, it is first floated on the water risen round it meanwhile (`afloat`) |
| 38 | `TrainPhysics` | `rail/systems.ts` | every train moves along its line from its lever: traction, brakes, running resistance, grade and curves, on rail the weather leaves wet or under snow (`TrainMotion`); the player's under SCMT to the buffer stops `buffersOf` places (`rail/collisions.ts`): at the drawn run past each terminal, or at the line's end at a terminus; any other to its run-outs' ends, which at a terminus is the terminus; trains on one track that meet go on at their common speed; a buffer struck is a `wall` `Impact`, a train struck a `train` one |
| 39 | `Contacts` | `systems/contacts.ts` | car–car, car–person, car–animal, person and animal contacts on one level (`onOneLevel`: a vehicle's level read where they touch, a body's `Footing`), knockdowns and deaths (`Down`, `Dead`); car–car hits, knockdowns, kills, a cow struck and a car stopped against a wall by a pinned person or animal (faster than `KNOCK_SPEED`) are `Impact` events; a fence or a hedge behind them breaks if the car would break it (`Breaches`); a vehicle beyond the player's reach (`inReach`) touches nothing |
| 40 | `TrainContacts` | `rail/strikes.ts` | trains strike what touches their cars on their level, shoved by nothing: vehicles shoved clear or dragged along their wall, wrecked faster than 14 m/s or dragged against a wall faster than 3 m/s (a `train` `Impact` as a contact begins, against `PrevPose` and `TrainMotion.prev`, and the wrecking blow); people and animals on their `Footing` pushed aside, or knocked down by the train's own speed into them and maybe killed by the train's death curve, the player too (`Impact` with the train as its `car`); a vehicle beyond the player's reach (`inReach`) is passed through |
| 41 | `CrashDamage` | `systems/damage.ts` | this step's `Impact` events wear the vehicles they struck (`Damage`), a train's as a wall's; a traffic car wrecked (destroyed, or its engine drowned) is abandoned, its driver fleeing (none beyond `PEOPLE_BEYOND` of the player: `LeaveBehind` would take him) |
| 42 | `RideAlong` | `systems/drive.ts` | the driving player takes the car's pose and motion, or the pose of a train's active cab and the train's motion |
| 43 | `FindFooting` | `systems/footing.ts` | after the last move, settles every `Footing` where its body now is (`footing.ts`): a body on foot keeps to the level it was on (the ground nearest its last, decks and tunnels out to their verges), one swimming hangs its feet 0.7 of its height under the surface (`feetAfloat` in `water/swim.ts`), the player driving stands on the ground under the car on its wheels' ground, or on the rail head under the train's active cab |
| 44 | `Recover` | `systems/contacts.ts` | knocked-down people and animals get up, never the dead or the body held by `BodyDrag`; pedestrians then flee, animals bolt |
| 45 | `Perceive` | `systems/perceive.ts` | pedestrians take in this step's hits, crashes, horns and whistles, the vehicles on their level (the cars of trains among them), bodies and people around them and the level crossings closing (`rail/senses.ts`; held there as patiently as a driver), and set their moods; cries are `Cry` events; marks `Witness`es, lets go of a leader gone or dead |
| 46 | `Passengers` | `rail/passengers.ts` | passengers act on their station's train: while an AI train dwells standing at their station, its doors not yet closing, those waiting walk to its nearest passenger door and get in there; those on their way when the doors close, or with no train, step back behind the yellow line and wait there; one whose reaction has run out waits again on its platform or, off it, walks on as a walker; at a train's `DoorsOpen` at a station whose middle lies within 140 m, as many as would wait there step out and walk the platform's way off to the street, then on as walkers, or down the stairs, where they go, as does one knocked down there; it reads the ground only at such stations and at its passengers' (`STEP_REACH`) ([Passengers](../gameplay/trains-passengers.md)) |
| 47 | `InsultNearby` | `systems/insults.ts` | I chooses the player's Italian line and a contextual reply by personality and target, writes the saved `Insulted` exchange for HUD and audio, and sends aggressive repeat offences into the existing `Grudge` melee AI |
| 48 | `Startle` | `systems/fright.ts` | cats and pigs run from this step's crashes and struck bodies (`Cry`) |
| 49 | `DragReaction` | `systems/dragging.ts` | an upright living victim keeps a struggle pose and periodic cries until its deterministic escape step |
| 50 | `Respawn` | `systems/explosions.ts` | the dead player comes back on foot at the start after 4 s, on the ground there (`Footing`): a `Jump`, from where they lay |
| 51 | `LeaveBehind` | `systems/reach.ts` | the people (the dead too) farther than `PEOPLE_BEYOND` (250 m) and the animals farther than `FROZEN_BEYOND` (500 m) from the player along either axis go, at the `applyDeferred` after `PopulateAnimals`: only a jump of the player (`Respawn`, `SetPlayer`) leaves anyone there, since `Populate` and `PopulateAnimals` despawn them beyond 140–180 m every 0.5 s, and a traffic wreck beyond `PEOPLE_BEYOND` is abandoned with no fleeing driver (`CrashDamage`), whom this system would take a step after `Pedestrians` had moved him; a walker's choice of its next edge reads the residents of edges up to about 300 m past its node, so people left 250–500 m out would read past the tiles in memory |
| 52 | `Mend` | `systems/mend.ts` | the breaches in fences and hedges (`Breaches`) more than 400 m from the player mend (`MENDS_BEYOND`), but one a vehicle stands in |
| 53 | `SpreadFire` | `systems/wildfire.ts` | lights the dry vegetation round each of this step's `Explosion`s, every 0.5 s spreads the wildfires to the cells beside them and burns them out, and mends the burnt ground more than 400 m from the player; draws from `Rng` only while something burns ([Wildfires](../gameplay/wildfire.md#wildfires)) |
| 54 | `Scorch` | `systems/scorch.ts` | every 0.5 s the cells burning now take health (`Fighter`) from the people on foot in them, who die at none, and damage the vehicles over them; the walkers within 12 m run ([What the flames hurt](../gameplay/wildfire.md#what-the-flames-hurt)) |
| 55 | `Dispatch` | `rail/dispatch.ts` | removes AI trains run past their line's drawn run and makes that line's next train due after a layover, drawn from `RailRng`; turns round an AI train dwelling at its line's terminus with no call left ahead (writes its `TrainMotion` to face the other way and inserts its `TrainRun` with the new direction, its driver changing ends); removes a stolen train the player has left once all of it is out of view (`VIEW_REACH`), its line's next train then due after a layover; sends a due train in at the run-out's end once its braking distance ahead (`entryClear`) and its run-out are free of any train (another line's entering that step included) and no AI train of another line would run track they share the other way from it, on it or still ahead (`headOn`, a terminus line's train counting its whole run back) |
| 56 | `Populate` | `systems/populate.ts` | every 0.5 s spawns traffic up to the traffic demand's target for the place, the Rome hour of `GameClock` and the kind of day (never within 15 m of a level crossing, nor while 220 vehicles stand), in the kinds its edge draws, and despawns it beyond 320 m or, over the target, out of view, and spawns and despawns parties of people up to the count the residents near, the Rome hour and the rain and thunderstorm of `Weather` put out, each out for what the hour draws (a walk, an errand at a shop's door, an evening at a bar or in a square; [gameplay.md](../gameplay/population-people.md#what-people-do-by-the-hour)) (the dead beyond 140 m, like the living; over the count, out of view), and removes wrecks, destroyed or drowned, once out of view (`VIEW_REACH`), parked cars' left to `PopulateParked` |
| 57 | `PopulatePlatforms` | `rail/passengers.ts` | every 0.5 s brings out, out of view and within 140 m and 3 m clear of anyone standing, the passengers the stations round the player lack for their length, the Rome hour of `GameClock` and the rain and thunderstorm of `Weather`, at most 12 in all and none where a train stands with its doors open, and sends home those over the count out of view, the farthest first ([Passengers](../gameplay/trains-passengers.md#how-many)) |
| 58 | `PopulateAnimals` | `systems/populate-animals.ts` | every 0.5 s spawns and despawns the free animals, cows and pigs only in the farm hours of `GameClock`'s Rome time, those out of view going in after them |
| 59 | `applyDeferred` | | applies the commands since the blast's, so `PopulateParked` parks clear of the people, animals and traffic `Populate` and `PopulateAnimals` brought out this step |
| 60 | `PopulateParked` | `systems/populate-parked.ts` | every 0.5 s, and the step of a `Jump`, parks the car the spots' hash gives each empty spot 90–300 m from the player (out of view; on a jump's step, each within 300 m of the player more than 90 m from where they stood before it), clear of every vehicle, person and animal, while fewer than 200 vehicles that are not traffic stand; removes a parked car still as it was parked (`Parked`, undamaged, on its spot) beyond 400 m, and a parked car's wreck once out of view, its spot kept empty for good (`Parking.wrecked`) |
| 61 | `applyDeferred` | | applies spawns, despawns, inserts and removals |

### Why the systems run in this order

Controls, the handling, the clock, the weather, the rivers and a call for trains are settled before
movement, a blast and who is in the water are settled once getting in and out are applied and before
anything moves (the movement systems read `InWater` and the water under them this step), all
movement happens before contacts, crash damage is counted after both, from the same step's hits, and
contacts happen before the player's pose follows the car. Each footing is settled once the player's
pose has followed the car (`FindFooting`), the last move of the step, so the hosts read every
footing where its body is, and so does `Perceive` after it; the movers and the contacts read it
where the body stood at the end of the step before, one step's travel off (9 cm at the player's
sprint, 5.5 m/s), far inside the 2 m their level rules allow (`ONE_LEVEL`). `HandleGuns` and `Shoot`
run after `Melee`, whose blows put the gun away and open its spread, and before `PlayerFoot`, which
turns the body to the crosshair; `Wound` between the two, so a bullet hurts in the step it is fired.
The crossings move on before traffic and the AI train drivers,
which read them that step (`thisTick`), as `Perceive` does; the drivers write their levers and sound
their whistles before `Pedestrians` and `Animals`, which hear them in the step they sound, as
`Perceive` does, and `TrainPhysics` moves the trains after the vehicles and before the contacts;
`CrashDamage` (which damages no train) and `Perceive` read its `Impact`s in the same step.
`TrainContacts` comes last of the contacts: a train is shoved by nothing, so what it strikes ends
where it leaves it, and `CrashDamage` counts its hits in the same step. `Dispatch` takes trains off
and sends them in beside `Populate`, at the `applyDeferred` after `PopulateAnimals`, the one
`PopulateParked` waits for so that it parks clear of what came out in the step. The physics drives
on the crash damage counted the step before, and on a blast's in the same step. `Perceive` and
`Startle` run after the contacts and `Recover` because they read this step's `Impact` and `Honk`
events, which a save does not keep: read a step later, a restored game would miss them. The moods
they set move people and animals from the next step. `Passengers` runs after `Perceive`, so a
reaction takes a passenger's mood before its train does, and it reads `TrainAI`'s `DoorsOpen` in the
step it is emitted, as `Perceive` reads a whistle. `TrafficAI` and `VehiclePhysics` read `GameClock`
and `Weather` and work out the air once a step (`airAt`), so every wheel meets the wet and the snow
this step's weather left, meltwater included. `Scorch` runs right after `SpreadFire`, so it hurts
what stands in the cells burning now; a traffic car it destroys is abandoned, and a fuse lit, the
step after, as after a blast. `Populate` reads `GameClock` after `AdvanceClock` too, so the traffic
it keeps follows this step's hour, and `Weather` after `AdvanceWeather`, so the people out follow
this step's rain. Gameplay is in [gameplay.md](../gameplay.md), the weather in
[weather.md](../weather.md), the rivers and who meets them in [water.md](../water.md).

### What a step reads: the player's reach

A step reads the map only round the player, because the host keeps only the tiles there in memory
([Tile streaming](tile-streaming.md)). A vehicle farther than `FROZEN_BEYOND` (500 m) from the player
along either axis stands frozen: `Explode`, `TrafficAI`, `VehiclePhysics`, `Contacts`,
`TrainContacts`, `Scorch` and `CrashDamage`'s abandoning of a wrecked traffic car skip it (`inReach` in
`systems/reach.ts`, against the player's `Pose`; with no player everything is in reach), so its
state stays exactly as it was until the player comes back. People and animals never get that far in
play. A car's braking cone reaches `coneRange` round the arc its wheels steer, never round to the
far side of that circle, and `TrafficAI` reads the level of what is in it only within `SIGHT`
(`STEP_REACH` − `FROZEN_BEYOND`, 100 m) of the car, so what it reads for a car stays near it, on
the tiles in memory ([gameplay.md](../gameplay/traffic.md)). `ApplyPlayer` moves the player with
the other host requests, before anything moves.
`LeaveBehind` comes after `Respawn`, the player's last move of the step, so whoever a jump left
behind goes at the `applyDeferred` after `PopulateAnimals`, before the next step would read the map
there: placed early in the step, it swept a man off the track before `RideAlong` had carried the
player, boarding a train far from where they were staged, to him.
