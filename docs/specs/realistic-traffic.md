# Realistic traffic

**Status:** built (issues #168–#175). The Problem describes the game before it; what the game does now
is in [Population: traffic and parked cars](../gameplay/population-traffic.md) and [Traffic
AI](../gameplay/traffic.md).

## Problem

The traffic is the same everywhere and at every hour. `Populate` (`src/sim/systems/populate.ts`)
keeps at most 10 cars round the player (`TRAFFIC.max`) and draws each one 75% Panda, 15% Ape and
10% marble truck (`pickModel`). The same 10 cars, in the same mix, drive the A15, Sarzana's
centre and the lanes of Vinca, at 03:00 as at 08:00, on a Sunday as on a Monday. The people
already follow where people live (`peopleOut` reads the residents round the player), so the
countryside's roads are empty of walkers but not of cars. The game clock knows the hour and the
weekday (`romeTime`, `weekday` in `src/sim/sky/calendar.ts`), and nothing in the traffic reads them.

## Outcome

Looking at the road, the player can tell where they are and what time it is: lorries and fast
cars on the motorway, small cars, vans and a bus in a town's centre at the rush hour, an Ape and a
tractor by a mountain village's fields, near-empty roads at night, no marble trucks on a Sunday
afternoon. We know it when the checks under Acceptance pass and a playtest at the spots below
shows the counts the tables give.

## Scope

In: how many traffic vehicles are round the player, which models, by the hour, the kind of day,
the road's class and the setting (town, village, countryside); seven new models with their
physics, look, damage and sound; the bus stopping at the real bus stops; the parked cars drawn
from the same variety.

Out: the AI's driving (lanes, overtaking, junction rules); people and animals by the hour (a
follow-up issue); motorbikes and scooters (two-wheel physics); bus lines and timetables; tractors
on tracks; the season (summer tourism on the coast, campers, weekend bikers on the passes).

## Behavior

Decisions (the user's, 2026-12-10):

1. **New models.** Four cars, a van, a town bus and a tractor join the Panda, the Ape and the
   marble truck in traffic. Reference vehicles, whose data sheets give the physics:

   | Model | Reference | Length × width (m) | Kind |
   |---|---|---|---|
   | `punto` | Fiat Grande Punto 1.2 (2005–2018) | 4.03 × 1.69 | car |
   | `cinquecento` | Fiat 500 1.2 (2007) | 3.55 × 1.63 | car |
   | `duster` | Dacia Duster 1.5 dCi (2018) | 4.34 × 1.80 | car |
   | `tipo` | Fiat Tipo SW 1.6 MultiJet (2016) | 4.57 × 1.79 | car |
   | `van` | Fiat Ducato L2H2 2.3 MultiJet | 5.41 × 2.05 | van |
   | `bus` | Iveco Crossway 10.8 m intercity | 10.8 × 2.55 | bus |
   | `tractor` | New Holland T4.75 (2WD-class, cab) | 3.9 × 1.95 | tractor |

2. **Night.** The count follows a real day's profile: in the small hours a few percent of the
   peak, so 0–2 vehicles round the player, often none.
3. **Rush hour in towns.** More traffic than today in the centres: up to 20 vehicles round the
   player, if the frame time holds (check 3; the cap drops until it does).
4. **The bus** drives the main roads and stops 15–20 s at the real bus stops, from OSM.
5. **Tractors** drive by day, on working days and Saturdays, on paved roads near fields, olive
   groves and vineyards, at 25–30 km/h, and the cars queue behind them.
6. **Parked cars** show the new cars and some vans too.

How many and which, the rules the tables below hold:

- **The setting round the player** is the residents within 140 m (`residentsNear`, as `peopleOut`
  reads them). The town's peak count reads them smoothly: 6 at 0 residents, 10 at 30, 20 at 250
  and over, linear between, so walking out of a centre lowers the target step by step, not from
  20 to 10 at once. "Town" (250 and over), "village" (30–249) and "countryside" (under 30) name the
  ranges. Fivizzano's centre (406) is a town; Gragnola (195), Monzone (97) and Equi Terme (97) are
  villages; the SR445 at (−279, 3736) (0) is countryside. Sarzana's centre is expected a town; slice
  1 measures it.
- **The road round the player** adds a second target, since the residents miss the roads that
  carry the through traffic (the motorway's edges have no residents: `residentsAlong` covers walk
  edges only): its floor is 14 within 150 m of a motorway or trunk edge and 10 within 150 m of a
  primary edge, fading linearly to 0 at 300 m, times the kind of day's own row (through traffic
  keeps the commute's peaks). The count is the larger of the two targets.
- **The setting of a road** for the mix is its traffic edge's residents within 60 m
  (`residentsAlong`; for an edge with none, 0): a town edge from 45, a village edge from 6 (the
  `PEOPLED` threshold), else countryside. A motorway or trunk edge reads its own column, whatever
  its residents.
- **The kind of day**: working day (Monday–Friday), Saturday, or holiday (Sunday and Italy's
  national holidays: 1 and 6 January, Easter Monday, 25 April, 1 May, 2 June, 15 August,
  4 October (San Francesco, a national holiday again from 2026 by law 151 of 8 October 2025),
  1 November, 8, 25 and 26 December).
- **The count** is the larger of the setting's target and the road's, rounded. The setting's
  target is the peak × the hour's share, read linearly between whole hours (the share at hh:00
  below). The share blends the rural row (one daytime hump, no peaks) into the kind of day's row
  as the residents go from 0 to 30: share = rural × (1 − t) + day × t, t = residents / 30 capped at
  1, so no residents' threshold steps the count. The rural row is scaled by the kind of day's
  weight (working day 1, Saturday 0.8, holiday 0.6), so a holiday's countryside is no busier than
  its villages.

  | Hour | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 |
  |---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
  | Working day | .15 | .08 | .05 | .05 | .07 | .15 | .40 | .85 | 1 | .80 | .70 | .70 | .75 | .70 | .70 | .75 | .85 | 1 | .95 | .70 | .45 | .35 | .25 | .20 |
  | Saturday | .20 | .12 | .08 | .05 | .05 | .08 | .20 | .40 | .60 | .75 | .80 | .80 | .75 | .65 | .60 | .65 | .70 | .75 | .70 | .60 | .45 | .40 | .35 | .25 |
  | Holiday | .25 | .15 | .10 | .07 | .05 | .05 | .10 | .20 | .30 | .40 | .50 | .55 | .55 | .45 | .45 | .55 | .60 | .60 | .55 | .45 | .35 | .30 | .25 | .20 |
  | Rural (× the day's weight) | .05 | .05 | .05 | .05 | .05 | .10 | .25 | .50 | .70 | .80 | .85 | .90 | .90 | .85 | .85 | .90 | 1 | .95 | .80 | .55 | .35 | .25 | .15 | .10 |

  The shapes are estimates (no Italian hourly table was found): the urban two-peak and rural
  one-hump shapes from FHWA's *Traffic Monitoring Guide* (2022, appendix J), the morning peak's
  hours (07:00–09:30) from Telepass's notes. Worked targets:

  | Spot | Working day 08:00 | Working day 03:00 | Holiday 12:00 |
  |---|---|---|---|
  | Fivizzano's centre (406 residents) | 20 × 1 = 20 | 20 × .05 = 1 | 20 × .55 = 11 |
  | The SR445 at (−279, 3736) (0 residents, on a primary road) | road: 10 × 1 = 10 | road: 10 × .05 = 1 (0.5 rounds up) | road: 10 × .55 = 6 (5.5 rounds up) |
  | The A15 (0 residents, on a motorway) | road: 14 × 1 = 14 | road: 14 × .05 = 1 | road: 14 × .55 = 8 |
  | A countryside road over 300 m from any main road (0 residents) | 6 × .70 = 4 | 6 × .05 = 0 | 6 × .90 × .6 = 3 |
- **Too many**: when the count falls (evening, leaving a town), no car is removed in view; while
  the count is over the target, a traffic car beyond 90 m (out of view) goes, the farthest first.
- **The mix** is drawn per spawn on the edge picked, as kind then model:

  | Kind | Town edge | Village edge | Countryside edge | Motorway, trunk edge | When |
  |---|---|---|---|---|---|
  | car | 78% | 72% | 70% | 75% | always |
  | van | 15% | 10% | 6% | 8% | 07–19 on working days and Saturdays, a third of that otherwise |
  | ape | 2% | 10% | 10% | 0 (barred) | 06–21 |
  | truck (marble) | 2% | 3% | 6% | 17% | not on holidays 09–22 (07–22 on June–September Sundays) |
  | bus | 3% | 3% | 2% | 0 | 06–21, half on Saturdays, a quarter on holidays |
  | tractor | 0 | 2% | 6% | 0 (barred) | 07–19 on working days and Saturdays, only on a farm edge |

  A kind out of its hours or off its edges, or with no model yet (before its slice), gives its
  share to cars. A car is a Panda 35%, a Punto 20%, a 500 15%, a Duster 15% or a Tipo SW 15% (an
  estimate weighting ACI's 2025 sales by the older fleet on the road: the Panda is first in both);
  before slice 3 every car is a Panda. A model that does not fit the edge falls back to a smaller
  one that does, as today: the Giulia-class cars fall back to a Panda-class one in lanes too narrow
  for them.
- **The truck ban** mirrors the ministry's yearly decree for goods vehicles over 7.5 t outside
  towns, simplified to holidays 09:00–22:00 and June–September Sundays 07:00–22:00, on every road
  (the map has no town boundary, and a marble truck in a centre on a Sunday is as unlikely). The
  van, the bus and the tractor are not banned.
- **The bus** stops at each bus stop on its lane: it brakes to stand with its middle door at the
  stop, waits 15–20 s (the dice), then pulls away. A bus stop is OSM's `highway=bus_stop`, or a
  `public_transport=platform` with `bus=yes`, snapped to the nearest traffic edge within 25 m on its
  side of the road where the bus's class has a lane. Other traffic queues behind a standing bus as
  behind any car.
  Amended in slice 6 (2026-12-15): a stop within 1 m of the centreline (OSM draws many on the road's
  own way) serves both ways, one by a oneway road its one way, and two within 12 m of each other
  on one lane, or on two a bus drives one after the other (a stop drawn as a node and again as its
  platform), are one. A car queued behind a
  standing bus (within 60 m, heading its way) waits patiently, its stuck count frozen as at a
  closed level crossing: behind any car it would honk after 1.5 s and back away after 3.
- **The tractor** cruises at 8 m/s at most (29 km/h), the lower of that and its road's cruising
  speed, and spawns only on a farm edge: a paved traffic edge (asphalt by OSM's surface or its
  class's default) within 100 m of farmland, an orchard, a vineyard or an olive grove.
  Amended in slice 5 (2026-12-14): the map's land cover has no orchard (the build draws an orchard
  as an olive grove or leaves it out), so the olive groves stand for the orchards; "within 100 m"
  is some 4 m cell of that cover with its centre within 100 m of the edge's centreline.
- **Parked cars**: a spot holds a car with today's odds (`PARKING`); its kind is a car 70%, an Ape
  20% where it stands level (as today), a van 10% on town and village edges where it fits (else a
  car), and a marble truck as today (a roll under 10% on a primary, secondary or tertiary spot
  where it fits). A car is drawn in the car shares above. The bus and the tractor are never
  parked.
- **The player** can steal, carjack and drive every new model, the bus and the tractor included.

## Design

See [ADR 0007](../adr/0007-lanes-per-lane-class.md) and [ADR 0008](../adr/0008-traffic-demand.md).
[ADR 0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md) replaces the parked rests
below: since format version 8 the map stores none, a parked model stands on its own `settle`, and
the build keeps per parkable class only whether it stands level on a spot (the spots' `level`
bits), so no class rest and no map test of it is needed.

- **Lane classes.** A model's lanes come from its **lane class**: a footprint and the road policy
  that goes with it (which road classes it may use, whether it keeps to loops because it never
  turns round), not from the model itself. Today's four models are four classes (`panda`, `ape`,
  `truck`, and `giulia`, the Carabinieri's); a new car joins the smallest class whose footprint
  holds its own and whose policy it shares: the 500 the Panda's; the Punto, the Duster and the Tipo
  SW the Giulia's, so they need no rebake. The van, the bus (never turns round, loops only, like
  the truck) and the tractor (barred from motor roads, like the Ape) are new classes, one rebake
  each. A test checks each model's length and width against its class's.
- **Parked level bits per parkable class.** The build bakes a `level` bit only for the classes that
  park (`panda`, `ape`, `giulia`, `truck`, `van`: five, under `TRUCK`'s bit), not the bus or the
  tractor: whether the class stands within 15° of level on a spot. A model's rest is worked out
  where it is parked, on its own `settle` (`restOn` in `src/sim/parking.ts`), so a model of a
  class stands on its own wheels and ride height, and a new model needs no rest and no test of
  one; it takes its class's bit. Where its own wheels still tilt it past the limit on a spot its
  class's model stands level on (a bank's edge: under one spot in a hundred over Lunigiana's), a
  Panda parks in its place (`standing` in `src/sim/population/parked.ts`, from slice 3).
- **One record per model.** `VEHICLES` (`src/sim/vehicles.ts`) gains each model's `laneClass` and
  its `kind` (car, van, ape, truck, bus, tractor). Adding a model fails to compile until it has its
  data, its durability, its mesh and fire anchor (`src/render/actors.ts`) and its trim in the
  audio, as today.
- **Traffic demand** is one pure module, `src/sim/population/traffic-demand.ts`: the kind of day
  from the date (the holidays and the Easter computus in `src/sim/sky/holidays.ts`, beside the
  calendar and apart from it, since the map build reads the calendar), the target count from the
  residents round the player, the road floor and the Rome hour, and the kind weights from the edge's
  setting, road class, hour and day. It exposes the draw (`drawKind`) so its shares are tested on
  draws. `Populate` asks it each run instead of reading `TRAFFIC.max` and `pickModel`. Its tables
  are the ones above, in one place.
- **Map format.** Each slice that changes a file adds a format version and its upgrader one
  version back (`docs/standards/map.md`), so `pnpm map-diff` compares across it: slice 2 (lanes
  and the level bits keyed by class), slice 4 (the van's class), slice 5 (the tractor's class), slice 6 (the bus's class and the bus stops).
- **Bus stops** are a new list in the global file: the build extracts them from OSM and snaps each
  to a traffic edge, a direction and an offset along it. `TrafficAI` gives a bus a stop target on
  its lane, as it gives a car a level crossing to stop at.
  Amended in slice 6 (2026-12-15): the global file holds OSM's points alone, and the game snaps
  them where it reads them (`src/sim/bus-stops.ts`, on the first bus's step), following ADR 0009:
  the snap reads only the lanes the global file holds. A bus looks for its next stop on its lane,
  the next one and on from there while the way on is the only one, as far as its braking cone
  reaches.
- **Farm edges** are a per-traffic-edge bit the build bakes beside the lanes, from the area kinds.
  Amended in slice 5 (2026-12-14): from the tiles' 4 m land cover, which holds farmland, vineyards
  and olive groves (the areas are vectors, cut into the tiles). Amended again in review
  (2026-12-15): worked out where read and stored nowhere, following
  [ADR 0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md) over the bake: the
  answer reads only the cover within 100 m of the edge, inside the step reach, and the game keeps
  it per traffic edge on first use (`isFarmEdge`), as it does a walk edge's residents.
- **The cap**: `TRAFFIC.max` becomes the hard cap (20), and the vehicles' ceiling
  `PARKED + TRAFFIC.max` rises with it.
- **Sound**: each new model gets an engine and horn trim that sounds its own: the 500 and the Punto
  small petrol fours, the Duster, the Tipo SW and the Ducato diesels, the bus a big diesel with an
  air-brake sigh at each stop, the tractor a slow diesel clatter. Their crash bodies follow their
  mass and shell.
- **Look**: box meshes like today's, each model's proportions; paints from a palette weighted to
  the road (grey, white, black and silver most); the bus in a plain livery of no real operator.

## Assumptions

- The 500 stands for the "500 / Ypsilon" option: one city car, the 2007 500 (1.63 m wide, inside
  the Panda's 1.65), not the 2020 electric one (1.68 m).
- The van is a Fiat Ducato; a smaller van (Doblò) would reach more village lanes.
- The bus is a 10.8 m intercity bus, the size Lunigiana's rural lines run; a 12 m one would reach
  fewer roads. It never turns round, like the truck.
- Motorway and trunk roads get a floor of 14 vehicles, primary roads 10 (the reviewer's question;
  the residents alone gave the A15 at most 6, fewer than today's 10).
- No car gets its own lane table (ADR 0007): the user's first pick was "one table per model", then
  said they had not understood the question; it is a technical choice, and its one visible effect
  is the Giulia-class cars falling back to Panda-class ones in the narrowest lanes.
- Too many cars leave only out of view, never in sight.
- The truck ban leaves out the summer Fridays and Saturdays and the yearly decree's exact dates.
- The thresholds, the hourly shares and every share in the tables are estimates, to be tuned in
  playtests.
- People and animals do not follow the hour yet: a follow-up issue.

## Acceptance

1. `traffic-demand.test.ts` (demand): every cell of the worked targets' table above, with the
   countryside spot the test names (a tertiary or unclassified road over 300 m from any motorway,
   trunk or primary edge); the setting's target changes by at most 1 per resident, and the target
   by at most 1 per 10 m walked away from the SR445 across its 150–300 m fade; 25 December, Easter
   Monday 2027 (29 March) and 4 October 2027 read as holidays, 24 December as a working day.
   Amended in slice 1 (2026-12-12): "at most 1 per 10 m walked out of Fivizzano's centre" does
   not hold on the built map, where a block of 29–46 residents leaves the 140 m circle in one 10 m
   step and below 30 residents the blend climbs 0.2 vehicles a resident (14 of 24 walks stepped by
   2–4); no player sees it, since the traffic over the target goes only out of view
   ([gameplay.md](../gameplay/population-traffic.md#traffic-by-the-place-and-the-hour)).
2. `traffic-demand.test.ts` (mix): over 10,000 draws per column, each kind's share is within 1
   point of the table; no truck is drawn on a holiday at 12:00; no tractor off a farm edge or at
   22:00; no ape and no tractor on a motor road; a kind with no model draws a car; the van keeps a
   third of its share off its hours and on holidays.
3. **Frame time.** With the clock held (`SetClock` rate 0) at 08:00 on a working day and the player
   standing at Fivizzano's centre until 20 traffic vehicles stand round them, `pnpm playtest`
   measures the slowest frame and its p99 as `docs/architecture.md`'s table does: both stay at
   16.8 ms (the display's frame), and the sim's mean step time is at most 1.5× its mean with 10.
   Above that, the cap drops until it holds. Amended in slice 1 (2026-12-12): on the desktop the
   frames held (60 fps, p99 and slowest 16.8 ms; on the phone profile p99 16.8 ms and slowest 50 ms,
   33 ms with 10) and the sim's mean step came to 1.73× (0.65–0.68 ms against 0.38 ms); the user
   kept 20, judging the cap by the desktop's frame time.
4. **Counts in play.** With the clock held, standing 3 real minutes at Fivizzano's centre, Monzone
   and the SR445, at 08:00 and 03:00 on a working day and at 12:00 on a Sunday, `pnpm playtest`
   counts the traffic round the player within ±2 of the target (the worked targets' table: on the
   SR445 10, 1 and 6), and no marble truck at 12:00 on the Sunday. Slice 1 counted it headless with
   the same sim (`node src/tools/sim-steps.ts`, 3 game minutes a spot): every count at its target.
   In the browser (`gta.traffic()` after a minute standing there, the clock held) Fivizzano's
   centre held 20 at 08:00 and 1 at 03:00, and Monzone 13 and 1.
5. **Too many.** A test runtime with 20 traffic cars round the player, its clock moved to 03:00,
   removes none within 90 m and leaves at most the target after the out-of-view ones go.
6. **Physics.** Every new model has its row in `physics.test.ts`: 0–100 km/h (or the bus's and
   tractor's 0–50), top speed and the stop from 100 km/h (from 40 for the tractor) within 10%
   of its reference's published figures; its cornering and tip-over within the bands the test
   keeps for its kind. The Ducato panel van has no published 0–50 and no measured stop (issue
   #172): its row holds Fiat's 0–100 km/h for the cab-chassis 30 (15.0 s) and, for the stop, the
   43.7 m given for the 160 MultiJet, an estimate; it keeps the cars' cornering bands.
   Amended in slice 5 (2026-12-14): the T4.75 tops out at 40 km/h, so it has no 0–50; its row
   holds 0–30 km/h in 3–8 s (no published figure: the OECD test (2/2 746) gives its pull, not its
   pace), its top speed against the 40 km/h of its top gear at rated revs, and the stop from
   40 km/h against the 12.3 m type approval allows a tractor's service brake (Reg. (EU) 2015/68,
   annex II 3.1.1.1), a ceiling rather than a measure. It keeps its own cornering band: upright on
   full lock to 8 m/s, over at 11.
   Amended in slice 6 (2026-12-15): no 0–50 km/h and no stop is measured for the Crossway, and no
   sheet gives its mass: its row holds 0–50 km/h in 6–10 s (7.4 measured; 235 kW on 11 t), its
   top speed within 1 km/h of the 100 km/h limiter EU law fits a bus, and the stop from 100 km/h
   within 10% of the 59.4 m its estimated 6.5 m/s² brakes give (61.9 measured). Its cornering band
   is its own, as the truck's: upright on full lock to 15 m/s, over from 16.
7. **Fit.** A test checks each model's length and width against its lane class's.
8. **Tractor.** A staged tractor on the SR445 cruises at most 8 m/s; a Panda staged 30 m behind it
   follows it at its speed and keeps the 2 m gap (`traffic.test.ts`). Amended in slice 5
   (2026-12-14): in `traffic.long-test.ts`, as 20 s of the whole sim is past the unit tier's budget.
9. **Bus.** A bus passing a bus stop on its lane stops within 2 m of it, waits 15–20 s and moves
   on; a car behind it queues (`traffic.test.ts`, staged). Amended in slice 6 (2026-12-15): in
   `traffic.long-test.ts`, as the tractor's check 8, the queued Panda neither honking nor backing
   away; `bus-stops.map-test.ts` checks the snap over the whole map, `bus-stops.test.ts` the same
   over the lanes round Fosdinovo and how a bus finds its next stop.
10. **Parked.** `parked.test.ts`: over Lunigiana's spots for seed 1, the new cars and the vans show
    within 3 points of the parked shares, no van on a countryside spot, no bus or tractor anywhere.
    Amended in slice 4 (2026-12-13): a van parks only on a town's or a village's spot where it
    fits, so its share is counted there: the vans are within 3 points of 10% of the cars on those
    spots (`parked.map-test.ts`, which reads every tile).
11. **Drivable.** A test enters, drives 50 m and leaves each new model (`EnterExit`), the bus
    included.
12. **Heap.** The heap after loading the whole map, measured as `docs/architecture.md`'s table
    does, stays under the 150 MB budget (issue #180; 245 MB before it) after each rebake (van, tractor,
    bus).
13. **Look.** The playtest's screenshots of a town at 08:00 show the new cars, vans and a bus, each
    model telling apart from the others.

## Slices

1. **Traffic by the hour and the place**, with today's models: the demand module, the kind of day
   and its holidays, the count by setting, road and hour, the kind mix (kinds with no model give
   their share to cars), the truck ban, the out-of-view cull, the cap at 20 after check 3.
   Checks 1, 2, 3, 4, 5. Depends on nothing.
2. **Lane classes**: lanes keyed by class, the level bits by parkable class; the four classes as
   today's four models; a format version and its upgrader; `pnpm map-diff` shows the maps identical
   but the keys. Checks: `pnpm test`, the map checks, map-diff, 7 (today's models). Depends on
   nothing; before 3.
3. **Four new cars** (Punto, 500, Duster, Tipo SW): data, durability, mesh, sound, paints; in
   traffic and parked. Checks 6, 7, 10 (cars), 11, 13 (cars). Depends on 1 and 2.
4. **The van** (Ducato): its lane class, a format version, the rebake, in traffic by its hours and
   parked. Checks 2 (van), 6, 7, 10, 11, 12, 13 (vans). Depends on 3.
5. **The tractor**: its lane class, the farm-edge bake, a format version, the rebake, its speed.
   Checks 2 (tractor), 6, 8, 11, 12. Depends on 4 (one rebake chain).
6. **The bus**: its lane class, the bus stops in the build, a format version, the stop behaviour,
   the rebake. Checks 6, 9, 11, 12, 13. Depends on 5.

## Open questions

None.
