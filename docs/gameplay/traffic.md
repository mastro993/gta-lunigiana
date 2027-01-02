# Traffic AI

`TrafficAI` (`systems/traffic.ts`) drives the cars tagged `Traffic` on `graph.trafficEdges`, using
the lane helpers in `src/sim/route.ts`.

## Keep right

On a two-way road the lane offset is w/4 + 0.2 m on roads at least 5 m wide, otherwise 0.5 m. On a
oneway road it is the middle of the rightmost lane, 3.5 m wide from the carriageway's right edge
(left of a motorway's 3 m hard shoulder, narrowed on a one-lane carriageway to what its lane leaves:
1.5 m of 6.5, the lane in the middle; `shoulderOf`), or the centreline where the road is narrower
than a lane (`laneOffset` in `src/sim/map/kinds.ts`): w/4 + 0.2 m put a car on an 11 m motorway's
hard shoulder. In the Lucido valley this moved the lanes of its 8 oneway roads: a 5 m one's from
1.45 to 0.75 m right of the centreline, a 3.5 m one's onto it. The offset shrinks in 0.25 m steps
where houses crowd the road, until the body clears the walls. Each lane class has its own lane
table, fitted to its class model (`LANE_CLASS_SPECS` in `src/sim/vehicles.ts`, [ADR
0007](../adr/0007-lanes-per-lane-class.md): `panda`, `ape`, `truck`, `giulia`, the Carabinieri's,
`van`, the Ducato's, `tractor`, the T4.75's, and `bus`, the Crossway's, each its own model's today),
and a model drives its class's (`VEHICLES[model].laneClass`). The tables are worked out at build
time (`bakeLanes` in `src/sim/lanes.ts`) and kept in the map file (`MAP.lanes`), since fitting them
reads every drive wall along every traffic edge: at each sample of the lane, the walls a body
standing there meets, at its road's level there (`roadLevel`, else the ground at grade) as
`carClear` reads them, its hull (the capsule its circles sweep along its axis) clearing them by its
radius (since issue #19; before, a bridge's parapet counted only where the edge passed nearest it,
on the road's surface there within 2 m of the wall's). Read at the road's point nearest the
parapet's middle instead, Cesena's primary road 23635384, which passes 5.7 m under a bridge and
climbs beside it, stood 1.5 m under one of its parapets there: its lane under the bridge shut one
way, and the truck's loop with it. A lane class only uses edges where its class model fits, and
where the drive walls across the road leave room for it and an oncoming Panda plus 0.3 m
(`PASS_MARGIN`): in single-file lanes between houses two cars met head-on with no room to back out
or turn round. It only uses the largest connected part of the edges it fits both ways, so villages
reached only by such lanes (Terma, Monte dei Bianchi, Vezzanello) get no AI traffic; the player can
still drive there. An edge it fits one way alone (its body clears the walls on the centreline headed
one way) joins nothing: counted as a link, it kept pieces that traffic could not reach, two lanes in
Turano for the Panda (each a tree of dead ends whose last edge was flagged one way) and 49 edges by
Vinca for the Carabinieri. Trucks and buses keep to the main roads (motorway to tertiary) and
unclassified roads and to the loops of that network, because they cannot turn round. Their outer
wheels run in the road's outer metre, which the map keeps clear of the terrain
([Terrain under the carriageways](../map/profiles-ground.md#terrain-under-the-carriageways),
issue #211), but where an at-grade road on a lower level overlaps it the two surfaces blend and the
edge dips toward the lower one. Apes keep off motor roads (`isMotorRoad`: motorways, trunk roads and
their slip roads), which the Codice della Strada (art. 175) closes to mopeds such as the Ape 50.

## Climbs

No lane class drives an edge that climbs, either way, past what it starts on from rest (`climb` in
`LANE_CLASS_SPECS`, issue #270), read over its class model's wheelbase along the road's centre line,
as a short ramp stalls a truck too (`steepestClimb` in `src/sim/lanes.ts`). The limits are 15.5% for
the truck, 16.5% for the tractor, 20% for the Ape, 36% for the bus, 37.5% for the Giulia's class,
38% for the Panda's and 50.5% for the van. Each is the steepest grade every model of the class, as
new, climbs from rest on dry asphalt and keeps climbing under the default handling, less half a
point (`climb.long-test.ts`). Before, a truck that stopped on Via Montata di Sarzanello and an Ape
on Strada Comunale di Baccana stalled there. An edge is left out both ways, so none leads down to
roads its class could not climb back from, and what that cuts off from the class's largest part goes
with it, which thins the trucks' and the tractors' networks in the hills most. Under the Simulation
handling the Ape climbs 17.5%, so there it can still stall on a steeper lane. So can one that stops
where two roads' surfaces blend at a junction in a steeper step than either road climbs, which the
bake does not read: such a step on a main road would cut whole valleys off a class's network.

## Banks

Ground can stand over the edge of a level road, as under the bridge at (−1251, 1992) by Monzone, and
a truck stopped with a front wheel on it does not move off again. A truck's or a bus's lane, as they
cannot turn round, moves nearer the middle until neither of its sides climbs past its class's limit
nor stands one wheel of an axle more than 0.35 m over the other (`bankOn` and `TILT` in
`src/sim/lanes.ts`), or to where it is best, as far as the widest vehicle coming the other way still
passes it; where a bank stands over both edges, each lane moves half as far. A bank closes no road:
tried that way, it took the trucks off the A15 and out of Monzone. Where one reaches farther in, as
at that bridge, one stopped on it can still stall, and an Ape's or a tractor's lane is not moved.

## Steering

The car aims at a point 6 m + 0.6 s × speed ahead along this edge and the next, or nearer, down to 3
m (`NEAREST`), where its body going straight there would come within 0.3 m (`ROOM`) of a wall it
meets on its level (`aimAlong` in `src/sim/systems/aim.ts`). Where its lane keeps within 0.2 m of
that straight way (`BOW`) and its body fits on it, the room the lane itself leaves is enough, less
0.1 m (`SWAY`): held to 0.3 m, a car crawled at 3 m/s on straight roads whose lane passes close by a
wall's end, one place in every 1.5 km. Aiming past a bend, it cut the corner: the lanes clear every
wall, but a car left its own for the point beyond, 0.5–1.2 m toward the bend's inside, and hit the
house corner or the bridge's parapet there, at up to 11.5 m/s. Where it aims short it also slows, to
(how far it aims − 3 m) ÷ 0.6 s but no less than 3 m/s (`CORNER_MIN`), as a car at speed slides wide
of its aim: an Ape at 9 m/s could not move over in time for the house at (−10666, 17067) in Bagnone,
which takes the lane in from 2.3 to 0.3 m off the centre line. It sees no farther than the edge
after its own, so a sidestep past a short edge can still take it by surprise: by (−1734, 3438) near
Gragnola an Ape meets the wall at 5–7 m/s and a truck at 9.5–10. `aim.test.ts` drives that corner
and three of Monzone's, two such straight roads, and a van past a sidestep at (−19601, 22597): it
needs the 0.3 m until it is back on its lane, or it meets the house there, as a Panda and an Ape
still do at 6 m/s (8 and 14 before).

It aims short the same way of a drop or a bank: where its lane leaves the straight way by more than
0.2 m (`BOW`) and, read every metre of that way, the ground 0.3 m (`ROOM`) out from one side of its
body stands over 0.5 m above the ground as far out from the other (`DROP`). Short of a drop alone it
slows to no less than 5 m/s (`DROP_MIN` in `src/sim/systems/traffic.ts`): at 3 m/s cars stalled on
the ramp up the bend at (−575, 752) and, turning round, went over its edge. Aiming clear only of
walls, cars cut inside Via Cesare Battisti's right-hand bend at (−552, 613) in Monzone, 1–1.6 m
right of their lane, their right wheels dropped off the road's edge, where the ground falls 0.5–1.2
m, and they rolled over. Now cars round it at 4 m/s or more, a van at 2.5 and an Ape at 1.6, rolling
10° at most; `aim.test.ts` drives five models through both bends.

By a bridge a driver keeps as near the middle as on it, from 6 m before the railings to 6 m past them
(`KEEP` in `src/sim/drive-line.ts`), then moves over 0.2 m a metre (`EASE`) to a wider road's lane.
Aiming ahead, it moved over while still on the bridge, and once the map's walls stood to the
railings' ends (issue #488) it scraped along them: of 1,625 passes by car, truck and bus onto and off
the 268 bridges whose walls grew in Lunigiana, 192 touched a wall, for 161 before those walls and 150
with this rule; 28 got stuck before, and 25 do now. `aim.test.ts` drives one such bridge both ways.

## Route choice

At each node the car picks a random legal edge. Oneways are driven a → b only. It avoids dead-end
spurs, then hairpins, while another way exists, and makes a U-turn only at a dead end. Where a
oneway road itself ends (a carriageway leaving the map), that U-turn drives it against its
direction: 16 such ends in Cesena (none in Lunigiana), two of them the Secante's carriageways at the
map's edge, whose outbound traffic all turns back there.

## Speed

Cruising speed by class (`CRUISE` in `src/sim/route.ts`): motorway 30 m/s, trunk 25, primary 16,
secondary 14, tertiary 12, unclassified 9, residential 7, service 5. Traffic on the SR445, primary
since issue #8, cruises at 16 m/s (12 as a tertiary road), so a walker beside it cries out at a car
only past 19.2 m/s (1.2 × 16, [Reactions](people.md#reactions)). A model may cruise slower than its road
(`cruiseFor`, its `cruiseCap`): the tractor at 8 m/s (29 km/h) at most, so the cars behind it on the
SR445 follow at its speed, the gap kept as behind any car (traffic does not overtake).

## Lane

Each car keeps to its lane class's line (`laneSide` in `src/sim/route.ts`, the side the map's lanes
bake). A model may keep nearer the centre (its `inset`, which `fitLanes` in `src/sim/lanes.ts`
applies to its class model): the tractor drives 0.5 m in from the nominal line, but never with its
body over the centre line and 0.1 m clear of it (`CENTRE_MARGIN`), so 1.45 m from the SR445's centre
line (a Panda 1.95) and 1.075 m on a 5 m road (a Panda 1.45): two tractors meeting on a 5 m road
then clear each other's braking cone and pass, where at half their width each they stopped nose to
nose. The bake keeps that side only where the tractor's body clears the walls there, as it does for
any side (else its nominal line, shrunk until it clears), so no step puts the body in a wall. Its
outer wheels stay off the road's outer metre: on its nominal line a wheel that strays past the edge
drops onto ground the map may lower there to keep the terrain under the carriageway
([Terrain under the carriageways](../map/profiles-ground.md#terrain-under-the-carriageways),
issue #211), and the tractor overturns more often. The car slows before sharp corners (down to 3
m/s) and when pointing away from its target, and never goes faster than the curve it steers allows
in comfort: a sideways acceleration under 3.5 m/s², or under 0.45 of what tips its vehicle over (the
Ape ≈ 2.4 m/s², the laden truck ≈ 2.8). The physics decides how fast it actually goes: an Ape climbs
the steep village streets at walking pace.

## Round people on a bridge

People cross a bridge inside its railings ([On a bridge](people.md#on-a-bridge)), which on one under
about 7 m wide leaves a car's lane less than its braking cone's clearance. A driver on a bridge or
within 30 m of one goes round them nearer the middle (`roundWalkers` in `src/sim/systems/giving-room.ts`): it
leaves them 0.55 m, body to body (`ROOMY`), or less on a narrower bridge, down to 0.25 m (`TIGHT`), and
passes at 2.7 m/s (`CREEP`) where it leaves them under 0.5 m, so they neither jump aside nor are knocked down. Its
middle never crosses the road's, and it waits behind them on its own lane while something coming the other way
within 50 m, along the ways straight on from its next one (`LOOK`), would pass under 0.25 m from it. Once its nose is
within 2 m of them (`BESIDE`) it goes on past them and looks for nothing more. It goes
round an animal and the player on foot the same way. Farther than 30 m from a bridge it keeps its lane.

Without it, one walker held the cars behind them for a bridge's length: 70 s on the 97 m of the 5 m wide
way 85958233, and no wait now (four Pandas behind a walker). With every car's lane moved in on a bridge
instead, cars meeting there braked for each other and more people were hit. Over 63 bridges of every
width, four walkers and four Pandas on each for a minute, on three seeds, 11 people are hit and 32 run, for
14 and 90 when people walked outside the railings; a bridge's longest wait is 13.3 s on average, for 12.2.

## Leaning

A car rolled sideways more than half the angle that tips it (the Ape ≈ 14°, the laden truck ≈ 16°, a
Panda ≈ 26°, the Giulia ≈ 29°), a wheel up a bank or down the edge of a stream, stops rather than
tip over: it brakes while moving, then holds the handbrake with the wheel straight once under 0.5
m/s. Stuck there, it backs up like for anything else.

## Braking

Anything whose body reaches into a cone ahead, a vehicle, a person or an animal, living or dead,
slows the car to keep a 2 m gap. The car allows itself 0.8 m/s per metre to that gap, or the speed
it can stop from at 0.6 of its full braking (`FOLLOW`: a Panda 6 m/s², a truck or an Ape 3.9) where
that is slower, and the cone reaches 8 m + 1.2 s × speed plus that stop (`coneRange`): at the main
roads' new speeds the old law alone ran a laden truck at 25 m/s into a car standing 38 m on at 16
m/s, and now every model keeps 1.49–2.05 m of its 2 m gap from 12 to 30 m/s. Nothing changed up to
15 m/s for a Panda or a Carabinieri car, 9.7 m/s for a truck or an Ape. The cone bends along the arc
the front wheels steer (a straight line under a curvature of 0.001 per m) and reaches its range
round that arc, not along the heading: what stands by the circle's far side, a few metres ahead
along the heading but up to 2 km across, is not in it (it once braked the car, and its level was
read round half the circle, past the tiles in memory). The cone is as wide as the car plus 0.15 m to
either side (`CONE_CLEARANCE`); an obstacle counts by its footprint (half its length and width
turned to the car's heading, a person or an animal a circle), so a car standing across the road
holds it back as well as one ahead. For a Panda following a Panda in line that is 1.8 m to either
side of its axis. Each car of a train is such an obstacle too, one that moves on. Standing still, it
holds the handbrake.

## On its level

Only an obstacle on the car's level holds it back (`onOneLevel`, within 2 m, [On one
level](damage.md#knockdowns-deaths-and-score)): a vehicle by its level read there, a person or an animal by
its `Footing` ([Footing](footing.md)), a train's car by its rail head. The car reads its own level
where the obstacle reaches into its path (the obstacle's middle moved toward the cone's axis by as
far as it reaches across): the ground its wheels come to rolling there from under its middle along
the cone's axis, read every metre, each the surface nearest the last (`rolledTo` in `map/ground.ts`,
over `groundZ` with the decks out to their walkers' verges; `onPathLevel` in `systems/traffic.ts`),
so it keeps to the deck it drives, or the road under it, through a sag and over a crest. So on the
SR445's viaduct west of Gragnola a car comes at 15 m/s over the player, a parked car or a dead dog
on the road 6.07 m under its deck, as over nobody, and a car on that road passes under the player or
a passer-by on the deck; before, each stopped 4.8–5.1 m short of the player. Backing up on the deck,
a car backs over the player on the road under it as over nobody, and stops short of them standing
behind it on the deck. Read under the car's own middle, the level would lose the car ahead on a
hill: along Lunigiana's traffic lanes, sampled every 2 m on 2026-11-06 (before Fosdinovo's part, as
the joints below), a car standing 15 m ahead along them (no junction between) stands 2 m or more off
that ground at 6.6% of 301,202 places, one 20 m ahead at 14.1% of 285,796. In the SR445's dip 500 m
east of the viaduct, 15% down into it and 15% up out of it, a car at 16 m/s then ran into a Panda
standing 40 m up the climb from the dip's foot (at 0.8 m/s), or, with that ground carried along its
pitch, into one 15 m past the foot from 25 m down the descent (at 5.7 m/s); rolled there, it stops
6.7 m short of either. Read where the obstacle stands nearest its wheels' ground carried along its
pitch (the reading before this one), the level would lose a car standing on a bridge past a sag:
coming down 15% onto the SR445's viaduct from the east, a car ran into a Panda standing 12 m onto
the deck at 3.7–9.5 m/s, and coming down 8% onto the primary road's bridge OSM way 237828927, into
one 6.5 m onto its deck at 11.7 m/s; rolled there, it stops 6.1–6.4 m short. With a lane's slope for
the pitch, that reading lost such a car at 30 of Lunigiana's 463 joints between a road and a bridge
or a tunnel, 7 of Cesena's 105 and 8 of the L's 63 before #18 (541 and 67 joints now, 2026-11-07);
rolled, at none (`joints.map-test.ts`). Via Alta's bore (106907873 to 107843275), under the service
road 378584357 at grade 2.5 m behind its south mouth, reads on its level since the ground rule at a
tunnel's approach ([Footing](footing.md), issue #24). Rolled to the obstacle's middle, a train's car passing under a
road bridge may lie off the deck: a car on the SR445's deck over the railway, 340 m east of the dip,
then changed its way for a train passing under it at 16 of 26 timings (from 60 m before the deck to
60 m past it every 10 m, both ways), and now goes on as if none did. The car reads that ground only
within 100 m of its middle (`SIGHT`: a car steps up to 500 m from the player, `FROZEN_BEYOND`, and
only the tiles within 600 m of the player are sure to be in memory, `STEP_REACH`): an obstacle whose
level would be read farther out holds it back on any level, as everything in the cone did before
levels were read; only a truck on the motorway asks that far.

## Level crossings

The car stops for a box that is not open and keeps boxes and the junctions before them clear
([Traffic at the crossings](trains-around.md#traffic-at-the-crossings)).

## Bus stops

A bus stops at each bus stop on its lane, its middle door (the body's middle) by the stop, and
stands 15–20 s, drawn per stop, with its brakes' air venting as it comes to stand (the sigh,
[audio.md](../audio.md)); then it drives on to the next. It looks for a stop on its lane, the next one
and on from there while the way on is the only one (`stopAhead` in `src/sim/bus-stops.ts`), as far
as its braking cone reaches, and brakes for it as for a car standing there. A stop within 6 m of its
lane's end (`SPILL`) is seen from the lanes on from there too, since a driver moves on up to 4 m
short of the end, but only where its lane is the only bus lane into them: a bus coming by another
arm would stand short of the junction for a stop beside the arm it does not take. A stop it has
passed by more than 2 m it leaves for the next bus. Pulling away it passes by the stop it stood at;
2 m past it, it forgets that stop and stops there again when its loop brings it round (`stopFor`).
The map holds OSM's bus stops as points (a `highway=bus_stop` node, or a `public_transport=platform`
tagged for buses, a platform drawn as an area at its middle); the game snaps each, on the first
bus's step, to the nearest edge the bus drives within 25 m. It serves the way of travel that has it
on the right, its one way beside a oneway road, and both from the carriageway's middle (within 1 m
of the centreline, where OSM draws many on the road's own way); two within 12 m of each other on one
lane, or on two a bus drives one after the other (a stop drawn as a node and again as its platform,
round a bend too), are one. A stop farther than 25 m from every edge the bus drives serves no bus,
so under half of OSM's stops serve one: those by roads the truck drives but the bus's 10.8 m body
does not fit between the walls, by main roads both keep off (spurs to the map's edge, which a class
keeping to loops never takes, and roads too narrow), and by minor roads alone. How many each build
serves, and why the rest do not, is in its pull request (#174's).

## Wrecked

A damaged car drives on, as slowly as its worn engine goes; a wreck, destroyed or its engine
drowned, is abandoned, its driver fleeing ([Damage](damage.md#damage)). Other traffic treats the wreck like a parked car in its lane until it
is removed out of view.

## Wet and snowy roads

The driver reads the share of its dry grip the road under the car leaves (`weatherFactor`: 1 dry,
0.72 fully wet and 0.27 on packed snow at a weather grip loss of 1, [Knobs](handling.md#knobs)). It cruises and
corners slower by its square root, as the speed a curve allows goes with the grip, takes curves at
that share of its comfort, looks further ahead for braking (the cone's length ÷ the share), and
follows and backs up more gently (both limits × the share). On a fully wet road at a weather grip
loss of 1 its top speed is 0.85 of the dry one.

## Tests

`src/sim/__tests__/walls.test.ts` stages each rule on Via Cesare Battisti, and each test fails with
its rule removed: a car standing across the lane (the footprint cone), a car queued 4.5 m behind one
that backs up (the backing limit), a car alongside one backing up askew (the straight wheel), a
driver steering back into its lane beside a standing car (the bent cone), and the same road wet
(slower, easing off sooner, stopping and backing further from the cars around it). Whether a stuck
car turns round on its first try is a coin from the shared dice, and whatever Populate draws before
it changes how the coin falls, so each scene takes the first seed from 1 on which the car backs up
along its lane. `src/sim/__tests__/levels.test.ts` stages the level rule on and under the SR445's
viaduct, forward and backing up, through its dip, down the sags onto its deck and onto OSM way
237828927's, and over its deck over the railway; `traffic.test.ts` reads `onPathLevel` over made-up
ground (a deck, a train's car under it, a dip, a sag onto a rising deck, a bend).
`src/sim/__tests__/turning.long-test.ts` turns a Panda and an Ape round on three roads beside a
drop and one between walls, 4.8–5.6 m wide: within 25 s, no wheel off the carriageway, no hit,
rolling under 40% of what tips it over. Standing askew behind a parked car, to either side, they must
get away; at three dead ends they turn round on the road. Behind a parked car, a van 5 cm from a wall
and a Panda with its wheels by a level road's edge must back away, and a Punto must back out of a
ditch. The last of a queue must turn first, and a truck, or a Panda by a track, never.

## How it flows

With the player standing 3 real minutes while traffic fills the roads, on new games (seeds 1–6, 22
October 2026 from 08:00, Balanced handling), on snow with the clock stopped (seeds 1–3 and 6, as the
snow line on 4 and 5 stands above the three places), on average:

| Weather | Place | Time under 1 m/s | Mean speed, km/h | Honks |
|---|---|---|---|---|
| clear | Monzone's start | 0.06 | 26.2 | 23 |
| clear | Equi Terme | 0.13 | 21.3 | 48 |
| clear | Gragnola's walled centre | 0.25 | 18.1 | 130 |
| settled rain | the same three | 0.07, 0.12, 0.30 | 23.6, 20.3, 15.3 | 23, 44, 168 |
| snow | the same three | 0.08, 0.27, 0.27 | 19.0, 13.1, 13.7 | 39, 141, 176 |

Traffic is chaotic, and a run is one sample: the clear ones ranged from 0.02 to 0.36. Cars wait
rather than shove through each other: the 18 clear runs gave 4 car-to-car hits of 1.5 m/s or more,
the speed the audio plays a crash from. No driver gives way at a junction, so now and then two meet
in one, at up to 4.7 m/s in these runs, and a few junctions and streets too narrow for two deadlock
head-on until one backs up or turns back. Walls they mostly brush ([how
often](../audio/limits.md#crashes-and-scrapes)), the hardest at 9.8 m/s in Gragnola.

Turning round in moves, against sweeping round through walls and verges, took 3.7 ± 0.5 wall hits a
minute off (standard error) over 122 runs of 2 min at five places, and left the share of time under
1 m/s as it was within the error (+0.005 ± 0.006; Equi Terme +0.032 ± 0.019). In those runs 15 cars
stayed within 1 m for over 25 s while trying to get away, 2 of them for over 60 s, against 23 and 6
sweeping.

Now and then a car still overturns: 2 in the clear runs, 2 in rain and 1 on snow, and 11 in those
122 runs, where turning round in one sweep gave 28. Of the 16, 11 were Apes, all at under 5 m/s;
three went over on the bank by (1725, 900) and three in the ditch inside the hairpin at (1672, 672),
both at Equi Terme. A tractor overturns more often: staged alone for 30 s on each of 480 farm edges,
6 overturned and one Panda (10 and 7 aiming clear only of walls), each with a wheel more than 0.5 m
off the road before it tipped and all but one at 2 m/s or less. At full lock it tips at 8.5 m/s on
the flat and sooner on a cross slope (a known limit, issue #211). It keeps upright through the
SR445's bends at (−414, 3862) and (−429, 3924) at its 8 m/s cruise, rolling 3.4° at most
(`traffic.long-test.ts`), as do a truck and a bus through the SR445's left-hand bends at (1950,
3557) and (1270, 3274).
