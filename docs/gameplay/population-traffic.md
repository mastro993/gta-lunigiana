# Population: traffic and parked cars

## Population

As many people are out around the player as live nearby and the hour puts out, in parties on the
streets they live on, and as much traffic as the place, the hour and the kind of day call for
keeps the roads busy. `Populate` (`systems/populate.ts`) runs every 0.5 s around the player and
spawns out of view, farther than `VIEW_REACH` (90 m, the farthest ground the camera shows). The animals have their own system
([Animals](animals.md)), and so do the parked cars ([Parked cars](#parked-cars)).

| | Traffic | People |
|---|---|---|
| At most | the traffic target ([Traffic by the place and the hour](#traffic-by-the-place-and-the-hour)), never more than 20 | `peopleOut` living people (below), never more than 22 |
| Spawn distance | 110–220 m (edge midpoint) | 90–120 m |
| Spawns per run | 2 | 3 parties |
| Despawn beyond | 320 m | 140 m, the dead too |
| Also despawned, once beyond 90 m | more than 12 m off its road, or 4 unstick tries; over the target, the farthest first | a living walker blocked for more than 5 s; over the hour's count, a party wholly out of view, the farthest first; the followers, people and dogs, of a leader that has gone |

- New traffic is a kind drawn by its edge's mix, then a model of it, falling back to a smaller
  model where one does not fit ([Traffic by the place and the hour](#traffic-by-the-place-and-the-hour)).
  It spawns at least 15 m from any vehicle and from the middle of any level crossing
  (`SPAWN_CLEAR`, `rail/roads.ts`: brought out at an edge's middle, a car could stand on the box),
  clear of walls, heads out of dead-end spurs, and starts at 0.6 × cruising speed. Each rule turns
  a spot down after its draws, so a spot turned down draws what one in a wall would.
- It starts on its road's level, a bridge's deck or a tunnel's floor included (`roadLevel` in
  `src/sim/map/ground.ts`). The road's line is read from the tile under the car, which holds every
  road within 32 m of it (`HALO`), so the level is known within 32 m of the road, as a car brought
  out on it always is; farther off (only a test that stages a car away from its road puts one
  there) there is none, and the car settles at grade.
- The player's car is never despawned. Stolen and carjacked cars are not traffic, so they stay
  where they are left, and so do parked cars once touched ([Parked cars](#parked-cars)). No traffic
  comes while 220 vehicles stand (`PARKED` + `TRAFFIC.max`), so the vehicles never outnumber what
  a game parked over the whole map before parking followed the player, plus the traffic. A
  wreck, destroyed or drowned, traffic, parked or not, goes once it is beyond 90 m (`VIEW_REACH`),
  out of view. A body lies where it fell until it is beyond 140 m, as the living do, so a player who drives
  off and turns back finds it still there with whoever stands by it.

### Traffic by the place and the hour

How many traffic vehicles keep round the player and which kinds come follow the place, the road,
the Rome hour and the kind of day (`src/sim/population/traffic-demand.ts`, [ADR
0008](../adr/0008-traffic-demand.md), [the spec](../specs/realistic-traffic.md)). The shares are estimates,
to be tuned in playtests: no Italian hourly table was found, so the shapes are FHWA's (*Traffic
Monitoring Guide*, 2022, appendix J), the morning peak's hours Telepass's.

#### The kind of day

**The kind of day** (`kindOfDay` in `src/sim/sky/holidays.ts`): a working day (Monday–Friday), a
Saturday, or a holiday: Sundays and Italy's national holidays (1 and 6 January, Easter Monday by
the Gregorian computus, 25 April, 1 May, 2 June, 15 August, 4 October from 2026 by law 151 of
8 October 2025, 1 November, 8, 25 and 26 December).

#### The setting's target

The peak by the residents within 140 m of the player (`residentsNear`, as `peopleOut` reads them), 6
at 0, 10 at 30 and 20 at 250 and over, linear between, × the hour's share, read linearly between
whole hours. The share blends the rural row into the kind of day's as the residents go from 0 to 30
(share = rural × (1 − t) + day × t, t = residents / 30 at most 1), the rural row scaled by the day
(working day 1, Saturday 0.8, holiday 0.6), so no threshold of residents steps the count. Town (250
and over), village (30–249) and countryside (under 30) name the ranges.

#### The road's target

The residents miss the roads that carry the through traffic, so within 150 m of a motorway or trunk
edge the floor is 14, of a primary edge 10, fading linearly to 0 at 300 m (each edge's distance to
its centreline; the largest of them) × the kind of day's share.

#### The target

**The target** is the larger of the two, rounded, at most `TRAFFIC.max`. While fewer stand,
`Populate` brings 2 a run; while more do (the evening, leaving a town), the farthest beyond 90 m
(out of view) go, never one in view and never the player's own car.

#### The cap

**The cap**, 20, is a town's rush hour. Standing in Fivizzano's centre at 08:00 on a working day
with the clock held and 20 traffic vehicles round the player (`pnpm playtest perf --at --time
--traffic 20`, 3 runs of 30 s, 2026-12-12), the desktop holds 60 fps with no frame over 16.8 ms;
the phone profile (4× CPU) a p99 of 16.8 ms and a slowest frame of 50 ms (33 ms with 10). The
sim's mean step there is 0.65–0.68 ms against 0.38 ms with the mix of 10 before (`node
src/tools/sim-steps.ts`, 10,800 steps, 3 runs each, alternating), 1.73×; with 10 and 16 vehicles
this mix's is 0.33 and 0.52 ms, about 0.034 ms a vehicle. The spec asked for 1.5× at most (about
17 vehicles); the user kept 20, since the frame time holds.

| Hour | 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14 | 15 | 16 | 17 | 18 | 19 | 20 | 21 | 22 | 23 |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Working day | .15 | .08 | .05 | .05 | .07 | .15 | .40 | .85 | 1 | .80 | .70 | .70 | .75 | .70 | .70 | .75 | .85 | 1 | .95 | .70 | .45 | .35 | .25 | .20 |
| Saturday | .20 | .12 | .08 | .05 | .05 | .08 | .20 | .40 | .60 | .75 | .80 | .80 | .75 | .65 | .60 | .65 | .70 | .75 | .70 | .60 | .45 | .40 | .35 | .25 |
| Holiday | .25 | .15 | .10 | .07 | .05 | .05 | .10 | .20 | .30 | .40 | .50 | .55 | .55 | .45 | .45 | .55 | .60 | .60 | .55 | .45 | .35 | .30 | .25 | .20 |
| Rural (× the day's weight) | .05 | .05 | .05 | .05 | .05 | .10 | .25 | .50 | .70 | .80 | .85 | .90 | .90 | .85 | .85 | .90 | 1 | .95 | .80 | .55 | .35 | .25 | .15 | .10 |

The targets at the spots the tests and the playtests stand at (residents within 140 m):

| Spot | Working day 08:00 | Working day 03:00 | Holiday 12:00 |
|---|---|---|---|
| Fivizzano's walled centre (−526, 8474), 345, a town | 20 | 1 | 11 |
| Sarzana's centre (−13599, −5397), 556, and Pontremoli's (−19758, 23938), 329 | 20 | 1 | 11 |
| Aulla (−12975, 5867), 186 | 17 | 1 | 9 |
| Gragnola's centre (−1751, 3360), 194 | 17 | 1 | 10 |
| Vinca (2273, −2620), 165 | 16 | 1 | 9 |
| Monzone, the player's start (−413, 438), 70 | 12 | 1 | 7 |
| Equi Terme (1804, 721), 89 | 13 | 1 | 7 |
| The SR445 out in the country (−279, 3736), 0, on a primary road | 10 (the road's) | 1 (0.5 rounds up) | 6 (5.5) |
| The A15 between Aulla and Pontremoli (−14335, 12735), 0 | 14 (the road's) | 1 | 8 |
| A country road above Vinca (2700, −2820), 0, over 300 m from a main road | 4 | 0 | 3 |

Standing 3 minutes of game time at Fivizzano, Monzone and the SR445 with the clock held (seed 1,
`node src/tools/sim-steps.ts`), the traffic stands at the target all the time at all three hours,
and no marble truck comes at 12:00 on the Sunday (2026-12-12). Walking out of a town the target
can still step by 2–4 within 10 m where the last houses leave the 140 m circle (a block of 29 to 46
residents at once, below 30 residents 0.2 vehicles each): 14 of 24 walks out of Fivizzano's centre
(8 directions at 08:00 and 17:00 on a working day and at 12:00 on a holiday). None of it shows,
since the traffic over the target goes only out of view; the setting's target itself moves at
most 1 per resident.

#### The mix

Each new vehicle's kind is drawn by its edge's setting: a motorway's, a trunk road's or their slip
roads' (`isMotorRoad`) column, else the residents within 60 m of the edge's middle
(`residentsAlong`; 0 off the walk network): a town edge from 45, a village edge from 6 (`PEOPLED`),
else a countryside edge.

| Kind | Town edge | Village edge | Countryside edge | Motor road | When |
|---|---|---|---|---|---|
| car | 78% | 72% | 70% | 75% | always |
| van | 15% | 10% | 6% | 8% | 07:00–19:00 on working days and Saturdays, a third of that otherwise |
| ape | 2% | 10% | 10% | 0 | 06:00–21:00 |
| truck (marble) | 2% | 3% | 6% | 17% | not in the truck ban |
| bus | 3% | 3% | 2% | 0 | 06:00–21:00, half on Saturdays, a quarter on holidays |
| tractor | 0 | 2% | 6% | 0 | 07:00–19:00 on working days and Saturdays, only on a farm edge |

What a kind gives up out of its hours goes to cars. A car is drawn by the car shares
(`CAR_SHARES`), a van is a Ducato, an ape an Ape, a truck the marble truck, a bus the Iveco
Crossway and a tractor the T4.75 (each model's `kind` in `src/sim/vehicles.ts`). A tractor
is drawn only on a farm edge (`isFarmEdge` in `src/sim/route.ts`): a paved traffic edge (asphalt
by its OSM surface, as its tyres read it), no motor road, within 100 m of a field, a vineyard or
an olive grove, some 4 m cell of that land cover with its centre within 100 m of the edge's
centreline (the map has no orchard cover: the build draws an orchard as an olive grove, as vines where
Emilia-Romagna's land use maps it, or not at all). No map file holds the farm edges: the game works each out on first use (`worksFarm` in
`src/sim/farm-edges.ts`, from the cover of the tiles round the edge, within the step reach) and
`isFarmEdge` keeps the answer, as it does a walk edge's residents ([ADR
0009](../adr/0009-per-place-tables-worked-out-or-in-the-tiles.md)). A model that does not fit the edge falls back to a car drawn by the
shares of the cars that fit it, then an Ape, the Ape only in its hours: a lane only an Ape fits
stays empty at night.

| Car | Share | Lane class |
|---|---|---|
| Fiat Panda | 35% | `panda` |
| Fiat Grande Punto | 20% | `giulia` |
| Fiat 500 | 15% | `panda` |
| Dacia Duster | 15% | `giulia` |
| Fiat Tipo SW | 15% | `giulia` |

On an edge the Giulia class does not fit (the build fits each class's lanes to its model's
footprint, [ADR 0007](../adr/0007-lanes-per-lane-class.md)) a car is a Panda or a 500, 70:30.

#### The truck ban

**The truck ban** mirrors the ministry's yearly decree for goods vehicles over 7.5 t, simplified:
no marble truck on holidays from 09:00 to 22:00, from 07:00 on June–September Sundays, on every
road (the map has no town boundary). The decree's summer Fridays and Saturdays are left out.

### Parked cars

The parked cars stand round the player, on the map's parked spots: `PopulateParked`
(`systems/populate-parked.ts`) keeps them every 0.5 s and the step the player jumps, and
`SpawnWorld` parks those round the start (`src/sim/population/parked.ts` decides which).

#### Which spots and which cars

Whether a spot holds a car, its model and its paint come from a random stream seeded by a hash of
the spot's place (its x and y in whole decimetres, as the build rounds them) and the game's seed
(`Parking`, saved), so within one game a street looks the same each time the player comes back, and
`?seed=N` parks another set. A spot where a Panda would tilt more than 15° stays empty (in
Lunigiana, 286 of the 3,500: the 4 m terrain puts some verges on a bank, and more since each road
piece is cored at its own width, which leaves the bank beside a narrower piece of a chain standing:
229 before), and so do the Carabinieri's two. Cesena's nearest level civilian spot within 25 m of
the start always gets a Panda, whatever the seed.

#### How many

The share of the other spots that holds a car is what the 200 cars a game parked over the whole map
at setup made of them, kept as the maps grow: 198 of the 733 Lunigiana had then (3,212 since
Fosdinovo's part), about 27%, and 198 of Cesena's 1,223, about 16%. Within 300 m of each village
(seed 1): Monzone (Stazione) 9, Monzone Alto 5, Equi Terme 4, Gragnola 9, Colognola 3, Campiglione
9, Viano 10, Vinca 9, Ugliancaldo 1, Tenerano 0; in Fivizzano's part Fivizzano 20, Casola in
Lunigiana 12, Soliera 11, Gassano 8; in Fosdinovo's part Fosdinovo 6, Caniparola 11, Tendola 2,
Ponzanello 0, Ceserano 6, San Terenzo Monti 6, Bardine di San Terenzo 5, Marciaso 3, Pulica 2,
Gignago 2, Colla 5, Castelpoggio 6. A spot's dice follow its place, not its index, so a build that
adds or drops other spots leaves its car as it was (the 3x test region, which drops 9 buildings
across lucido's edge, keeps lucido alone's 805 spots and parks the same cars round Monzone:
[map.md](../map/test-regions.md)); a spot the build moves rolls anew: Campiglione's held 7 cars before
Fosdinovo's part, when its Via Provinciale (way 175092604) began at lucido's west edge, x −2900; it
now begins by Colla, at (−4985, 2559), and the build lays a road's kerbside candidates every 3 m
from its start, so its spots moved.

#### The models

About 20% Apes, the Ape only where it stands level; 10% vans (the Ducato) on a town's or a village's
spot (its nearest traffic edge's setting, [Traffic by the place and the
hour](#traffic-by-the-place-and-the-hour)) where the van stands level and clears the walls, which it
is long enough to reach past the spot's box (`vanFits`, worked out as the spot is read); and the
rest cars drawn by the car shares among those whose lane class stands level on the spot: the Grande
Punto, the Duster and the Tipo SW park only where the Giulia's class does, and elsewhere the Panda
and the 500 share their draw. A van paints from the vans' own paints, mostly white. The tractor and
the bus never park: their classes hold no level bit (`parks` in `src/sim/vehicles.ts`), so no spot
stands either. For seed 1 the dice give Lunigiana's spots 5,707 cars: 1,113 Apes, 163 trucks, 352
vans, 1,402 Pandas, 851 Grande Puntos, 588 500s, 629 Dusters and 609 Tipo SWs (34, 21, 14, 15 and
15% of the cars, the shares 35, 20, 15, 15 and 15). The van's bit holds on 21,380 of the 22,458
spots, and its 352 are 10.0% of the 3,536 cars on the town's and village's spots where it fits, none
in the countryside. A level bit is its class model's, so on a bank's edge a model's own wheels can
tilt it past the limit where its class's model stands level: there a Panda parks in its place
(`standing` in `src/sim/population/parked.ts`), on 16 of the 4,079 cars' spots for seed 1 (8 500s, 5
Tipo SWs, 2 Dusters and a Grande Punto). On a primary, secondary or tertiary road's spot where a
truck fits, a roll under 10% makes a marble truck instead: the 163 above (28 of 824 when the map
ended at Fosdinovo's part, 14–28 of 824–890 over seeds 1, 2, 3, 7 and 11 then; 2–7 of 162–196 on
lucido alone), where the game that parked over the whole map held at most two.

#### Coming

A spot 90–300 m from the player (`PARKING.fill`, out of view) that should hold a car and has none
gets it, unless a vehicle's body, or a person or an animal within 1 m (`ROOM`), is in the way of the
car that parks there, a Panda in another model's place measured as the Panda (`asParked`): it is
tried again every 0.5 s.

#### After a jump

The step the player jumps (comes back at the start after a death, or a dev teleport puts them
elsewhere: a `Jump`), the spots fill at once, and out of view means out of the view from where
they stood before it: the spots within 90 m of where they land fill too, unless they lay within
90 m of where they stood, as setup fills those round the start. Back at the start after a death
900 m away, the step the player stands there again its spots hold the cars setup parked there (seed
2: 12 within 300 m, an Ape 50 m off among them); a teleport 40 m down the street leaves a spot the
player saw empty, empty. Only 3 spots lie within 90 m of the start, and seeds 1 to 12 park one car
on them in 5 of the 12.

#### Going

A car still as it was parked goes once the player is more than 400 m away (`PARKING.despawn`), and
its spot fills again when the player comes back. Still as it was parked means never entered,
undamaged, and within 0.5 m and 0.1 rad of its spot. Getting into a car takes it off its spot
(`EnterExit` removes `Parked`): it stays wherever it is left, like a damaged or moved car, and its
spot fills again once out of view and clear of it, with the same model and paint. The Carabinieri's
cars are no spot's: they stay by their station, or wherever the player leaves them.

#### Wrecked

A parked car wrecked, destroyed or its engine drowned (never entered), goes once out of view, as every wreck does, and its spot
holds no car again in this game (`Parking.wrecked`, saved), as a spot stayed empty once its wreck
had gone when every car was parked at setup: the player who turns back, or comes back later, finds
the street without it.

#### At most

None comes while 200 vehicles that are not traffic stand (`PARKED`), the Carabinieri's, the stolen
and the wrecked ones included. Driving across the map through the ten villages of lucido above,
Monzone (Stazione) to Tenerano (seed 1, 50 m every half second from 400 m out of each), at most 29
vehicles stood at once, the player's car included, with at most 11 parked cars and 16 traffic (at
the start's 08:00 on a working day, 2026-12-12; 24 and 10 when the traffic was 10 everywhere).

#### Limits

A car a flood floats off its spot, or a blast shoves, stays for good like any touched car, and its
spot holds nothing while it stands.
