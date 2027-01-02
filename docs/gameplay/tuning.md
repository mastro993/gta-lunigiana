# Tuning

## Where the constants are

| Where | What |
|---|---|
| `src/sim/tuning.ts` | `ENTER_GAP`, `DOOR_GAP`, `PERSON_RADIUS`, `WALK_SPEED`, `SPRINT_SPEED`, `KNOCK_SPEED`, `AIM_SPEED` (the pace with a gun held up), `PERSON_HEIGHT` (a person's height, 1.8 m: the headroom under a deck) |
| `src/sim/hash.ts` | `mix` and `hash01`, the integer hash for numbers drawn from a seed and a key with no random stream: the weather plan's days, the parked spots' cars, a fighter's profile and a dodge's side (`src/sim/systems/melee.ts`) |
| `src/sim/assists.ts` | the stability assist's gains (`YAW_GAIN`, `SLIDE_GAIN`, `STEADY_FROM`, `SLIDE_MOST`) and self-righting's (`RIGHTING`, `RIGHTING_GAIN`, `RIGHTING_FROM`, `RIGHTED`, `SETTLING`, `HOP`) |
| `src/sim/handling.ts` | `HANDLING`: each handling knob's group, name, description, kind, range and step; `REAL_HANDLING`; `HANDLING_PRESETS`, the three presets; `DEFAULT_HANDLING` (a new game's: Balanced) |
| `src/sim/vehicles.ts` | `VEHICLES`: each model's kind, lane class, body, mass, wheels, tyres, brakes, engine, gearbox, drag and suspension |
| `src/sim/traffic-models.ts` | the realistic-traffic spec's models (the 500, the Grande Punto, the Duster, the Tipo SW, the Ducato van, the T4.75 tractor and the Crossway bus), with their sources, which `VEHICLES` takes in |
| `src/sim/farm-edges.ts` | the farm edges the tractors work by (`worksFarm`, which `isFarmEdge` in `src/sim/route.ts` works out on first use and keeps) |
| `src/sim/bus-stops.ts` | how near an edge a bus stop snaps (`SNAP`), the carriageway's middle that serves both ways (`MIDDLE`), twins merged (`MERGE`), how near its lane's end a stop is seen from the next lane (`SPILL`), how far past a stop a bus still stops (`OVERSHOOT`); the dwell (`DWELL`) and the queue's patience behind a standing bus (`QUEUE_REACH`, `TOWARD`) are in `src/sim/systems/traffic.ts` |
| `src/sim/spawning.ts` | `PAINTS`, the cars' paints and their shares (Italy's used cars: grey, white and black lead), `VAN_PAINTS`, the vans' (white 57%), `TRACTOR_PAINTS`, the tractors' (their makers' blue, green, red and orange), and `BUS_PAINTS`, the buses' (a plain livery of no real operator, white most) |
| `src/sim/systems/explosions.ts` | `FUSE` (how long a wreck burns before it blows), `BLAST` (who dies, falls, flees, how hard vehicles are hit and shoved), `WASTED` (how long the dead player lies) |
| `src/sim/felling.ts`, `src/sim/wildfire.ts` | how near a blast fells a tree (`FELLS`) or a fence (`PAST`); what burns, how long and how high (`FUEL`), how far a fire gets (`REACH`, `CARRIES`) and how much a blast lights (`LIGHTS`) |
| `src/sim/systems/scorch.ts` | how fast a wildfire's flames take health and damage vehicles, and how near them walkers run (`SCORCH`) |
| `src/sim/damage.ts` | `DURABILITY` per model, `SCUFF`, the stages (`STAGE_FROM`), how ground hits count (bump stops, tumbling), how long one crash lasts, the torque a worn engine keeps and how often it misfires |
| `src/sim/tyres.ts` | `GRIP` per surface, wet (`WET`) and packed snow (`SNOW`), the slip curve, ABS and traction-control shares, load sensitivity, the static-friction speed |
| `src/sim/dynamics.ts` | substeps, bump-stop travel, damper limit, the body's ground contacts, in-air tumbling damping, the ground-hit speed |
| `src/sim/drivetrain.ts` | shift points, engine braking, driveline efficiency |
| `src/sim/interactions.ts` | `GRAB_REACH` (1.6 m), `INSULT_REACH` (3.5 m) |
| `src/sim/melee.ts`, `src/sim/systems/melee.ts`, `src/sim/systems/dragging.ts`, `src/sim/systems/insults.ts` | `STRIKES` (wind-up, recovery, reach, damage, push and stagger of each blow); the fight's memory, guard, dodge, counter and knock-out lengths, the witnesses' reach and the profiles' shares; the drag's tether, gap, speed and gain (`DRAG_TETHER`, `DRAG_GAP`, `DRAG_SPEED`, `DRAG_GAIN`); the insult's reaction time (see [Strikes and fighters](player.md#strikes-and-fighters)) |
| `src/sim/npc-dialogue.ts` | the insult and reply banks and `personalityOf`'s shares by age |
| `src/sim/view.ts` | `screenAxes` (screen axes of the home view), `LOOK_AHEAD`, `VIEW_REACH`, `AIM_INSET` (how far inside the picture aiming keeps the crosshair) |
| `src/sim/health.ts`, `src/sim/systems/wounds.ts` | how the player's health climbs back (`HEALS`) and how long a struck or shot animal runs (`BOLTS`); a bullet's push and stagger (`IMPACT`) (see [Wounds and health](guns.md#wounds-and-health)) |
| `src/render/bloodshed.ts` | the blood a bullet draws: how far it is thrown (`BEHIND`, `THROWN`, `SPRAY`), the sizes of its marks (`SPLAT`, `DROP`), how long someone drips (`BLEEDS`) and how fast the rain washes it out (`WASH`) |
| `src/sim/guns.ts`, `src/sim/spread.ts`, `src/sim/shots.ts`, `src/sim/crosshair.ts`, `src/sim/systems/guns.ts` | each gun's row (`GUNS`), its class's (`GUN_CLASSES`), the start's (`FIRST_GUNS`, `src/sim/carried.ts`); the pad's tap (`TAP`, `src/sim/systems/handle-guns.ts`) and how far its stick leans to pick (`LEANS`, `carried.ts`); what opens the spread (`HIT`, `SWING`, `SHAKY`) and when it closes (`CLOSES_AFTER`), `SWINGS_OVER`, `FACES_SHOT`; the muzzle's height (`MUZZLE`) and `COVER`; the stick's `HELP`; an early press (`EARLY`) and the touch stick's pace (`HELD_RATE`) |
| `src/sim/lanes.ts` | lane offsets (the nominal one: `laneOffset` in `src/sim/map/kinds.ts`), passing room (`PASS_MARGIN`), the roads a truck keeps to (`WIDE_ROADS`; each lane class's road policy is in `LANE_CLASS_SPECS`, `src/sim/vehicles.ts`); baked into the map, so run `pnpm map` after a change (`bake.map-test.ts`, in `pnpm test:map`, fails until then) |
| `src/sim/systems/aim.ts` | how near a driver aims at least (`NEAREST`), the room it leaves to a wall (`ROOM`), where its lane's own room is enough (`BOW`, `SWAY`), the step between its two sides it aims short of (`DROP`); the slowest it goes short of a drop (`DROP_MIN`) is in `src/sim/systems/traffic.ts` |
| `src/sim/drive-line.ts` | how far by a bridge's end a driver keeps to the bridge's line (`KEEP`) and how gently it then moves over (`EASE`) |
| `src/sim/systems/giving-room.ts` | how a driver goes round people on a bridge: the gaps it leaves (`ROOMY`, `TIGHT`), its pace where they are tight (`CREEP`, `SLOWING`), how far it looks for them and for oncoming traffic (`LOOK`) |
| `src/sim/systems/turning.ts` | turning round in moves: the room kept to the road's edge (`KEEP`), to walls and bodies (`ROOM`) and to a step in the ground (`STEP`), the width past its wheelbase a vehicle needs (`NEEDS`), the most moves (`MOVES`), their speed, braking and pedal (`TURN_SPEED`, `BRAKE`, `CRAWL`, `PEDAL`), how far a driver looks along its move and backing up (`LOOK`, `BEHIND`), how far it keeps from a drop backing up (`BRINK`); how near a queue behind keeps a driver from turning (`TAIL_REACH`) is in `src/sim/systems/traffic.ts` |
| `src/sim/way-ahead.ts` | how far ahead a walker looks (`LOOK`), how much of its verge it keeps round a wall (`VERGE_SHARES`), how near a bridge's railing it goes (`RAIL_GAP`) and how far back round its end (`ROUND`), the drop it keeps off by a bridge (`DROP`) |
| `src/sim/walk-line.ts` | where people walk off a road's middle, and on a bridge: how far inside its edge (`RAILING`), how gently the line draws in before it (`EASE`) and how soon (`EVEN`), how far from a bridge people mind the drop beside the road (`APPROACH`) |
| `src/sim/route.ts` | cruising speeds (`CRUISE`, a model's cap in `cruiseFor`), hairpin limit, the walk choice (`WALK_AHEAD`, `WALK_FLOOR`) |
| `src/sim/systems/populate.ts` | `TRAFFIC` and `PEDESTRIANS` population limits and bands, `RESIDENTS_OUT` (the residents out at the busiest hour), `FILL_NEAR` (the first fill), spawn model mix |
| `src/sim/population/traffic-demand.ts` | the mix (`MIX`) and its hours (`KEEP`), `CAR_SHARES` (the car each car draws, parked ones included, and a van or truck whose own model has no room) |
| `src/sim/population/outings.ts` | `OUT_BY_HOUR` (the share of the most people out, by the hour and the kind of day), `RAIN` and `STORM_IN` (those the weather keeps in), `FARM_HOURS` (cows and pigs out) |
| `src/sim/population/density.ts` | residents per home (`HOMES`, `STOREY`, `GROSS_PER_RESIDENT`, `LIVED_IN`), the streets people come out on and walk (`EDGE_REACH`, `PEOPLED`) |
| `src/sim/population/looks.ts` | `FEMALE`, `ELDERS`, `DARKER`, skins, hair and `FAIRER`, hairdos, outfits, clothes, `HEIGHT` |
| `src/sim/population/parties.ts` | `PARTY_WEIGHTS`, `GRANDPARENT`, `SAME_ORIGIN`, `TWO_KIDS`, `DOORSTEP`, the followers' `PLACES`, `LATE_PARTIES` (who is out late at night), an evening's friends (`GROUP_SIZES`, `EVENING_TALK`) |
| `src/sim/population/activities.ts` | what a party is out for by the hour: `SHOP_HOURS`, `ERRAND`, `ERRAND_WAIT`, `EVENING_HOURS`, `EVENING`, `LATE` |
| `src/sim/population/venues.ts` | where an errand-goer and an evening's group stand by a door (`STAND_OFF`, `WALK_REACH`), the roads named as squares (`SQUARE`) |
| `src/sim/population/placing.ts` | `TRIES` (spots a party), `SAME_LEVEL` (a follower's footing), `VENUE_CLEAR` (a venue or a passenger's spot taken) |
| `src/sim/population/rings.ts` | `FACE_TO_FACE` (neighbours and an evening's ring) |
| `src/sim/population/farms.ts` | what a farm and a pen are, `RURAL`, `RURAL_REACH` (all baked into the map: run `pnpm map` after a change), `PASTURE_ROOM`, `STEEPEST` |
| `src/sim/fauna.ts` | `FAUNA` (each species' body, gait, home range and lethal speed), coats, `SIZE` |
| `src/sim/systems/perceive.ts`, `src/sim/systems/senses.ts` | each reaction's trigger, length and cry chance (`WHISTLE_LOOK`, `HOLD_LOOK`, `TRAIN_SENSED` for the trains), `COOLDOWN`, `CHAT_COOLDOWN`, `SHAKEN`, `VIGIL`; `DANGER`, `USUAL`, `HORN_AIM`; standing while a car passes at a bridge (`LET_PASS`, `STAND_CLEAR`) |
| `src/sim/systems/pedestrians.ts` | `WALK_PACE`, `RUN_PACE`, `HEIGHT_SPREAD`, `ACCEL`, `STOP`, `TURN`, the gatherers' distances, `FOLLOW_GAIN`, `CATCH_UP` |
| `src/sim/systems/contacts.ts` | `DOWN_TIME`, the death curve (`DEATH_HALF`, `DEATH_SPREAD`, `ELDER_FRAILTY`, `NO_DEATH`), `HEAVY`, `PERSON_MASS` |
| `src/sim/systems/animals.ts` | `IDLE`, `BARK`, `MOURN` |
| `src/sim/systems/fright.ts` | `FLEE`, `FEARS` (a train's whistle's reach included), `CRIES`, `CRASH_SPEED` (Startle) |
| `src/sim/systems/populate-animals.ts` | `ANIMALS` (each kind's share, reach, cap and despawn), the spawn bands and spots |
| `src/sim/population/parked.ts` | the most vehicles that are not traffic (`PARKED`), the parked cars' bands (`PARKING`: fill 90–300 m, gone beyond 400 m), each map's share of spots with a car (`SHARE`), the truck and Ape rolls (`TRUCK`, `APE`), how far a car may stand off its spot and still be as parked (`ON_SPOT`) |
| `src/sim/systems/populate-parked.ts` | `ROOM`, how near a person or an animal a car is not brought out |
| `src/sim/parking.ts` | `TILT_LIMIT`, the steepest tilt a parked car stands at; baked into the map for the level bits and the Carabinieri's rests, so run `pnpm map` after a change |
| `src/sim/systems/reach.ts` | `PEOPLE_BEYOND` (how far from the player a jump leaves people: 250 m) |
| `src/sim/map/tiles.ts` | `FROZEN_BEYOND` (how far from the player a vehicle still steps), `STEP_REACH` (the square of tiles the host keeps for a step) |
| `src/sim/rail/models.ts` | `TRAINS`: the ATR 220's cars, bogies, mass, power, resistance, brakes and engines, and its passenger doors (`passengerDoor`); `MOVING`, the speed over which a train counts as moving |
| `src/sim/rail/lines.ts` | `DRAWN_RUN`, `runOut`, `CHORD`, `STOP_REACH` |
| `src/sim/rail/speeds.ts` | `DEFAULT_SPEED`, the line speed on a stretch OSM gives no limit |
| `src/sim/rail/service.ts` | `DWELL`, `KEEP_BEHIND`, `FALL_BACK` (dropping back to it), `LONG_TUNNEL`, `WHISTLE_LEAD`, `AGAINST` (another train against an AI train) |
| `src/sim/rail/dispatch.ts` | `LAYOVER`, `entryClear`; a stolen train left goes beyond `VIEW_REACH` (`src/sim/view.ts`) |
| `src/sim/rail/boarding.ts` | `BOARD_SPEED`; the crew doors are `TRAINS`' `door` |
| `src/sim/rail/platforms.ts` | where passengers wait (`WAIT_OFF`, `WAIT_SPREAD`), how many (`WAIT_SPACING`, `WAIT_MOST`), what stops a walk there (`CLIMB`, `TRACK_CLEAR`), the way off's search (`EXIT_STEP`, `EXIT_TRIES`, `EXIT_REACH`, `EXIT_OFF`), the way down the stairs (`DOWN`) |
| `src/sim/rail/stairheads.ts` | a stairhead's size (`STAIRHEAD`), and where two stand between the tracks (`APART`) |
| `src/sim/rail/passengers.ts` | the most passengers round the player (`MOST`), how fast they come out (`PER_TICK`), when the doors close (`CLOSING`), `ARRIVED`, the queue at a door (`QUEUE`) |
| `src/sim/rail/collisions.ts` | SCMT's `OVER`, `TOUCH_SPEED` (trains and buffers only touched), the buffers at `DRAWN_RUN` |
| `src/sim/rail/driver.ts` | the plan's deceleration (`PLAN_DECEL`, and `brakingDistance` from it), its share of the adhesion, `GAIN`, `SLACK` |
| `src/sim/rail/dynamics.ts` | `POWER_EASE`, `BRAKE_EASE`, `HOLD_SPEED`, `REVERSE_MAX`, the brakes' share of the adhesion |
| `src/sim/rail/barriers.ts` | `WARNING`, `LOWERING`, `RAISING`, `RELEASE`, `MARGIN`, `CROSSING_HOLD`, `DEPARTURE`, `SPARE` (in `strikeIn`) |
| `src/sim/rail/crossings.ts` | the stop line's clearance, the arms, how near a line passes a box's node (`NODE_REACH`), how far back the approaches go |
| `src/sim/rail/bodies.ts` | `CLEARANCE` (the envelope past a train's body), how far a picked place keeps off the track (`KEEP_OFF`) |
| `src/sim/rail/lookout.ts` | the look-out's planned brake and margin (`lookoutReach`), `HELD_SIGHT`, `HORN`, `CREEP`, how often the alarm sounds, `SCRAPE` (a vehicle touching a train's side) |
| `src/sim/rail/roads.ts` | `STOP_DECEL`, `HARD_DECEL`, `LINE_SLACK`, `ENVELOPE_SLACK` (how far outside the trains' envelope a car holds), the room past a box (`ROOM`, `KEEP_REACH`, `SLOW`, `LANE_CLEAR`, `PATH_SLACK`), `JUNCTION_CLEAR`, `PATIENT_FOR` (drivers' and walkers'), the queue's reach and heading, `SPAWN_CLEAR`, `TURN_SWEEP` (no turning round nearer a line's track) |
| `src/sim/rail/senses.ts` | `WHISTLE_RANGE`, the alarm's path (`PATH_WIDE`, `PATH_REACH`), the hold at a crossing (`HOLD_LOOK`, `HOLD_CLEAR`, `HOLD_NEAR`, `HOLD_SPAN`) |
| `src/sim/rail/strikes.ts` | `WRECK_SPEED`, the train's death curve (`TRAIN_HALF`, `TRAIN_SPREAD`), the throw (`CARRY`, `THROW`), the train hit's and a crushing drag's least speed (`IMPACT_SPEED`) |
| `src/sim/systems/*.ts` | each system's own constants at the top of its file (physics: steering rates and the speed-sensitive lock; traffic: comfort and leaning (in `comfort.ts`), turning room, the cone's `CONE_CLEARANCE`, backing's `BACK_GAP` and `ALONGSIDE`; foot, enter/exit) |
| `src/sim/sky/` | the clock, the map's place, the climate, the odds, the day plan, the regimes and the ground's weather (see [weather.md](../weather/tuning-tests-limits.md#tuning)) |
| `src/sim/map/kinds.ts` | road widths and which classes carry traffic, the player's car, or only people; `ONE_LEVEL` (the level every rule between two bodies keeps to: getting in, what traffic brakes for, what touches, what people and animals run from, the trains' rules, the walls a body meets; baked into the parapets and the walls under the decks, so run `pnpm maps` after a change) |
| `src/render/pipeline.ts` | the view's heights on foot, in a car and at speed (`viewHeightFor`), and the picture's height (`TARGET_HEIGHT`, `LEAST_SCALE`) |
| `src/render/shadow-box.ts` | the shadow box's steps (`STEP`), the least last step below its widest size (`LEAST`), its spare when it grows (`SPARE`), how long it waits to shrink (`HOLD`) and its widest size (`SHADOW_CAP`) |
| `src/render/swing.ts` | `turnToward` view turn speed; the follow spring's `FOLLOW`, `HOLD`, `SETTLE` and `LAND` |
| `src/render/people.ts`, `src/render/person-figure.ts`, `src/render/animals.ts`, `src/render/blood.ts` | the figures' proportions and `STOOP`, the frame choice (`STILL_SPEED`, `RUN_GAIT`, `WALK_STEP`, `RUN_STEP`, `TALK_BEAT`), the animals' builds, the blood pools' sizes and `SPREAD` |
| `src/audio/director/levels.ts` | how loud each sound is and how far it carries (see [audio.md](../audio/limits.md)) |

## Tests

Gameplay changes need a test: the scenario tests in `src/sim/__tests__/index.test.ts`,
`src/sim/__tests__/walls.test.ts`, `src/sim/__tests__/people.test.ts`,
`src/sim/__tests__/damage.test.ts`, `src/sim/__tests__/explosions.test.ts` and
`src/sim/__tests__/levels.test.ts`, `levels-contacts.test.ts` and `levels-senses.test.ts` (on and
under the SR445's viaduct west of Gragnola, found by its OSM way in `viaduct.ts`, down the sags
onto its deck and onto OSM way 237828927's, through the SR445's dip and over its deck over the
railway east of it, and on a 30% lane) stage exact situations with `src/sim/testing.ts`;
`src/sim/__tests__/reactions.test.ts` and `src/sim/__tests__/aftermath.test.ts` stage reactions on Via Cesare Battisti with
`src/sim/scene.ts`, over several seeds where a rule rolls dice;
`src/sim/__tests__/population.test.ts` checks the looks, parties, density, walk choice, first
fill and the parties sent home as the hour's count falls or a thunderstorm comes,
`population.long-test.ts` the centres filling, the empty rural road and the chats,
`src/sim/population/__tests__/activities.test.ts` the activities' hours and who is out late, and
`activities.long-test.ts` Gragnola's errands at noon, evenings out at 22:00 and who goes home in a
thunderstorm, and
`src/sim/__tests__/animals.long-test.ts` the animals in a village, at a farm and on a rural road; `src/sim/population/__tests__/density.test.ts` and `farms.test.ts` read the buildings round
Monzone station (625 points every 50 m and 2,401 every 25 m, out to 600 m and over the x = 0 and
y = 0 seams) with every tile dropped and then with only the tiles that run read handed back, in
key order and reversed: the residents round a point, the ground checks, the buildings near a point,
the farms' buildings and the spots off their walls come out the same, and their `*.map-test.ts`
(6,000 and 20,000 points all over the map, half within 40 m of a seam, and every farm) match one
64 m grid over the whole map's buildings; `src/sim/__tests__/parked.long-test.ts` drives across
the map into ten villages for their parked cars and traffic, frees a stolen car's spot, leaves touched
cars and the Carabinieri behind, holds the caps, brings the same cars back on one seed and parks
the start's the step the player jumps back there;
`src/sim/__tests__/trains.test.ts` runs the train service with `src/sim/rail/testing.ts` (the
railway stepped alone), `trains-traffic.test.ts`, `trains-strikes.test.ts` and
`trains-world.test.ts` beside it stage the world around the trains (queues and walkers at Via
Riolo, strikes and the look-out, the level under the bridges, in the river under one, over the
tunnel and down a road onto a crossing, the animals brought out off the track within 1.5 km of
Monzone station, along the whole line in `trains-world.map-test.ts`, which `pnpm test:map` runs,
and kept to their side, the draws), `trains-driving.test.ts` the player's train (driven with
`liveKeys`, keys a test plays as it goes), and `src/sim/rail/__tests__/` checks the lines, the cars,
the crossings, the dynamics, the AI driver, the bodies, the look-out, the crossing rules for
traffic, the senses, boarding and the collisions; `src/sim/__tests__/physics.test.ts` drives each
model on flat, sloping and ramped test ground with `advance` (no walls), `tyres.test.ts` checks the
tyre's force and sand's grip and a Panda coasting into it and digging in, and
`src/sim/__tests__/handling.test.ts` proves each handling knob's effect the same way, the weather
grip loss's on wet and snowy ground included. Fixtures find map features by geometry, never by index
(`BATTISTI` is the Via Cesare Battisti traffic edge nearest (-412, 438), eastbound), so they survive
map rebuilds. A scenario that runs about 0.4 s or more alone (a minute's watch, a replay, a drive
across the map) goes in the module's `*.long-test.ts` instead, which `pnpm test:long` runs, so
`pnpm test` stays near 10 s ([architecture.md](../architecture/checks.md)). Re-run `pnpm check` after
any change.
