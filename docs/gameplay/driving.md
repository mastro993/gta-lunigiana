# Driving: physics and vehicle models

Every vehicle is driven by its physics, whoever is at the wheel. `PlayerDrive` maps the controls
to the car's `CarInput` through `driveOf` (`src/sim/controls.ts`): throttle = gas − brake, steer =
left − right (left turns counter-clockwise), and the handbrake. A key or a touch button works in
full; with none held, a gamepad's triggers and stick work as far as they are pushed, the triggers
from a tenth of their travel on (`TRIGGER_REST`: a worn one never quite reads 0). `VehiclePhysics` (`systems/physics.ts`) moves every vehicle, player or
AI, from its `CarInput` and its model's data in `src/sim/vehicles.ts`. Nothing about the handling
is tuned per model: top speed, acceleration, braking, grip and tipping follow from the masses,
dimensions, engines, gears and tyres. The handling knobs ([Handling](handling.md#handling)) scale that data
for every vehicle alike; outside that subsection every figure here is at their real values (the
Simulation preset). A new game starts on the Balanced preset ([Presets](handling.md#presets)).

### Controls to forces

- **Steering** turns the road wheels toward the keys at 2.5 rad/s (back to straight at 4 rad/s),
  within a lock that shrinks with speed: full lock at walking pace (each model's turning radius),
  at speed just enough to turn at the tyres' grip (0.85 g × the tyres' grip factor × the share of
  their dry grip the wet or snowy ground leaves them), or at 0.6 of the sideways acceleration that
  tips the vehicle over when that comes first (the Ape ≈ 3.2 m/s², the laden truck ≈ 3.7 m/s²). A
  held key corners at about the grip limit; yanking the wheel or the handbrake can still tip the
  tippy ones. The lock follows the weather because keys steer all or nothing: on packed snow a held
  key would otherwise ask the tyres for 0.85 g of their 0.3 and slide the car straight on (a design
  call the user approved). At 15 m/s on Simulation a Panda's wheels turn 8.9° on a dry road, 0.92
  of that on a wet one and 0.66 on snow; braking, the handbrake or more speed in a bend still slide
  it.
- **Engine and gearbox** (`src/sim/drivetrain.ts`): a full-load torque curve per engine (60% of
  peak at idle, peak torque from `torqueRpm`, the rated power at `powerRpm`, a fuel cut at the
  redline) through an automatic gearbox: up at 50–92% of the redline and down at 24–42% (more
  pedal, later), never hunting, the drive cut while a shift lasts. In first gear and reverse the
  clutch slips up to idle plus the pedal's share of the launch revs. With the pedal up, the
  engine brakes. The truck's limiter holds it to 90 km/h.
- **Throttle against the motion** above 0.5 m/s is the brake pedal; slower, it drives the other
  way (reverse). Standing (under 0.5 m/s) with no pedal, the driver keeps a foot on the brake, so a
  car sat in on a hill stays put. The handbrake locks the wheels that do not steer.

### The body

`integrate` (`src/sim/dynamics.ts`) advances each vehicle in four substeps of 1/240 s:

#### Suspension

Each wheel is a spring (the body's ride frequency, 1.2 Hz for the bus to 2.5 Hz for the tractor) and a damper against the ground under
it (`groundZ`: the drawn terrain, station platforms and road ribbons, blended where a junction's
ribbons overlap, see [Junction profiles disagree](../map/limits-terrain-roads-rail.md#junction-profiles-disagree)), plus a bump stop past 0.1 m of travel
and anti-roll bars, stiffer at the front so cars understeer at the limit. The body pitches when it
brakes or accelerates, rolls in corners (about 4° per g in a Panda), leaves the ground over a crest
or a ramp and lands. In the air the tumbling slows a little.

#### Tyres

**Tyres** (`src/sim/tyres.ts`): sideways force rises with the slip angle to a peak (0.12–0.15
rad) and falls toward sliding friction past it; along the tyre the drive, the brakes and the
rolling resistance share one friction ellipse. A tyre asked for more than its grip spins (drive)
or locks (brakes without ABS, the handbrake) and slides; a spinning tyre pushes with its sliding
friction less the rolling resistance of the ground it rolls over as the car moves, so a wheel
spinning in sand digs in. ABS holds a braked tyre at 85% of its
grip, leaving some to steer with; traction control holds a driven one under what cornering
leaves. A loaded tyre grips less per newton (12% less at twice its static load). Nearly
standing, a tyre holds like static friction, so the brakes and the handbrake hold a car on a
slope up to the tyres' grip; past it, it slides.

#### Surfaces

**Surfaces** (`GRIP` in `tyres.ts`, per wheel from `surfaceAt`): peak friction, sliding share
and rolling resistance, dry and wet (`WET`). `surfaceAt` (`src/sim/map/surface.ts`) gives the OSM
surface of the road whose carriageway, or the 0.5 m past its edge, a point lies deepest in, else the
land cover's. On a road tunnel's floor, wherever `groundZ` stands an actor on it, it gives the tunnel's
road from wall to wall, whatever wood or road lies on the hill above.

| Surface | Peak μ dry / wet | Sliding / peak, dry / wet | Rolling resistance, dry / wet |
|---|---|---|---|
| asphalt | 1.1 / 0.79 (×0.72) | 0.7 / 0.65 | 0.013 / 0.015 |
| stone (setts, paving) | 0.9 / 0.59 (×0.65) | 0.75 / 0.7 | 0.016 / 0.018 |
| gravel | 0.62 / 0.56 (×0.9: it drains) | 0.9 / 0.9 | 0.03 / 0.033 |
| dirt | 0.6 / 0.39 (×0.65: mud) | 0.85 / 0.85 | 0.045 / 0.06 |
| grass | 0.45 / 0.32 (×0.7) | 0.8 / 0.75 | 0.07 / 0.075 |
| leaves (forest floor) | 0.5 / 0.33 (×0.65) | 0.8 / 0.75 | 0.06 / 0.065 |
| sand (a beach's and the sea's floor, `COVER_SURFACE`; a road tagged `surface=sand`) | 0.55 / 0.55 (×1: rain firms it) | 0.95 / 0.95 | 0.3 / 0.15 |
| packed snow (`SNOW`, over any surface) | 0.3 | 0.85 | 0.03 |

A tyre in dry sand grips by shearing it, so its peak is the sand's own friction, tan φ for the
28–30° of the Land Locomotion Laboratory's dry sand (Wong, *Theory of Ground Vehicles*); loose
sand's shear stress climbs to that and holds it as the slip grows (the Janosi–Hanamoto curve),
with no peak to fall from, so a sliding tyre keeps 0.95 of it. The tyre sinks and ploughs: 0.30
for car tyres in sand against 0.015 on concrete and 0.08 on medium-hard soil (Wong, 2nd ed.
1993, p. 17). Wet sands carry vehicles better than dry ones, beach or desert alike (WES
Technical Memorandum 3-240, 15th supplement, 1959), so rain keeps sand's peak and halves its
rolling resistance (estimated, no tyre measured).

#### Weather

**Weather** (`weathered` in `tyres.ts`): each wheel asks the weather how wet and how
snow-covered the ground is at its contact (`groundAt`,
[weather.md](../weather/ground.md#the-ground-wetness-snow-and-meltwater)). Its surface's grip goes from dry
toward wet by the wetness, then toward packed snow by the snow cover, and the handling's weather
grip loss scales the difference from dry ([Knobs](handling.md#knobs)). A wet road keeps 0.72 of its dry grip,
as wet asphalt holds 0.7–0.8 against about 1.1 dry, and packed snow about 0.27 of it.

#### Gravity

**Gravity** pulls along the slope (the springs push along the ground's normal), and air drag is
½ ρ Cd·A v².

#### Rollover

Past 60° of tilt the wheels carry nothing and the body's eight corners take the ground (stiff
contacts, sliding friction 0.6; each measures the ground's slope over ±0.1 m and ignores a sample
more than 0.3 m off, the far side of a step): a car rolls onto its side or roof and slides to a stop
there. Upright and under 4 m/s, its underbody's four corners slide at 0.1 (`BELLY_FRICTION`), so a
car hung with its bumpers on a road's edge and on the ground under it drives away: at 0.6 it stayed
there whatever the pedals (issue #298). An overturned vehicle cannot be driven or entered
(`vehicleInReach`); the player can still get out.

#### Walls

The body is a row of circles of radius width/2 along its length. Its planar move sweeps against the
drive walls on its level: a bridge's parapets stand at the deck's top and stop a car whose wheels
stand within 2 m of it (`meets`), on the deck, and not one on a road under it (issue #91;
[map.md](../map/walls.md)); a road tunnel's
bore walls stand at its floor 1 m past its carriageway, where its dark walls are drawn, and stop a
car in the bore, not one on the hill over it: a car scrapes along them and drives on, where before
it met the hill over the tunnel with its body's corners and was stopped dead or thrown out of the
mouth (issue #265); where at a shallow end the hill stands less than 2 m over the floor inside the
walls, the floor holds anyone there, so a car or a walker on that hill drops into the bore; under a
deck, walls on the ground's level stop a car where the deck's underside stands lower over the ground
than the truck's 2.65 m (issue #87), the tallest vehicle's but the bus's: walls fitted to the bus's
3.46 m would close to every car the roads under decks only it does not clear, so a bus passes under
a deck as low as the truck's roof, through its underside (a known limit). A hit keeps the sliding
part of the motion, bounces back 0.2 of the impact speed, and loses 4% of its speed per m/s of
impact (keeping at least 20%). A turn that would wedge the body into a wall is undone; if any move
would, the car stops.

#### Breaking a fence or a hedge

A fence or a hedge ([Garden walls, fences and hedges](../map/enclosures.md)) stops a car as a wall does
until the car brings it enough energy; then it breaks and the car goes on (`breakThrough` in
`src/sim/breaches.ts`). A garden wall never breaks.

- **It breaks** when ½·m·v² is more than its toughness, 16 kJ for a fence and 4 kJ for a hedge, with v
  the car's speed square to it: a Panda from 20 and 10 km/h, the Ape from 33 and 16, the marble truck
  from 4 and 2. The values are TUNED, not measured.
- **The car keeps** the rest of that energy across the line and its whole speed along it, so there is no
  jump between a car that stops and one that goes through: a Panda at 50 km/h goes on at 46.
- **The breach** opens every fence and hedge within half the car's width and 0.5 m of where the car goes
  through, and wider the more aslant it goes, up to 4 m. A car that meets the end of the
  breach it is still going through (one made in the last 3 s: `passing`) widens it and pays nothing more
  (`widens`), so it breaks one fence once; one that comes back pays for the end it takes. People, animals
  and vehicles pass and see through it (`Breaches`, saved). It mends once the player is more than 400 m
  away and no vehicle stands in it: mended round a car, the fence would hold it for good. Traffic's
  lanes, the parked spots and the spawns take no notice of it.
- **Someone between the car and the fence** goes through it with the car, where a wall pins them and
  stops the car (`Contacts`).
- **What it tells the game**: one `Impact` at the speed into the line, with what broke and the speed it
  cost (`broke`). People and animals react to the first, as to any crash; damage counts the second,
  which falls as the car goes faster.

#### Sleep

A vehicle with its pedal up that has been still (under 0.05 m/s) for two steps without gathering
speed is tried 10 steps from exact rest under the same pedals. If it ends under 0.002 m/s, or
creeping no faster than half way through and under 0.045 m/s (the creep a body on the ground keeps
under its friction's cap), it settles to exact zero and costs no work until something moves it or
its driver presses a pedal. What its brakes cannot hold (a bank steeper than its tyres' grip, a car
on its roof on a slope steeper than its sliding friction) slides on instead: a Panda coasting up a
50% grass bank at 0.5–14 m/s never sleeps on it, one on its roof sleeps on a 50% slope and slides
off a 62% one. With the handling's self-righting on ([Handling](handling.md#handling)), a vehicle lying on its
side or roof does not sleep, and one already asleep there wakes to roll back onto its wheels; a
wreck, destroyed or drowned, stays where it lies ([Damage](damage.md#damage)). A vehicle standing in a river never sleeps.

#### Water

A river buoys each quarter of the underbody by the water over it, so the springs and tyres unload as
it rises (a Panda floats in 0.7 m of still water), drags the wheels ploughing through it (a Panda
coasting in at 10 m/s loses a third of its speed in a second of ankle-deep water) and the body
toward its current, and drowns the engine for good once over its air intake (a Panda's at 0.6 m). Drive walls
stop no vehicle at the water's edge ([water.md](../water/in-the-water.md#vehicles-in-the-water)).

Events: a wall or ground hit is an `Impact` (a ground hit names the face that struck: `under`
when the suspension bottoms out on landing, `roof`, `side`, `front`, `rear`), and each step a
tyre slides past its grip it is a `Skid` (sliding speed, how far past its grip: 0.25 for ABS at
the limit, 1 sliding, spinning or locked; the surface, and how snow-covered the ground is there).
The renderer lays tyre marks and smoke from `Skid`, a pale spray and damp ruts in sand, dark slush
ruts and white spray on snow, and from a wheel under water (a river's, a lake's or the sea's) the
mark alone; the audio plays both ([audio.md](../audio.md)), and every crash
`Impact` harder than a scuff wears the vehicles it struck ([Damage](damage.md#damage)).

### Vehicles

`src/sim/vehicles.ts` holds each model as it is: kerb mass with a driver, wheels, centre of mass,
tyres, brakes, engine and gearbox, from the Fiat Panda III 1.2 FIRE and Alfa Romeo Giulia 2.0
Turbo data sheets, the Piaggio Ape 50 (1.8 kW two-stroke) and an Iveco Trakker 6x4 tipper laden
with a marble block. The traffic's civilian cars take their makers' sheets, their published gear
ratios and a magazine's measured stop from 100 km/h: the Fiat 500 1.2 69 CV of 2007, the Fiat
Grande Punto 1.2 65 CV three-door, the Dacia Duster II dCi 110 4x2 with the six-speed manual
(no stop is published for it: the Duster II's that TCS measured on the TCe 125 4x4) and the Fiat
Tipo SW 1.6 MultiJet 120 of 2016. The van is a Fiat Ducato L2H2 30 2.3 MultiJet 130 panel van of
2014: ADAC's catalogue and Fiat's sheets give its size, mass, tyres, gear ratios and 150 km/h, and
Fiat's catalogue 15.0 s to 100 km/h for the cab-chassis 30; no stop and no 0–50 km/h is published
for it, so it is held to the 43.7 m given for the 160 MultiJet, an estimate. The tractor is a New
Holland T4.75 4WD with a cab and the 40 km/h mechanical gearbox: OECD test report 2/2 746 gives its
engine, its tyres, its 2700 kg on its safety frame (the cab some 200 kg more, an estimate) and
38.74 km/h in top gear at its rated 2300 rpm; it drives on the road in the top range of its four,
its rear wheels driven, and no stop is published for it, so it is held to the 12.3 m from 40 km/h
that type approval allows a tractor that fast (Regulation (EU) 2015/68), a ceiling rather than a
measure. Gear ratios are representative, set so each engine reaches its published top speed. The
models the realistic-traffic spec added (the four cars, the van, the tractor and the bus) are in
`src/sim/traffic-models.ts`, which `VEHICLES` takes in.

| Model | Label | Length × width (m) | Mass | Drive | Engine | Gears |
|---|---|---|---|---|---|---|
| `panda` | Fiat Panda | 3.7 × 1.65 | 1015 kg | front, ABS | 1242 cm³ petrol four, 102 N·m, 51 kW | 5, manual-style |
| `ape` | Piaggio Ape | 2.9 × 1.4, three wheels | 385 kg | rear | 50 cm³ two-stroke single, 3.4 N·m, 1.8 kW | 4 |
| `truck` | Camion del marmo | 7.6 × 2.45 | 26,000 kg | rear tandem | 12,880 cm³ turbodiesel six, 2100 N·m, 302 kW | 12, limiter 90 km/h |
| `carabinieri` | Alfa Romeo Giulia dei Carabinieri | 4.6 × 1.85 | 1580 kg | rear, ABS, traction control | 1995 cm³ turbo petrol four, 330 N·m, 147 kW | 8 |
| `cinquecento` | Fiat 500 | 3.55 × 1.63 | 940 kg | front, ABS | 1242 cm³ petrol four, 102 N·m, 51 kW | 5 |
| `punto` | Fiat Grande Punto | 4.03 × 1.69 | 1090 kg | front, ABS | 1242 cm³ petrol four, 102 N·m, 48 kW | 5 |
| `duster` | Dacia Duster | 4.34 × 1.8 | 1280 kg | front, ABS, traction control | 1461 cm³ turbodiesel four, 260 N·m, 80 kW | 6 |
| `tipo` | Fiat Tipo SW | 4.57 × 1.79 | 1465 kg | front, ABS, traction control | 1598 cm³ turbodiesel four, 320 N·m, 88 kW | 6 |
| `van` | Fiat Ducato | 5.41 × 2.05 | 2000 kg | front, ABS, traction control | 2287 cm³ turbodiesel four, 320 N·m, 96 kW | 6 |
| `tractor` | New Holland T4.75 | 3.9 × 1.95 | 2900 kg | rear (the front's drive off on the road) | 3200 cm³ turbodiesel four, 280 N·m, 46.3 kW | 4, the top range |
| `bus` | Iveco Crossway | 10.76 × 2.55 | 11,000 kg | rear, ABS, traction control | 6728 cm³ turbodiesel six, 1100 N·m, 235 kW | 6, automatic, limiter 100 km/h |

#### Measured performance

What follows from them, measured on flat ground with `advance` (the physics tests in
`src/sim/__tests__/physics.test.ts`; published figures in brackets):

| Model | 0–100 km/h | Top speed | Stop from 100 km/h | Cornering limit | Tips over at |
|---|---|---|---|---|---|
| `panda` | 12.6 s (14.2) | 164 km/h (164) | 42.4 m, ABS | 0.84–0.96 g, understeers | never on the flat (static 1.29 g) |
| `ape` | 0–30 km/h in 17 s | 41 km/h (37–45) | 9.6 m from 40 km/h, wheels locked | lifts a rear wheel past ≈ 0.4 g | 0.55 g static: a handbrake turn at its top speed |
| `truck` | 0–50 km/h in 15.1 s | 90 km/h (limiter) | 56.9 m from 90 km/h, ABS | ≈ 0.5 g | 0.63 g static: full lock from 16 m/s (58 km/h) |
| `carabinieri` | 6.5 s (6.6) | 242 km/h (235) | 39.4 m, ABS | ≈ 1.0 g | never on the flat (static 1.65 g) |
| `cinquecento` | 12.5 s (12.9) | 166 km/h (160) | 39.9 m, ABS (37.4) | 0.91–1.06 g | never on the flat (static 1.33 g) |
| `punto` | 14.0 s (14.5) | 164 km/h (155) | 41.6 m, ABS (40.5) | 0.90–0.92 g | never on the flat (static 1.41 g) |
| `duster` | 10.8 s (11.8) | 171 km/h (171) | 40.1 m, ABS (37.1) | 0.83–1.06 g | never on the flat (static 1.30 g) |
| `tipo` | 9.7 s (10.1) | 198 km/h (200) | 39.8 m, ABS (38.8) | 0.91–0.97 g | never on the flat (static 1.43 g) |
| `van` | 14.9 s (15.0) | 151 km/h (150) | 45.8 m, ABS (43.7, an estimate) | 0.69–0.87 g | never on the flat (static 1.06 g) |
| `tractor` | 0–30 km/h in 5.4 s | 41 km/h (40) | 12.0 m from 40 km/h, wheels locked (12.3, type approval's ceiling) | 0.64 g at its 8 m/s cruise | 0.8 g static: full lock from 8.5 m/s (31 km/h) |
| `bus` | 0–50 km/h in 7.4 s | 100 km/h (limiter) | 61.9 m, ABS (59.4 at its 6.5 m/s², an estimate) | 0.52–0.61 g | 0.78 g static: full lock from 16 m/s (58 km/h) |

The physics tests hold each civilian car's and the van's 0–100 km/h, top speed and stop within 10%
of its published ones, and every car and the van at full lock from 8 to 26 m/s on its wheels at
0.6–1.1 g; the tractor's 0–30 km/h within 3–8 s (none is published), its top speed within 4 km/h
of its 40 and its stop within 10% of type approval's 12.3 m, on its wheels at full lock up to its
8 m/s cruise and over at its top speed; the bus's 0–50 km/h within 6–10 s (none is published), its
top speed within 1 km/h of its limiter and its stop within 10% of the 59.4 m its estimated 6.5 m/s²
brakes give, on its wheels at full lock up to 15 m/s and over from 16. The van's frontal area and shift are not published: Cd·A
1.7 m² and a 0.8 s shift bring it to its 150 km/h and 15.0 s. The
Duster's centre of mass is not published: it sits 0.6 m up, as low as keeps it on its wheels there
(at 0.62 m it rolls at 18 m/s).

#### On other ground, and adding a model

On gravel a Panda stops from 100 km/h in 68.4 m and on grass in 84.9 m; full throttle from rest
spins its front wheels on gravel but not on asphalt, and after 10 s up a 15% grade it does 16 m/s
on asphalt, while on grass its front wheels spin where it stands (0.01 m/s). On a new game's
Balanced handling it stops in 47.0 m on gravel and does 14.9 m/s up the 15% grass
([Presets](handling.md#presets)). Coasting from 50 km/h onto dry sand it stops in 31.2 m (on dirt it rolls
159 m); floored from rest on flat sand it digs in, its front wheels spinning every step for 10 s
and the car at 0.01 m/s, where on Balanced (traction control, half the loss) it does 18.2 m/s; it
stops from 100 km/h on sand in 70.2 m, 43.4 m on Balanced (`tyres.test.ts`). On a fully wet road
it stops from 100 km/h in 56.1 m and on packed snow in 128 m. The Ape climbs 15% at 2.6 m/s.
Adding a model to
`VEHICLE_MODELS` fails to compile until it has data here, a rig (`RIGS` in `src/sim/chassis.ts`), a
durability ([Damage](damage.md#damage)), a mesh and an engine for its smoke and fire in
`src/render/actors.ts`, its lamps (`VEHICLE_LAMPS` in `src/render/vehicle-lamps.ts`), its tread
(`src/render/marks.ts`), and in the audio its trim, knock and
exhaust voicing, its level, horn, doors, starter and crash body.

The camera zooms out with speed: the view shows 45 m of height in a car and 54 m above 16 m/s,
against 33.75 m on foot. The HUD speedometer shows km/h.

### Vehicles far from the player

A vehicle more than 500 m from the player along either axis (`FROZEN_BEYOND`) stands frozen, so the
game reads the map only round the player, where the browser keeps its tiles
([architecture.md](../architecture/tile-streaming.md)).

- **What stops**: its physics (it neither sleeps nor wakes, and a flood does not float it), its
  contacts with vehicles, people and animals, a train's shove (a train passes through it, though the
  train's look-out still sees it: on the track it holds an AI train at the horn, then the train
  creeps through), blasts, its fuse and its AI driver. A traffic car wrecked out there is
  abandoned only once the player is back within reach: its driver's way out reads the walls there.
- **What it keeps**: its pose, velocity, chassis, damage and controls, exactly. Once the player is
  back within 500 m it moves on with them, the velocity it had included, but for a river that rose
  round it meanwhile: on its first step back it floats where a slow rise would have floated it,
  before its air intake is read (`Frozen`, `afloat`;
  [Vehicles in the water](../water/in-the-water.md#vehicles-in-the-water)).
- **What freezes in play**: traffic goes beyond 320 m, a wreck once out of view and a
  parked car still as it was parked beyond 400 m ([Parked cars](population-traffic.md#parked-cars)), so the frozen ones
  are the cars the player has entered, moved or damaged, and the Carabinieri's once the player is
  far from Monzone. A car left in a flood, on its roof under self-righting or on a level crossing
  more than 500 m away stays as it was until the player comes back.
- **Trains** are never frozen: their lines are global data, so they run their whole line wherever
  the player is.
- **People and animals** never get that far: `Populate` and `PopulateAnimals` despawn them beyond
  140–180 m. After a jump (coming back at the start, a dev teleport) the people left more than 250 m
  away and the animals left more than 500 m away go at once (`LeaveBehind`): a walker that far out
  would choose its next edge by the residents up to 300 m past it, past the tiles in memory.
